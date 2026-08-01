import { CancellationError, ConfigurationError, DexoraError } from "../core/errors/index.js";
import type {
  ModelChunk,
  ModelCompletedChunk,
  ModelProvider,
  ModelRequest,
  ModelResponse,
  ProviderCapabilities,
} from "../core/provider.js";
import type { Clock } from "../core/types/environment.js";
import { systemClock } from "../core/types/environment.js";
import { assertPortableName } from "../core/validation.js";

export interface ScriptedChunk {
  readonly chunk: ModelChunk;
  readonly delayMs?: number;
}

export interface ScriptedResponseStep {
  readonly delayMs?: number;
  readonly response: ModelResponse;
  readonly stream?: readonly ScriptedChunk[];
  readonly type: "response";
}

export interface ScriptedErrorStep {
  readonly delayMs?: number;
  readonly error: DexoraError;
  readonly type: "error";
}

export type ScriptedProviderStep = ScriptedResponseStep | ScriptedErrorStep;

export interface ScriptedProviderOptions {
  readonly capabilities?: Partial<ProviderCapabilities>;
  readonly clock?: Clock;
  readonly id?: string;
}

export interface ScriptedProviderCall {
  readonly method: "generate" | "stream";
  readonly request: ModelRequest;
}

const DEFAULT_CAPABILITIES: Readonly<ProviderCapabilities> = Object.freeze({
  streaming: true,
  structuredOutput: true,
  tools: true,
  usage: true,
});

function assertDelay(delayMs: number | undefined, field: string): void {
  if (delayMs !== undefined && (!Number.isFinite(delayMs) || delayMs < 0)) {
    throw new ConfigurationError(`${field} must be a finite, non-negative number.`, {
      details: { field },
    });
  }
}

function copyResponse(response: ModelResponse): Readonly<ModelResponse> {
  const base = {
    finishReason: response.finishReason,
    text: response.text,
    toolCalls: Object.freeze(response.toolCalls.map((toolCall) => Object.freeze({ ...toolCall }))),
  };

  if (response.usage === undefined) {
    return Object.freeze(base);
  }

  return Object.freeze({
    ...base,
    usage: Object.freeze({ ...response.usage }),
  });
}

function copyChunk(chunk: ModelChunk): Readonly<ModelChunk> {
  switch (chunk.type) {
    case "text_delta":
      return Object.freeze({ ...chunk });
    case "tool_call":
      return Object.freeze({
        ...chunk,
        toolCall: Object.freeze({ ...chunk.toolCall }),
      });
    case "completed":
      if (chunk.usage === undefined) {
        return Object.freeze({ ...chunk });
      }

      return Object.freeze({
        ...chunk,
        usage: Object.freeze({ ...chunk.usage }),
      });
  }
}

function copyStep(step: ScriptedProviderStep): Readonly<ScriptedProviderStep> {
  if (typeof step !== "object" || step === null) {
    throw new ConfigurationError("Scripted provider steps must be objects.", {
      details: { field: "steps" },
    });
  }

  assertDelay(step.delayMs, "Scripted step delayMs");

  if (step.type === "error") {
    if (!(step.error instanceof DexoraError)) {
      throw new ConfigurationError("Scripted provider errors must extend DexoraError.", {
        details: { field: "error" },
      });
    }

    return Object.freeze({ ...step });
  }

  if (step.type !== "response") {
    throw new ConfigurationError('Scripted provider step type must be "response" or "error".', {
      details: { field: "type" },
    });
  }

  const response = copyResponse(step.response);

  if (step.stream === undefined) {
    const copiedStep = {
      response,
      type: "response" as const,
    };

    return step.delayMs === undefined
      ? Object.freeze(copiedStep)
      : Object.freeze({ ...copiedStep, delayMs: step.delayMs });
  }

  const stream = step.stream.map((entry) => {
    assertDelay(entry.delayMs, "Scripted chunk delayMs");
    const copiedEntry = {
      chunk: copyChunk(entry.chunk),
    };
    return entry.delayMs === undefined
      ? Object.freeze(copiedEntry)
      : Object.freeze({ ...copiedEntry, delayMs: entry.delayMs });
  });

  const copiedStep = {
    response,
    stream: Object.freeze(stream),
    type: "response" as const,
  };

  return step.delayMs === undefined
    ? Object.freeze(copiedStep)
    : Object.freeze({ ...copiedStep, delayMs: step.delayMs });
}

