# Dexora Product Specification

- Status: Approved for implementation
- Release target: Competition-ready MVP
- Runtime target: Node.js 22+, ESM, TypeScript

## 1. Product Definition

Dexora is an open-source SDK for TypeScript developers building agents that call tools, preserve conversations, delegate to specialists, return typed data, and expose their execution in real time.

### Target user

The primary user is a backend or full-stack TypeScript developer who can call a model API but needs a dependable runtime around it. They value provider choice, strong types, testability, and explicit operational controls more than a visual workflow editor or a large catalog of integrations.

### Problem

Raw model APIs leave every application to rebuild the same difficult behavior: tool loops, validation, retries, state persistence, handoff limits, approvals, streaming, and debugging. Large frameworks solve some of this but may introduce provider coupling, graph abstractions, hidden control flow, or a surface too broad to audit quickly.

### Product promise

Dexora provides a small set of composable primitives whose execution is bounded, typed, provider-neutral, and fully observable. Developers can understand a run by reading the public runtime flow and its trace.

## 2. MVP User Capabilities

A developer can:

1. Define an agent with a name, instructions, and model selection.
2. Add synchronous or asynchronous custom tools with Zod input validation and inferred TypeScript types.
3. Run an agent to a final result or consume typed streaming events.
4. Continue a conversation using an in-memory or JSON-file session.
5. Allow explicit handoffs to registered specialist agents.
6. apply input, output, and tool guardrails, including human approval for risky tools.
7. Request schema-validated structured output with controlled repair attempts.
8. Configure model retries and ordered provider/model fallbacks.
9. Cancel runs and rely on hard limits for turns, tools, handoffs, repetition, and time.
10. Inspect a trace containing timing, usage, model calls, tools, handoffs, retries, guardrails, and terminal outcome.
11. Test all of the above offline with a deterministic scripted provider.

The MVP is distributed as one npm package, `dexora-agent-sdk`. Its portable runtime is exported from the root, while OpenAI, Anthropic, and deterministic testing helpers are exposed through `/openai`, `/anthropic`, and `/testing` subpaths. Users do not install separate adapter packages.

## 3. Core Behavior and Success Criteria

### Agent runtime

- Each run loads session state, validates input, constructs normalized context, calls a provider, processes tool calls or handoffs, validates output, persists successful state, and returns a terminal result.
- The runtime accepts plain string input for the MVP.
- A model turn may produce streamed text, one or more tool calls, or a final response.
- Tool results are returned to the active model in normalized messages.
- Every run ends as completed, failed, cancelled, or limit-exceeded; no loop may continue without a counter and limit.

### Tools

- Tool definitions require a unique name, description, input schema, and execution function.
- Invalid arguments never reach the execution function.
- Tool errors become typed, sanitized failure results and events. The model may recover if limits remain.
- Tools execute sequentially by default. Side-effecting tools are never retried automatically.
- Risky tools can require approval before execution.

### Handoffs

- Only agents listed in the active agent's handoff configuration are valid targets.
- The new agent receives the run conversation, session identity, and safe runtime context.
- The trace identifies source agent, target agent, reason, and handoff count.
- Total handoffs and repeated routes are bounded.

### Guardrails and approvals

- Input guardrails run before the first provider call.
- Tool guardrails run after argument validation but before approval and execution.
- Output guardrails run before the result is persisted or returned.
- A guardrail may allow, block, or return a transformed value. Tool guardrails may additionally require approval.
- If approval is required, the runtime calls the configured approval handler. Missing handlers and denials prevent the side effect, append a normalized denied tool result, and let the model explain or choose another action while ordinary loop limits remain in force.

### Sessions

- Agent definitions are immutable configuration, run state exists for one invocation, and session state persists conversation history across invocations.
- `InMemorySessionStore` supports tests and ephemeral applications.
- `JsonFileSessionStore` provides zero-infrastructure persistence with versioned data, atomic replacement, and clear corruption failures.
- Context construction retains instructions, current input, and recent coherent tool exchanges while trimming old history according to policy.

### Structured output

- A supplied Zod schema determines the result type.
- Provider-native structured response features are used when available without changing the public contract.
- Invalid JSON or schema violations return useful issues to a repair turn, up to two attempts by default.
- Exhausted repair attempts end with a typed structured-output error rather than returning unvalidated data.

### Streaming and tracing

- The streaming API is an async iterator with exactly one terminal event.
- Events have run ID, sequence number, timestamp, type, and typed payload.
- The final result is available as a promise on the stream object.
- Trace records and live events describe the same underlying state transitions.
- Secrets and recognized credentials are redacted before errors or traces leave the runtime.

### Providers and reliability

- OpenAI and Anthropic adapters implement one normalized provider contract.
- The mock adapter can script text, streaming deltas, tool calls, malformed output, usage, latency, and failures.
- Transient provider failures retry twice by default with exponential backoff and jitter.
- Explicit fallback models are tried only for configured provider/transient failure classes, not for validation errors or denied actions.
- `AbortSignal` and timeouts propagate through provider and tool calls.

## 4. Default Limits

| Limit                                    |     Default |
| ---------------------------------------- | ----------: |
| Model turns                              |          12 |
| Tool calls                               |          30 |
| Handoffs                                 |           4 |
| Repeated identical tool-call fingerprint |           3 |
| Total run duration                       | 120 seconds |
| One provider call                        |  30 seconds |
| Provider retries                         |           2 |
| Structured-output repair attempts        |           2 |
| Retained session messages                |          50 |

All limits are configurable per runtime run and validated before execution. Provider retries and structured-output repair attempts may be zero to disable them; every other limit must be a positive integer.

## 5. Examples and Documentation

### Support agent

Demonstrates a streamed customer-support conversation, async order lookup, Zod structured output, JSON-file persistence, and a second turn using the same session.

### Specialist team

Demonstrates triage-to-specialist handoffs, provider fallback, an approval-protected action, approval denial and approval success, and trace inspection.

Documentation must cover installation, quick start, agents, tools, providers, handoffs, guardrails, approvals, sessions, structured output, streaming, tracing, failure handling, API reference, and both examples. It must be sufficient to use the SDK without reading source.

## 6. Non-Goals for the MVP

- Browser, edge-runtime, or CommonJS compatibility.
- Redis, SQLite, database migrations, or distributed session locking.
- Durable pause-and-resume approval workflows across processes.
- Parallel tool execution.
- A graph DSL, autonomous planning subsystem, vector database, RAG pipeline, or tool marketplace.
- A hosted interactive demo application or visual agent builder.
- Compatibility wrappers for other agent frameworks.

## 7. Release Acceptance

The MVP is releasable when:

- All twelve assignment evaluation areas have an implemented and documented path.
- Offline tests cover success, failure, cancellation, and limit behavior for every core capability.
- Both real provider adapters pass a common contract suite.
- Both examples compile and their deterministic modes run in CI.
- Live smoke tests work when credentials are supplied but are not required by CI.
- The packed npm artifact installs into a clean Node.js 22 consumer with correct ESM exports and declarations.
- VitePress builds and is deployable to GitHub Pages.
- README, API docs, examples, demo script, and submission checklist are complete.
- The `dexora-agent-sdk` registry name and branding risk are rechecked before publishing.
