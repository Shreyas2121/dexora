# Dexora

> A typed, provider-neutral runtime for building observable and safety-bounded AI agents in TypeScript.

Dexora is a planned open-source SDK for TypeScript teams that need tool-using, multi-agent workflows without outsourcing the core runtime to a large agent framework. It will provide an original agent loop, typed tools, handoffs, guardrails and approvals, persistent sessions, structured output, streaming events, provider fallback, and useful traces.

This repository is under active implementation. The workspace, normalized core contracts, typed tools, immutable agent configuration, portable provider/events contracts, and deterministic test harness are implemented; the execution runtime and real provider adapters remain on the roadmap.

## Why Dexora

Agent demos are easy to start but difficult to operate safely. Provider payloads leak into application code, tool failures become prompt text, loops run without clear bounds, and debugging requires reconstructing behavior from console output.

Dexora is designed around three promises:

- **Portable:** application-level agents do not depend on one model provider's wire format.
- **Controlled:** validation, approvals, cancellation, retries, and loop limits are runtime primitives.
- **Inspectable:** the same typed event stream powers user interfaces, logs, tests, and traces.

## Planned Developer Experience

```ts
import { Agent, DexoraRuntime, defineTool } from "dexora-agent-sdk";
import { createOpenAIProvider } from "dexora-agent-sdk/openai";
import { z } from "zod";

const getOrder = defineTool({
  name: "get_order",
  description: "Look up an order by its identifier.",
  input: z.object({ orderId: z.string() }),
  execute: async ({ orderId }) => ({ orderId, status: "shipped" }),
});

const agent = new Agent({
  name: "support",
  instructions: "Resolve customer questions accurately.",
  model: { provider: "openai", model: "gpt-5-mini" },
  tools: [getOrder],
});

const runtime = new DexoraRuntime({
  providers: [createOpenAIProvider({ apiKey: process.env.OPENAI_API_KEY })],
});
const result = await runtime.run(agent, "Where is order A-42?");

console.log(result.output);
```

The `Agent` and `defineTool` portions are implemented. `DexoraRuntime` and provider execution shown here document the intended API shape and will become executable during later runtime phases.

Dexora uses one installation for the runtime and both provider adapters. Provider-specific code remains isolated behind subpath imports, so changing providers does not change agent or tool APIs.

## Documentation Map

- [Product specification](docs/PRODUCT_SPEC.md): audience, requirements, scope, and release acceptance.
- [Architecture](docs/ARCHITECTURE.md): public contracts, runtime flow, reliability, and state model.
- [Core contracts](docs/CORE_CONTRACTS.md): JSON, messages, usage, environment injection, errors, and limits.
- [Typed tools](docs/TOOLS.md): schema inference, execution context, risk, retries, and serialization.
- [Agents and handoffs](docs/AGENTS_AND_HANDOFFS.md): immutable configuration, models, instructions, structured output, and lazy routing.
- [Providers and testing](docs/PROVIDERS_AND_TESTING.md): portable adapter contracts, scripted responses, fake time, and deterministic IDs.
- [Runtime events](docs/EVENTS.md): typed event families, payload narrowing, and ordering guarantees.
- [Implementation plan](docs/IMPLEMENTATION_PLAN.md): ordered delivery phases and verification gates.
- [Decision log](docs/DECISIONS.md): fixed choices and their rationale.
- [Agent guide](AGENTS.md): repository rules for future coding agents.
- [Original assignment](task.txt): unmodified source brief.

## Planned Stack

- TypeScript, Node.js 22+, ESM
- pnpm 11 workspaces
- Zod for public runtime validation
- OpenAI and Anthropic official client libraries
- Vitest for tests
- VitePress for hosted documentation
- GitHub Actions for validation and releases

## Project Status

See `docs/IMPLEMENTATION_PLAN.md`. The repository proceeds from portable contracts and deterministic testing into the minimal agent runtime before real provider adapters.

## License

Dexora is licensed under the [MIT License](LICENSE).