function snapshotRequest(request: ModelRequest): Readonly<ModelRequest> {
  const base = {
    messages: Object.freeze(request.messages.map((message) => Object.freeze({ ...message }))),
    metadata: Object.freeze({ ...request.metadata }),
    model: request.model,
    signal: request.signal,
    tools: Object.freeze(
      request.tools.map((tool) =>
        Object.freeze({
          ...tool,
          inputSchema: Object.freeze({ ...tool.inputSchema }),
        }),
      ),
    ),
  };

  if (request.outputSchema === undefined) {
    return Object.freeze(base);
  }

  return Object.freeze({
    ...base,
    outputSchema: Object.freeze({ ...request.outputSchema }),
  });
}

export class ScriptedProvider implements ModelProvider {
  readonly #clock: Clock;
  readonly #recordedCalls: ScriptedProviderCall[] = [];
  readonly #steps: Readonly<ScriptedProviderStep>[] = [];
  readonly capabilities: Readonly<ProviderCapabilities>;
  readonly id: string;

  constructor(steps: readonly ScriptedProviderStep[] = [], options: ScriptedProviderOptions = {}) {
    this.id = options.id ?? "scripted";
    assertPortableName(this.id, "Scripted provider id");

    const capabilities = {
      ...DEFAULT_CAPABILITIES,
      ...options.capabilities,
    };

    for (const [capability, supported] of Object.entries(capabilities)) {
      if (typeof supported !== "boolean") {
        throw new ConfigurationError("Scripted provider capabilities must be booleans.", {
          details: {
            capability,
            field: "capabilities",
          },
        });
      }
    }

    this.capabilities = Object.freeze(capabilities);
    this.#clock = options.clock ?? systemClock;
    this.enqueue(...steps);
  }

  get calls(): readonly ScriptedProviderCall[] {
    return Object.freeze([...this.#recordedCalls]);
  }

  get remainingSteps(): number {
    return this.#steps.length;
  }

  enqueue(...steps: readonly ScriptedProviderStep[]): void {
    this.#steps.push(...steps.map(copyStep));
  }

  async generate(request: ModelRequest): Promise<ModelResponse> {
    const step = this.#takeStep("generate", request);
    await this.#wait(step.delayMs, request.signal);

    if (step.type === "error") {
      throw step.error;
    }

    return step.response;
  }

  async *stream(request: ModelRequest): AsyncIterable<ModelChunk> {
    const step = this.#takeStep("stream", request);
    await this.#wait(step.delayMs, request.signal);

    if (step.type === "error") {
      throw step.error;
    }

    if (step.stream !== undefined) {
      for (const entry of step.stream) {
        await this.#wait(entry.delayMs, request.signal);
        yield entry.chunk;
      }
      return;
    }

    if (step.response.text.length > 0) {
      yield Object.freeze({
        delta: step.response.text,
        type: "text_delta",
      });
    }

    for (const toolCall of step.response.toolCalls) {
      yield Object.freeze({
        toolCall,
        type: "tool_call",
      });
    }

    const completed: ModelCompletedChunk =
      step.response.usage === undefined
        ? {
            finishReason: step.response.finishReason,
            type: "completed",
          }
        : {
            finishReason: step.response.finishReason,
            type: "completed",
            usage: step.response.usage,
          };
    yield Object.freeze(completed);
  }

  #takeStep(method: ScriptedProviderCall["method"], request: ModelRequest) {
    this.#recordedCalls.push(
      Object.freeze({
        method,
        request: snapshotRequest(request),
      }),
    );

    const step = this.#steps.shift();

    if (step === undefined) {
      throw new ConfigurationError(`Scripted provider has no step for ${method}().`, {
        details: {
          method,
          providerId: this.id,
        },
      });
    }

    return step;
  }

  async #wait(delayMs: number | undefined, signal: AbortSignal): Promise<void> {
    if (signal.aborted) {
      throw this.#cancellationError(signal.reason);
    }

    if (delayMs === undefined || delayMs === 0) {
      return;
    }

    try {
      await this.#clock.sleep(delayMs, signal);
    } catch (error) {
      if (signal.aborted) {
        throw this.#cancellationError(error);
      }

      throw error;
    }
  }

  #cancellationError(cause: unknown): CancellationError {
    return new CancellationError("Scripted provider call was cancelled.", {
      cause,
      details: {
        providerId: this.id,
      },
    });
  }
}
