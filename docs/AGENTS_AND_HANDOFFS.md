# Agents and handoffs

An `Agent` is immutable configuration for one runtime participant. It selects a provider-neutral model target and groups instructions, tools, limits, fallbacks, handoffs, and an optional structured-output schema.

## Create an agent

```ts
import { Agent } from "dexora-agent-sdk";

const supportAgent = new Agent({
  name: "support",
  instructions: "Resolve customer questions accurately.",
  model: { provider: "openai", model: "gpt-5-mini" },
  fallbacks: [{ provider: "anthropic", model: "claude-sonnet" }],
  tools: [getOrder],
  limits: {
    maxTurns: 8,
    runTimeoutMs: 60_000,
  },
});
```

Agent names use the same portable identifier rule as tools: start with a letter, use at most 64 letters, numbers, underscores, or hyphens. Model provider and model identifiers must be non-empty strings. Repeated model targets and duplicate tool or handoff names fail during construction.

The constructor copies caller-owned arrays and model targets, resolves all run-limit defaults, and freezes its configuration. Mutating the original arrays or target objects cannot change an existing agent.

## Dynamic instructions

Instructions may be a non-empty string or a lazy synchronous/asynchronous function:

```ts
const localizedAgent = new Agent({
  name: "localized_support",
  model: { provider: "openai", model: "gpt-5-mini" },
  instructions: ({ metadata }) =>
    `Answer using the requested locale: ${String(metadata.locale ?? "en")}.`,
});
```

The function receives portable metadata plus the run and session identifiers. Construction does not invoke it. The runtime evaluates it for the active agent when a run begins.

## Typed structured output

An output schema determines the agent's output type:

```ts
import { z } from "zod";

const classifier = new Agent({
  name: "classifier",
  instructions: "Classify the request.",
  model: { provider: "openai", model: "gpt-5-mini" },
  outputSchema: z.object({
    category: z.string(),
    confidence: z.number().min(0).max(1),
  }),
});

// Agent<{ category: string; confidence: number }>
```

This phase preserves and validates the schema. Parsing, repair turns, and provider schema hints are implemented in Phase 6.

## Lazy handoffs

Handoffs use lazy resolvers so agents can refer to each other without mutable setup or constructor-order problems:

```ts
const billingAgent = new Agent({
  name: "billing",
  instructions: "Handle billing questions.",
  model: { provider: "anthropic", model: "claude-sonnet" },
});

const triageAgent = new Agent({
  name: "triage",
  instructions: "Route each request to the right specialist.",
  model: { provider: "openai", model: "gpt-5-mini" },
  handoffs: [
    {
      name: "billing",
      description: "Delegate billing and invoice questions.",
      resolve: () => billingAgent,
    },
  ],
});
```

Creating `triageAgent` validates and freezes the handoff definition but does not call `resolve`. Phase 5 resolves handoffs once at run start, verifies the resolved agent name, and implements bounded routing. Defining a handoff now does not execute it.

## Provider isolation

`model.provider` is a portable routing key, not an OpenAI or Anthropic client object. Agents and tools come from `dexora-agent-sdk`; provider constructors will come from subpaths such as `dexora-agent-sdk/openai` while remaining part of the same installed package.
