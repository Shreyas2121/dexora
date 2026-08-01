# Provider contracts and deterministic testing

Dexora's root package exposes a provider-neutral model contract. Real adapters translate this contract at subpath boundaries; application agents, tools, events, and runtime code never depend on provider SDK types.

## Model providers

```ts
import type {
  ModelProvider,
  ModelRequest,
  ModelResponse,
  ProviderCapabilities,
} from "dexora-agent-sdk";

class CustomProvider implements ModelProvider {
  readonly id = "custom";
  readonly capabilities: ProviderCapabilities = {
    streaming: false,
    structuredOutput: false,
    tools: true,
    usage: true,
  };

  async generate(request: ModelRequest): Promise<ModelResponse> {
    request.signal.throwIfAborted();
    // Translate the normalized request to the custom API here.
    return {
      text: "Hello",
      toolCalls: [],
      finishReason: "stop",
    };
  }
}
```

A provider declares support for streaming, portable tools, native structured output, and usage reporting. `id` is the portable routing key used by an agent's model target.

Fallback selection does not belong in an adapter. The runtime selects a configured provider and model, while each adapter only translates one request and normalizes its result or failure.

## Requests and responses

`ModelRequest` contains:

- the target model identifier;
- normalized conversation messages;
- portable tool definitions with JSON Schema inputs;
- an optional structured-output JSON schema;
- resolved portable metadata;
- the run's `AbortSignal`.

`ModelResponse` contains final text, complete normalized tool calls, a finish reason, and optional normalized token usage. Tool arguments remain `unknown` until the runtime selects a tool and validates them through its Zod schema.

Provider implementations must preserve tool-call IDs through the assistant/tool-result cycle and must not log request content, credentials, or headers.

## Streaming chunks

Providers with streaming support return an `AsyncIterable<ModelChunk>`. The chunk union contains:

- `text_delta` with a text fragment;
- `tool_call` with one complete normalized tool call;
- `completed` with the finish reason and optional usage.

Failures are thrown as typed Dexora errors rather than represented as successful chunks. Provider adapters are responsible for aggregating provider-specific partial tool-call fragments before yielding a portable `tool_call` chunk.

## Scripted provider

The testing subpath provides a deterministic provider without API keys or network access:

```ts
import { ProviderTransientError } from "dexora-agent-sdk";
import { FakeClock, ScriptedProvider } from "dexora-agent-sdk/testing";

const clock = new FakeClock("2026-08-01T00:00:00.000Z");
const provider = new ScriptedProvider(
  [
    {
      type: "response",
      delayMs: 25,
      response: {
        text: "Order A-42 shipped.",
        toolCalls: [],
        finishReason: "stop",
        usage: { inputTokens: 8, outputTokens: 5, totalTokens: 13 },
      },
    },
    {
      type: "error",
      error: new ProviderTransientError("Temporary provider failure."),
    },
  ],
  { clock },
);
```

Each `generate()` or `stream()` call consumes one queued step. `calls` returns immutable request snapshots, and `remainingSteps` reports how many calls are still scripted. `enqueue()` can add steps after construction.

A response step may provide an explicit `stream` array containing chunks and per-chunk delays. Without it, `stream()` derives a text delta, complete tool-call chunks, and a terminal completion chunk from the response. An exhausted script throws `ConfigurationError`, while an error step throws the exact scripted `DexoraError`.

Delays use the injected clock and honor the request signal. Cancellation becomes `CancellationError`.

## Deterministic clock and IDs

`FakeClock` advances immediately during `sleep()` and records every requested duration. `advanceBy()` moves it explicitly. `SequenceIdGenerator` returns predictable IDs:

```ts
import { FakeClock, SequenceIdGenerator } from "dexora-agent-sdk/testing";

const clock = new FakeClock(0);
await clock.sleep(500);
clock.now().getTime(); // 500

const ids = new SequenceIdGenerator("run", 1);
ids.generate(); // run-1
ids.generate(); // run-2
```

Production code uses `systemClock` and `uuidGenerator` from the package root. Runtime components accept the corresponding `Clock` and `IdGenerator` interfaces so tests can replace time and randomness.
