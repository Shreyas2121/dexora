# Typed tools

Dexora tools combine a portable name, a human-readable description, a Zod input schema, and a typed execution function. They are available from the root package; no adapter package is required.

```bash
pnpm add dexora-agent-sdk
```

## Define a tool

```ts
import { defineTool, type ToolContext } from "dexora-agent-sdk";
import { z } from "zod";

const getOrder = defineTool({
  name: "get_order",
  description: "Look up an order by its identifier.",
  input: z.object({
    orderId: z.string().min(1),
  }),
  timeoutMs: 5_000,
  risk: "read",
  execute: async ({ orderId }, context: ToolContext) => {
    context.signal.throwIfAborted();
    return { orderId, status: "shipped" as const };
  },
});
```

The schema determines the input type passed to `execute`, and TypeScript infers its return type. An execution function may be synchronous or asynchronous.

Tool names must start with a letter, contain only letters, numbers, `_`, or `-`, and be no longer than 64 characters. Names must be unique within an agent.

## Validate input

`parse()` is the portable boundary between provider-generated arguments and application code:

```ts
const input = getOrder.parse({ orderId: "A-42" });
// input is { orderId: string }
```

Invalid input throws `ValidationError`. Its safe `details` include the tool name and normalized Zod issues; provider-specific validation objects do not escape the core.

The runtime introduced in Phase 2 will always call `parse()` before `execute()`.

## Execution context

Every tool receives a `ToolContext` containing:

- `agentName`, `runId`, and `sessionId` for correlation;
- portable JSON `metadata` supplied by the application;
- an `AbortSignal` for cancellation and deadlines.

Tool code should pass the signal to downstream APIs whenever they support cancellation.

## Risk, timeout, and retry metadata

`risk` is `"read"`, `"write"`, or `"dangerous"` and defaults to `"read"`. `timeoutMs` must be a positive safe integer. Tool retries are disabled unless `retry.attempts` is explicitly configured; zero is valid.

This phase stores and validates those settings. Runtime enforcement arrives with tool execution in Phase 2, while approval policy for risky tools arrives in Phase 4. Declaring a risk does not by itself execute, approve, or retry a tool.

## Non-JSON results

A tool may return a domain object when it provides a serializer that produces a portable `JsonValue`:

```ts
const currentTime = defineTool({
  name: "current_time",
  description: "Return the current time.",
  input: z.object({}),
  execute: () => new Date(),
  serialize: (date) => date.toISOString(),
});
```

The serializer is typed from the result of `execute`. The Phase 2 runtime will normalize tool results before sending them to a model.

## Configuration behavior

`defineTool()` validates configuration immediately, copies nested retry settings, and freezes the resulting tool. Invalid names, descriptions, schemas, timeouts, retry counts, risk values, or callbacks throw `ConfigurationError` before a run starts.
