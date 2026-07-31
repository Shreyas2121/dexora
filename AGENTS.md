# Dexora Repository Guide

This file is the operating guide for coding agents working in this repository. Read it before making changes.

## Mission

Build **Dexora**, an open-source, provider-neutral AI agent SDK written in TypeScript. Dexora must implement its own agent loop and make reliable agent behavior easy to inspect, test, and control.

The original assignment is preserved in `task.txt`. Product requirements are normalized in `docs/PRODUCT_SPEC.md`, technical contracts in `docs/ARCHITECTURE.md`, and delivery order in `docs/IMPLEMENTATION_PLAN.md`.

If documents conflict, use this precedence:

1. `task.txt` for non-negotiable assignment requirements.
2. `docs/PRODUCT_SPEC.md` for agreed product behavior.
3. `docs/ARCHITECTURE.md` for implementation contracts.
4. `docs/DECISIONS.md` for fixed technology and scope choices.
5. `docs/IMPLEMENTATION_PLAN.md` for sequencing and status.

Do not silently change a fixed decision. Record a replacement decision in `docs/DECISIONS.md` and update every affected document in the same change.

## Product Principles

- **Own the runtime:** no LangChain, LangGraph, CrewAI, Mastra, Vercel AI SDK agent loop, or other framework may provide core agent behavior.
- **Portable core:** normalized messages, tool calls, events, and errors must not expose OpenAI- or Anthropic-specific types.
- **Safe by default:** bounded loops, timeouts, cancellation, validation, explicit approvals, and controlled errors are mandatory behavior.
- **Types are product behavior:** public generics must preserve tool input and structured-output types.
- **Observable execution:** important state transitions must produce typed events and trace records.
- **Deterministic testing:** every runtime feature must be testable with the scripted mock provider and without network access.
- **Small public surface:** prefer a few composable primitives over aliases, builders, and configuration fields that do not add real capability.

## Target Repository Shape

```text
.
|-- packages/
|   `-- sdk/              # The single public dexora-agent-sdk package
|       |-- src/core/     # Runtime, tools, guardrails, sessions, events, tracing
|       |-- src/providers/# OpenAI and Anthropic adapter modules
|       `-- src/testing/  # Scripted provider and test helpers
|-- examples/
|   |-- support-agent/
|   `-- specialist-team/
|-- docs/                 # VitePress content and source-of-truth design docs
|-- AGENTS.md
|-- README.md
`-- task.txt
```

The only planned public package is `dexora-agent-sdk`. It exposes the portable API from the package root and provider/testing modules through `dexora-agent-sdk/openai`, `dexora-agent-sdk/anthropic`, and `dexora-agent-sdk/testing`. The package name requires a registry check before publication.

## Working Protocol

Before implementing a slice:

1. Read the relevant specification and architecture sections.
2. Check `docs/IMPLEMENTATION_PLAN.md` for dependencies and current status.
3. Inspect existing code and tests; never assume a planned path already exists.
4. Keep the change within one coherent roadmap phase or explicitly document why it crosses phases.

While implementing:

- Add tests with behavior, not after it.
- Use `AbortSignal` for cancellation and the shared clock/ID abstractions where determinism matters.
- Never log or persist API keys, authorization headers, or raw secret-like configuration values.
- Never automatically retry a side-effecting tool unless it explicitly opts in.
- Preserve existing user changes and avoid unrelated rewrites.
- Do not add dependencies when a small, well-tested internal implementation is sufficient.
- Update public API documentation and examples in the same change as public API behavior.

Before declaring a slice complete:

- Run the relevant unit and integration tests.
- Run type checking, linting, and package builds once those scripts exist.
- Confirm emitted events and errors are useful to callers, not merely internally convenient.
- Update roadmap status only for work that is implemented and verified.
- Record any intentional deviation in `docs/DECISIONS.md`.

## Required Quality Gates

The release is not complete until all of the following pass:

- Agent loop supports final text, tools, multi-turn sessions, handoffs, and structured output.
- Every loop exit is bounded and has an explicit stop reason.
- Tool inputs and final structured outputs are schema validated.
- Guardrails cover input, output, tool execution, and approval denial.
- Memory and JSON-file sessions pass round-trip and corruption tests.
- OpenAI and Anthropic adapters pass the same provider contract suite.
- Streaming event order and terminal behavior are deterministic.
- Traces contain model calls, tools, handoffs, retries, timing, usage, and failures.
- Both examples compile and demonstrate the documented flows.
- A clean temporary consumer can install the packed artifact and use its declarations.
- Documentation builds without broken internal links.

Live model tests must be opt-in. Normal CI must not require API keys.

## Scope Boundaries

The MVP targets Node.js 22+ and ESM. The workspace uses pnpm 11 and CI validates Node.js 22 and 24. Do not add CommonJS, browser, edge, Redis, SQLite, distributed coordination, a visual workflow builder, or a hosted interactive application unless the product specification is deliberately revised.

`Dexora` is a working product name. Unrelated products already use that word, so npm registry and trademark checks are required immediately before public release. Do not rename code ad hoc during implementation.
