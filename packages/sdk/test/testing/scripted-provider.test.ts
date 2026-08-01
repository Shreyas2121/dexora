import { describe, expect, it } from "vitest";

import {
  CancellationError,
  ConfigurationError,
  ProviderTransientError,
  type Clock,
  type ModelChunk,
  type ModelRequest,
  type ModelResponse,
} from "../../src/core/index.js";
import { FakeClock, ScriptedProvider } from "../../src/testing/index.js";
import {
  registerModelProviderContract,
  type ProviderContractScenario,
} from "../contracts/model-provider.contract.js";

const finalUsage = {
  cachedInputTokens: 2,
  inputTokens: 8,
  outputTokens: 5,
  totalTokens: 13,
};

const finalResponse: ModelResponse = {
  finishReason: "stop",
  text: "Order A-42 shipped.",
  toolCalls: [],
  usage: finalUsage,
};

function createRequest(signal = new AbortController().signal): ModelRequest {
  return {
    messages: [{ role: "user", content: "Where is A-42?" }],
    metadata: { request: "test" },
    model: "scripted-model",
    outputSchema: { type: "string" },
    signal,
    tools: [
      {
        name: "get_order",
        description: "Look up an order.",
        inputSchema: { type: "object" },
      },
    ],
  };
}

function providerForScenario(scenario: ProviderContractScenario): ScriptedProvider {
  return new ScriptedProvider([
    scenario.type === "generate"
      ? { type: "response", response: scenario.response }
      : {
          type: "response",
          response: scenario.response,
          stream: scenario.chunks.map((chunk) => ({ chunk })),
        },
  ]);
}

registerModelProviderContract("ScriptedProvider", (scenario) => {
  const provider = providerForScenario(scenario);
  return {
    provider,
    requests: () => provider.calls.map((call) => call.request),
  };
});

