# Runtime events

Dexora represents observable runtime state transitions with the `RunEvent<TOutput>` discriminated union. The contract is implemented now; the Phase 2 runtime will emit these events from its single internal execution path.

## Common envelope

Every event contains:

- `type`: the event discriminant;
- `runId`: the stable run identifier;
- `sequence`: a monotonically increasing run-local number;
- `timestamp`: an ISO timestamp;
- `agentName`: the agent active at that transition;
- `payload`: data specific to the event type.

Content is placed in typed payloads rather than provider-specific event objects.

## Event families

| Family | Event types                                                                                             |
| ------ | ------------------------------------------------------------------------------------------------------- |
| Run    | `run_started`, `run_completed`, `run_failed`, `run_cancelled`, `run_limit_reached`                      |
| Model  | `model_started`, `text_delta`, `model_completed`, `model_failed`, `retry_scheduled`, `fallback_started` |
| Tools  | `tool_started`, `tool_completed`, `tool_failed`                                                         |
| Safety | `guardrail_triggered`, `approval_requested`, `approval_resolved`                                        |
| Agents | `handoff_started`, `handoff_completed`                                                                  |
| State  | `session_loaded`, `session_saved`, `context_trimmed`, `output_repair_started`                           |

Run terminal payloads contain an explicit stop reason. Failed events contain a safe `SerializedDexoraError`, not an exception stack or provider error object. Context trimming events expose counts rather than discarded content.

## Type narrowing

Switching on `type` narrows both the event and its payload:

```ts
import type { RunEvent } from "dexora-agent-sdk";

type Answer = { answer: string };

function observe(event: RunEvent<Answer>): void {
  switch (event.type) {
    case "text_delta":
      process.stdout.write(event.payload.delta);
      break;
    case "run_completed":
      console.log(event.payload.output.answer);
      break;
    case "run_failed":
      console.error(event.payload.error.code);
      break;
  }
}
```

`RunEventOf<Type, Output>` selects one event directly, `RunEventType` is the union of event names, and `RunEventPayloadMap<Output>` exposes the exact name-to-payload mapping for integrations that need generic handlers.

## Ordering guarantees

The Phase 2 runtime must produce strictly increasing sequence numbers and exactly one terminal run event. `run()` and `stream()` will consume the same internal async generator so their transitions cannot drift. Later tracing support will consume these same transitions rather than creating a separate behavioral record.
