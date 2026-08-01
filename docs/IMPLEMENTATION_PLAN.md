# Dexora Implementation Plan

- Status: Ready to implement
- Strategy: Build a deterministic vertical slice before adding real providers or presentation layers.

## Status Legend

- `PENDING`: not started.
- `ACTIVE`: implementation is underway and not yet fully verified.
- `DONE`: acceptance checks pass and supporting docs are updated.
- `BLOCKED`: an external decision or dependency prevents progress; record the reason next to the phase.

Only mark a phase `DONE` after its verification gate passes.

## Phase 0 — Repository Foundation (`DONE`)

Local setup and the complete quality gate pass. GitHub Actions also succeeds on Node.js 22 and 24.

Create the pnpm 11 workspace, the single SDK package manifest, TypeScript project configuration, Node 22+ engine requirement, root and subpath ESM exports, Vitest, linting, formatting, VitePress skeleton, MIT license, and CI workflow.

Acceptance:

- Clean install succeeds with the selected pnpm version.
- Type check, lint, test, package build, and docs build scripts exist and pass on an empty skeleton.
- CI runs on Node 22 and 24 without secrets.
- Root, `/openai`, `/anthropic`, and `/testing` export and declaration conventions are fixed before runtime code spreads.

## Phase 1 — Core Contracts and Test Harness (`DONE`)

Implement normalized messages, JSON values, agent configuration validation, tools, model-provider contracts, usage, limits, IDs/clock abstractions, event union, error taxonomy, and the scripted mock provider.

Normalized JSON/messages/usage/environment/errors/limits, typed tools, immutable agent configuration, provider and event contracts, deterministic IDs/clock, and the scripted provider are implemented. The shared provider contract suite, public declaration isolation audit, full repository gate, and documentation build pass.

Acceptance:

- Invalid names, duplicate tools/handoffs, malformed limits, and unsupported configuration fail early with stable errors.
- Tool and output generics pass type tests.
- The scripted provider can record requests and emit final text, chunks, tool calls, usage, delays, and normalized failures.
- Public exports contain no real-provider types.

## Phase 2 — Minimal Agent Loop and Tools (`PENDING`)

Build one internal async-generator runtime used by both `run()` and `stream()`. Support final text, streamed deltas, sequential tool execution, argument validation, tool results, failures, aborts, turn/tool/time limits, and repetition detection.

Acceptance:

- Deterministic tests cover direct response, one/multiple tools, async tools, invalid arguments, recoverable tool error, timeout, cancellation, repetition, and every limit.
- Event sequences are monotonic and contain exactly one terminal event.
- Non-success exits reject with typed errors and a partial trace.

## Phase 3 — Sessions and Context (`PENDING`)

Implement session records, `SessionStore`, in-memory storage, JSON-file storage, successful-run commit behavior, revision checks, and coherent context trimming.

Acceptance:

- A second run sees the first run's conversation.
- Failed/cancelled incomplete exchanges are not persisted.
- File writes are atomic and reject traversal, corruption, stale revisions, and unsupported schema versions.
- Trimming never separates a tool request from its result and emits only counts in events.

## Phase 4 — Guardrails and Approvals (`PENDING`)

Implement ordered input/output/tool guardrails, allow/block/transform decisions, tool risk metadata, approval handler requests, missing-handler denial, and secret redaction.

Acceptance:

- Blocked input causes no model call; blocked/denied tools cause no execution and return a normalized denial to the model; blocked output is never persisted.
- Transformations pass through subsequent guardrails and are revalidated at boundaries.
- Approval events show request and outcome without leaking configured secrets.
- Tests prove a denied side effect was never invoked.

## Phase 5 — Handoffs (`PENDING`)

Expose lazy configured handoff definitions to providers as reserved portable tools. Resolve and validate targets once at run start, then implement active-agent switching, context preservation, events, trace records, total limit, and repeated-route protection.

Acceptance:

- A triage agent hands off to a specialist that uses its own instructions/tools and returns the final result.
- Unknown and unauthorized targets fail safely.
- Context and session identity survive the switch.
- Ping-pong and self-handoff scenarios cannot loop indefinitely.

## Phase 6 — Structured Output (`PENDING`)

Add Zod-to-JSON-Schema hints, portable provider capability detection, strict parsing, validation diagnostics, type preservation, and bounded repair turns with tools disabled.

Acceptance:

- Valid native and text JSON responses return inferred output types.
- Fenced JSON is handled; ambiguous prose plus JSON is rejected.
- Invalid JSON and schema mismatches can repair, then fail with useful typed errors when exhausted.
- Output transformations are revalidated.

## Phase 7 — Reliability, Fallback, and Trace Export (`PENDING`)

Implement provider retry policy, injectable backoff/jitter, explicit ordered fallbacks, completed trace spans, usage aggregation, exporter isolation, and final diagnostic redaction audit.

Acceptance:

- Only retryable provider failures retry or fall back.
- Deadlines and cancellation interrupt waits and downstream calls.
- Side-effecting tools do not retry by default.
- Trace export failure cannot change a successful agent result.
- Traces cover model calls, tools, handoffs, retries, safety decisions, timing, usage, and terminal outcome.

## Phase 8 — OpenAI and Anthropic Adapters (`PENDING`)

Implement adapters using official provider SDKs. Map messages, tools, streaming, structured output capabilities, usage, finish reasons, cancellation, and error categories.

Acceptance:

- Both adapters pass the shared provider contract fixtures.
- Adapter-specific objects do not cross the core boundary.
- Live smoke tests are opt-in and skip clearly without credentials.
- OpenAI primary to Anthropic fallback works in a scripted integration test.

## Phase 9 — Examples and Documentation (`PENDING`)

Complete the support-agent and specialist-team examples. Convert design docs into the VitePress information architecture and add installation, guides, API reference, troubleshooting, product pitch, architecture diagram, and runnable snippets.

Acceptance:

- Both examples compile and offer deterministic mock mode plus documented live-provider mode.
- Every public export is documented.
- A new developer can complete quick start without reading source.
- Docs build has no broken internal links.

## Phase 10 — Release and Submission Readiness (`PENDING`)

Add package provenance/release workflow, packed-consumer tests, changelog/versioning, security policy, contribution guide, demo script, video shot list, and submission checklist. Deploy docs and publish only when credentials and public accounts are available.

Acceptance:

- The public package's `pnpm pack` output contains only intended runtime files, declarations, README, and license.
- A temporary Node 22 ESM project installs the one packed package and exercises the root, OpenAI, Anthropic, and testing subpath exports.
- GitHub Pages deployment workflow is ready or deployed.
- Npm/repository/brand availability is rechecked.
- Manual checklist identifies remaining GitHub, npm, social-post, and video URLs without claiming they already exist.

## Cross-Phase Verification Matrix

| Requirement                        | Primary phases             |
| ---------------------------------- | -------------------------- |
| Original runtime and safe stopping | 2, 7                       |
| Typed async tools                  | 1, 2                       |
| Handoffs                           | 5                          |
| Guardrails and approval            | 4                          |
| Memory and persistent sessions     | 3                          |
| Structured output                  | 6                          |
| Streaming events                   | 1, 2                       |
| Retries, fallback, timeouts        | 2, 7, 8                    |
| Tracing                            | 2, 4, 5, 7                 |
| Provider abstraction               | 1, 8                       |
| Developer experience               | all phases, finalized in 9 |
| Product pitch and demo             | 9, 10                      |