describe("ScriptedProvider", () => {
  it("copies configuration, records generate calls, and supports enqueue", async () => {
    const capabilities = { structuredOutput: false };
    const response = {
      ...finalResponse,
      toolCalls: [] as const,
    };
    const provider = new ScriptedProvider([], {
      id: "fixture",
      capabilities,
    });
    provider.enqueue({ type: "response", response });

    capabilities.structuredOutput = true;
    response.text = "changed";
    const request = createRequest();

    await expect(provider.generate(request)).resolves.toMatchObject({
      text: "Order A-42 shipped.",
    });
    expect(provider.id).toBe("fixture");
    expect(provider.capabilities.structuredOutput).toBe(false);
    expect(Object.isFrozen(provider.capabilities)).toBe(true);
    expect(provider.remainingSteps).toBe(0);
    expect(provider.calls).toHaveLength(1);
    expect(provider.calls[0]).toMatchObject({ method: "generate" });
    expect(provider.calls[0]?.request).not.toBe(request);
    expect(Object.isFrozen(provider.calls)).toBe(true);
  });

  it("uses deterministic step and chunk delays", async () => {
    const clock = new FakeClock();
    const chunks: readonly ModelChunk[] = [
      { type: "text_delta", delta: "Order " },
      {
        type: "tool_call",
        toolCall: {
          id: "call-1",
          name: "get_order",
          arguments: { orderId: "A-42" },
        },
      },
      {
        type: "completed",
        finishReason: "stop",
        usage: finalUsage,
      },
    ];
    const provider = new ScriptedProvider(
      [
        {
          type: "response",
          response: finalResponse,
          delayMs: 10,
          stream: chunks.map((chunk, index) => ({ chunk, delayMs: index + 1 })),
        },
      ],
      { clock },
    );
    const received: ModelChunk[] = [];

    for await (const chunk of provider.stream(createRequest())) {
      received.push(chunk);
    }

    expect(received).toEqual(chunks);
    expect(clock.sleepDurations).toEqual([10, 1, 2, 3]);
    expect(clock.now().getTime()).toBe(16);
    expect(provider.calls[0]).toMatchObject({ method: "stream" });
  });

  it("derives a complete stream from a response", async () => {
    const response: ModelResponse = {
      finishReason: "tool_calls",
      text: "Checking",
      toolCalls: [
        {
          id: "call-1",
          name: "get_order",
          arguments: { orderId: "A-42" },
        },
      ],
      usage: finalUsage,
    };
    const provider = new ScriptedProvider([{ type: "response", response }]);
    const chunks: ModelChunk[] = [];

    for await (const chunk of provider.stream(createRequest())) {
      chunks.push(chunk);
    }

    expect(chunks).toEqual([
      { type: "text_delta", delta: "Checking" },
      { type: "tool_call", toolCall: response.toolCalls[0] },
      { type: "completed", finishReason: "tool_calls", usage: finalUsage },
    ]);
  });

  it("derives a completion without optional usage or empty text chunks", async () => {
    const provider = new ScriptedProvider([
      {
        type: "response",
        response: {
          finishReason: "stop",
          text: "",
          toolCalls: [],
        },
      },
    ]);
    const chunks: ModelChunk[] = [];

    for await (const chunk of provider.stream(createRequest())) {
      chunks.push(chunk);
    }

    expect(chunks).toEqual([{ type: "completed", finishReason: "stop" }]);
  });

  it("copies custom completion chunks without usage", async () => {
    const provider = new ScriptedProvider([
      {
        type: "response",
        response: finalResponse,
        stream: [{ chunk: { type: "completed", finishReason: "stop" } }],
      },
    ]);
    const chunks: ModelChunk[] = [];

    for await (const chunk of provider.stream(createRequest())) {
      chunks.push(chunk);
    }

    expect(chunks).toEqual([{ type: "completed", finishReason: "stop" }]);
  });

  it.each(["generate", "stream"] as const)("emits typed failures from %s", async (method) => {
    const error = new ProviderTransientError("Temporary failure.");
    const provider = new ScriptedProvider([{ type: "error", error }]);

    if (method === "generate") {
      await expect(provider.generate(createRequest())).rejects.toBe(error);
      return;
    }

    const consume = async () => {
      for await (const chunk of provider.stream(createRequest())) {
        void chunk;
        // A scripted error produces no chunks.
      }
    };
    await expect(consume()).rejects.toBe(error);
  });

  it("fails clearly when the script is exhausted", async () => {
    const provider = new ScriptedProvider();
    const request = createRequest();
    const requestWithoutOutputSchema: ModelRequest = {
      messages: request.messages,
      metadata: request.metadata,
      model: request.model,
      signal: request.signal,
      tools: request.tools,
    };

    await expect(provider.generate(requestWithoutOutputSchema)).rejects.toThrow(ConfigurationError);
    expect(provider.calls).toHaveLength(1);
  });

  it("normalizes cancellation before a delayed call", async () => {
    const controller = new AbortController();
    controller.abort(new Error("stop"));
    const provider = new ScriptedProvider([
      { type: "response", response: finalResponse, delayMs: 10 },
    ]);

    await expect(provider.generate(createRequest(controller.signal))).rejects.toBeInstanceOf(
      CancellationError,
    );
  });

  it("normalizes cancellation raised by the injected clock", async () => {
    const controller = new AbortController();
    const clock: Clock = {
      now: () => new Date(0),
      sleep: async () => {
        controller.abort();
        throw new DOMException("Aborted", "AbortError");
      },
    };
    const provider = new ScriptedProvider(
      [{ type: "response", response: finalResponse, delayMs: 10 }],
      { clock },
    );

    await expect(provider.generate(createRequest(controller.signal))).rejects.toBeInstanceOf(
      CancellationError,
    );
  });

  it("does not rewrite unrelated clock failures", async () => {
    const clockError = new Error("clock failed");
    const clock: Clock = {
      now: () => new Date(0),
      sleep: async () => {
        throw clockError;
      },
    };
    const provider = new ScriptedProvider(
      [{ type: "response", response: finalResponse, delayMs: 10 }],
      { clock },
    );

    await expect(provider.generate(createRequest())).rejects.toBe(clockError);
  });

  it.each([
    {
      steps: [],
      options: { id: "1invalid" },
    },
    {
      steps: [],
      options: { capabilities: { tools: "yes" } },
    },
    {
      steps: [null],
      options: {},
    },
    {
      steps: [{ type: "response", response: finalResponse, delayMs: -1 }],
      options: {},
    },
    {
      steps: [{ type: "error", error: new Error("raw") }],
      options: {},
    },
    {
      steps: [{ type: "unknown" }],
      options: {},
    },
    {
      steps: [
        {
          type: "response",
          response: finalResponse,
          stream: [{ chunk: { type: "text_delta", delta: "x" }, delayMs: -1 }],
        },
      ],
      options: {},
    },
  ])("rejects malformed scripted configuration %#", ({ steps, options }) => {
    expect(() => new ScriptedProvider(steps as never, options as never)).toThrow(
      ConfigurationError,
    );
  });
});
