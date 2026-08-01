# Core Contracts

Dexora's foundation types are provider-neutral and available from the package root:

```ts
import {
  ConfigurationError,
  DEFAULT_RUN_LIMITS,
  resolveRunLimits,
  systemClock,
  uuidGenerator,
  type ConversationMessage,
  type JsonValue,
  type TokenUsage,
} from "dexora-agent-sdk";
```

Provider packages and wire-format types never appear in these contracts.

## JSON Values

`JsonValue` recursively represents the values JSON can encode: strings, numbers, booleans, null,
arrays of JSON values, and objects whose properties contain JSON values. Arrays and object
properties are readonly in the TypeScript API.

```ts
const metadata: JsonValue = {
  run: "run-123",
  limits: { turns: 12 },
  capabilities: ["tools", "handoffs"],
};
```

Functions, `undefined`, `bigint`, and class instances are not part of the JSON contract.

## Normalized Messages

`ConversationMessage` is a discriminated union of system, user, assistant, and tool-result
messages. Switching on `message.role` narrows the full message type.

Assistant messages may contain normalized model tool calls. Tool-call arguments remain `unknown`
until the selected tool validates them. Tool results contain portable `JsonValue` content and an
explicit `isError` flag.

## Usage

When a provider reports token usage, it is normalized as `TokenUsage` with required input, output,
and total token counts plus an optional cached-input count. A provider response may omit usage when
the provider does not report it.

## Clock and ID Injection

The `Clock` and `IdGenerator` interfaces let the runtime replace time and randomness in tests.
Dexora exports production implementations:

- `systemClock.now()` returns a new `Date`.
- `systemClock.sleep(milliseconds, signal?)` supports cancellation and rejects invalid durations.
- `uuidGenerator.generate()` returns a random UUID.

Runtime components should accept these interfaces rather than directly calling timers or UUID APIs
when deterministic testing matters.

The `dexora-agent-sdk/testing` subpath provides `FakeClock` and `SequenceIdGenerator` for offline,
repeatable tests.

## Providers and events

The root package exports normalized provider requests, responses, chunks, capabilities, and the
`ModelProvider` interface. It also exports the complete `RunEvent<TOutput>` discriminated union.
These contracts contain no real-provider SDK types. See [Provider contracts and deterministic
testing](/PROVIDERS_AND_TESTING) and [Runtime events](/EVENTS) for their full API and guarantees.

## Errors

Every public runtime failure extends `DexoraError`, carries a stable `code`, and declares whether it
is retryable. `toJSON()` returns safe diagnostic fields without exposing the stack or underlying
cause.

Available categories are configuration, validation, provider authentication, transient provider,
timeout, cancellation, tool execution, approval denial, guardrail block, handoff, structured
output, session storage, and run limit.

Only `ProviderTransientError` defaults to retryable. Retry policies decide whether timeouts or other
context-specific failures should be attempted again.

## Run Limits

`resolveRunLimits()` merges overrides into these defaults and returns a frozen object:

| Limit                     |    Default |
| ------------------------- | ---------: |
| Model turns               |         12 |
| Tool calls                |         30 |
| Handoffs                  |          4 |
| Repeated identical calls  |          3 |
| Total run timeout         | 120,000 ms |
| Model-call timeout        |  30,000 ms |
| Provider retries          |          2 |
| Structured-output repairs |          2 |
| Retained session messages |         50 |

Retries and repair attempts may be zero to disable them. All other values must be positive safe
integers. Fractions, unknown properties, `NaN`, infinity, unsafe integers, and invalid signs throw a
`ConfigurationError` with normalized validation issues.

```ts
const limits = resolveRunLimits({
  maxTurns: 6,
  maxProviderRetries: 0,
});
```
