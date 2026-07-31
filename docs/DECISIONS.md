# Dexora Decision Log

This is a lightweight architecture decision record. Entries are append-only: when a decision changes, add a superseding entry rather than rewriting history.

## D-001: Competition-ready breadth with tested depth

- Status: Accepted
- Decision: Implement every scored capability end to end, keeping each feature deliberately small and testable.
- Consequence: Features outside the assignment, such as graph editors and RAG infrastructure, remain non-goals.

## D-002: TypeScript, Node.js 20+, ESM

- Status: Accepted
- Decision: Target modern Node.js only for the MVP.
- Consequence: The SDK can use built-in `fetch`, `AbortSignal`, and modern package exports without a CommonJS build.

## D-003: pnpm monorepo with VitePress documentation

- Status: Accepted
- Decision: Separate core, provider adapters, and testing helpers as workspace packages, with examples and docs alongside them.
- Consequence: Boundaries are enforceable while a single aggregate npm package can provide the initial public installation experience.

## D-004: Original provider-neutral loop

- Status: Accepted
- Decision: Dexora core owns orchestration. Official model client libraries and utilities are allowed; agent frameworks are not.
- Consequence: More runtime code must be maintained, but behavior remains auditable and satisfies the assignment's originality requirement.

## D-005: OpenAI, Anthropic, and scripted providers

- Status: Accepted
- Decision: Ship two real adapters and one deterministic test provider against one portable contract.
- Consequence: The abstraction is proven across different tool/streaming formats, while CI remains credential-free.

## D-006: Zod as the public schema system

- Status: Accepted
- Decision: Use Zod for tool inputs and structured outputs, and derive portable JSON Schema for providers.
- Consequence: Type inference and runtime validation share one source, at the cost of a public Zod dependency.

## D-007: Async-iterator streaming

- Status: Accepted
- Decision: `stream()` returns an async iterable of typed events with a `result` promise; `run()` consumes the same internal generator.
- Consequence: Runtime behavior cannot drift between streaming and non-streaming modes.

## D-008: Sequential tools and explicit side-effect retries

- Status: Accepted
- Decision: Execute model-requested tools sequentially. Do not retry tools unless configured, and require deliberate opt-in for write/dangerous tools.
- Consequence: Lower throughput than parallel execution, but deterministic ordering and safer side effects for the MVP.

## D-009: Callback-based approval

- Status: Accepted
- Decision: Approval is an async application callback within the active run. Missing approval handlers deny execution.
- Consequence: The MVP supports controlled risky actions but not durable cross-process pause/resume workflows.

## D-010: In-memory and atomic JSON-file sessions

- Status: Accepted
- Decision: Define a storage interface and ship memory plus JSON adapters.
- Consequence: Persistence is demonstrable without database infrastructure; distributed concurrency is explicitly unsupported.

## D-011: Working name Dexora

- Status: Accepted with release check
- Decision: Use Dexora as the project brand. Plan `dexora-agent-sdk`, `dexora-openai`, `dexora-anthropic`, and `dexora-testing` as public package names.
- Consequence: The name is inspired by Codex, but unrelated products use “Dexora.” Registry and trademark checks are mandatory before public release, and a coordinated rename may be required then.

## D-012: Lazy handoff definitions

- Status: Accepted
- Decision: Agents declare handoffs with a name, model-facing description, and lazy target resolver. The runtime resolves and validates every target once at run start.
- Consequence: Cyclic specialist relationships are possible without mutating agent configuration, while invalid targets fail before the first model call.

## D-013: Tool denials are recoverable model context

- Status: Accepted
- Decision: Tool guardrail blocks and approval denials prevent execution and become normalized denied tool results. Input and output blocks terminate the run.
- Consequence: An agent can explain a refusal or choose a safe alternative, while repetition and turn limits still bound the loop.

## D-014: Raise the minimum runtime to Node.js 22

- Status: Accepted; supersedes D-002
- Decision: Target Node.js 22+ and ESM, use pnpm 11 for the workspace, and validate Node.js 22 and 24 in CI.
- Consequence: Dexora can follow the current development-tool ecosystem without maintaining Node.js 20 compatibility. The package manifest, documentation, examples, and consumer tests must all enforce Node.js 22 or newer.

## D-015: Publish one SDK package with subpath modules

- Status: Accepted; supersedes the packaging portions of D-003 and D-011
- Decision: Publish only `dexora-agent-sdk`. Keep core, OpenAI, Anthropic, and testing code as internal source modules exposed through the root, `/openai`, `/anthropic`, and `/testing` entry points.
- Consequence: Users install one package and share one release version across all capabilities. Both official provider SDK dependencies are downloaded even when only one provider is used, but subpath imports prevent unused adapter modules from loading at runtime. Internal module boundaries and provider contract tests preserve architectural separation without multi-package release coordination.
