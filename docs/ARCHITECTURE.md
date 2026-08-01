# Dexora Architecture

Status: Implementation contract for the MVP

## 1. System Boundaries

Dexora core owns orchestration and depends only on provider-neutral contracts. Provider modules translate normalized requests and responses to official API clients. Storage adapters persist session records. Applications own tools, approval decisions, and external trace export.

```text
Application
  -> Agent + tools + guardrails
  -> DexoraRuntime
       -> SessionStore
       -> Context policy
       -> ModelProvider adapter -> OpenAI / Anthropic
       -> Tool and approval pipeline -> application side effects
       -> Event bus and trace collector -> application/exporter
```

The runtime must not import provider SDK types. Provider adapters may import core types, never the reverse. These boundaries are enforced as source modules inside one published package rather than as separate npm packages.

Public entry points are fixed as:

- `dexora-agent-sdk` for agents, runtime, tools, guardrails, sessions, events, traces, and portable types.
- `dexora-agent-sdk/openai` for the OpenAI adapter.
- `dexora-agent-sdk/anthropic` for the Anthropic adapter.
- `dexora-agent-sdk/testing` for the scripted provider, fake clocks, and test helpers.

Provider adapters are not re-exported from the root entry point. This prevents importing provider SDK modules when an application uses only the portable core while retaining a single installation command.

## 2. Public API Shape

The declarations below specify intent; exact syntax may be refined only if type tests demonstrate a better developer experience without changing behavior.

### Agent

```ts
type ModelTarget = {
  provider: string;
  model: string;
};

type HandoffDefinition = {
  name: string;
  description: string;
  resolve: () => Agent<unknown>;
};

type AgentConfig<TOutput = string> = {
  name: string;
  instructions: string | ((context: InstructionContext) => MaybePromise<string>);
  model: ModelTarget;
  fallbacks?: readonly ModelTarget[];
  tools?: readonly AnyTool[];
  handoffs?: readonly HandoffDefinition[];
  inputGuardrails?: readonly InputGuardrail[];
  outputGuardrails?: readonly OutputGuardrail<TOutput>[];
  toolGuardrails?: readonly ToolGuardrail[];
  outputSchema?: z.ZodType<TOutput>;
  limits?: Partial<RunLimits>;
};

class Agent<TOutput = string> {
  constructor(config: AgentConfig<TOutput>);
}
```

Agent configuration is copied/frozen at construction so a run cannot observe configuration mutation.
Lazy `resolve` functions allow agents to refer to each other without mutable configuration. They are resolved and validated once at run start; the resolved agent name must equal the definition name.

### Tools

```ts
type ToolDefinition<TInput, TResult> = {
  name: string;
  description: string;
  input: z.ZodType<TInput>;
  execute(input: TInput, context: ToolContext): Promise<TResult> | TResult;
  timeoutMs?: number;
  risk?: "read" | "write" | "dangerous";
  retry?: { attempts: number };
  serialize?: (result: TResult) => JsonValue;
};

declare function defineTool<TInput, TResult>(
  definition: ToolDefinition<TInput, TResult>,
): Tool<TInput, TResult>;
```

Tool names must match a portable identifier pattern and be unique within an agent. Results must serialize to normalized JSON/text before being sent to a provider.

### Runtime

```ts
type RunOptions = {
  sessionId?: string;
  signal?: AbortSignal;
  limits?: Partial<RunLimits>;
  approval?: ApprovalHandler;
  metadata?: Record<string, JsonValue>;
};

class DexoraRuntime {
  constructor(options: RuntimeOptions);
  run<T>(agent: Agent<T>, input: string, options?: RunOptions): Promise<RunResult<T>>;
  stream<T>(agent: Agent<T>, input: string, options?: RunOptions): AgentStream<T>;
}

interface AgentStream<T> extends AsyncIterable<RunEvent> {
  readonly result: Promise<RunResult<T>>;
}
```

`run()` and `stream()` use the same internal execution path. `run()` drains events internally; it must not be a separate runtime implementation.

### Result

```ts
type RunResult<T> = {
  runId: string;
  sessionId: string;
  output: T;
  stopReason: "completed";
  usage: Usage;
  trace: RunTrace;
};
```

Non-success terminals reject with a typed `DexoraError` carrying run/session IDs, safe details, stop reason, and partial trace. Unvalidated partial text is never presented as successful output.

## 3. Normalized Provider Contract

```ts
interface ModelProvider {
  readonly id: string;
  readonly capabilities: ProviderCapabilities;
  generate(request: ModelRequest): Promise<ModelResponse>;
  stream?(request: ModelRequest): AsyncIterable<ModelChunk>;
}
```

`ModelRequest` contains target model, normalized system/user/assistant/tool messages, portable tool schemas, optional structured-output JSON schema, sampling-independent metadata, and `AbortSignal`. `ModelResponse` contains text fragments or final text, zero or more normalized tool calls, finish reason, and normalized usage.

Adapters must:

- Translate portable tool schemas and tool result messages accurately.
- Keep provider tool-call IDs stable through the response cycle.
- Normalize provider rate-limit, authentication, timeout, server, invalid-request, and cancellation failures.
- Declare capabilities such as streaming, tools, native structured output, and usage reporting.
- Avoid logging requests or credentials internally.

Fallback is a runtime concern. The adapter never selects another provider.

## 4. Runtime State Machine

```text
created
 -> loading_session
 -> input_guardrails
 -> building_context
 -> calling_model
      -> retry_wait -> calling_model
      -> executing_tools -> building_context
      -> handing_off -> building_context
      -> validating_output
           -> repairing_output -> calling_model
           -> output_guardrails
 -> persisting_session
 -> completed

Any active state -> failed | cancelled | limit_exceeded
```

One internal async generator owns transitions and emits events. Counters and deadlines are checked before starting each model call, tool, repair, retry, or handoff. A terminal transition occurs exactly once.

### Turn processing

1. Resolve active agent instructions and tools.
2. Build a normalized request using session messages and current run state.
3. Call the selected target through the retry policy.
4. Append the assistant response to run state.
5. If tool calls exist, validate and execute each sequentially, append each result, then continue.
6. If a reserved handoff call exists, validate the target, emit the handoff, switch active agent, and continue.
7. Otherwise treat the response as final candidate output and validate it.

Handoffs should use an internal reserved tool representation so providers receive an ordinary portable tool while application tools remain distinguishable in events and traces.

### Repetition protection

A tool-call fingerprint consists of active agent, normalized tool name, and canonicalized validated arguments. Three identical consecutive fingerprints trigger `RepetitionLimitError`. The handoff route fingerprint is source and target agent; repeated oscillation contributes to the handoff limit and is visible in trace data.

## 5. Guardrail and Approval Pipeline

Guardrails return discriminated decisions:

```ts
type GuardrailDecision<T> =
  | { action: "allow"; value?: T }
  | { action: "block"; reason: string; code?: string }
  | { action: "transform"; value: T; reason?: string };

type ToolGuardrailDecision =
  GuardrailDecision<ToolInvocation> | { action: "require_approval"; reason: string };
```

Pipeline order for a tool:

1. Resolve the named tool.
2. Parse arguments with its Zod schema.
3. Run tool guardrails in configured order, passing transformed invocation forward.
4. Require approval when a guardrail requests it or the application's policy marks the risk level as gated.
5. Execute with a composed timeout/abort signal.
6. Serialize result or normalize error.

The approval request includes safe run, session, agent, tool, validated arguments, risk, and reason fields. A missing handler behaves as denial. Tool guardrail blocks and denied approvals never call `execute`; they append a normalized denied tool result and emit guardrail, approval where applicable, and `tool_failed` events. The model may recover or explain the denial while run limits prevent repetition. Input and output guardrail blocks remain terminal failures.

Input/output transformations must themselves pass the next validation boundary. Output guardrails run only after structured validation and their transformed output is validated again before success.

## 6. Sessions and Context

```ts
interface SessionStore {
  load(sessionId: string): Promise<SessionRecord | null>;
  save(session: SessionRecord, expectedVersion?: number): Promise<void>;
  delete?(sessionId: string): Promise<void>;
}
```

`SessionRecord` contains schema version, session ID, revision, created/updated timestamps, normalized conversation messages, and safe application metadata. It excludes traces, provider credentials, agent instances, functions, and unresolved tool state.

- New session IDs are generated when absent.
- A successful run appends its coherent conversation and saves it.
- Failed/cancelled runs do not commit incomplete assistant/tool exchanges to persistent history.
- JSON storage maps safe encoded session IDs to files below one configured directory, rejects path traversal, uses temp-file-plus-rename replacement, and reports malformed/version-incompatible content explicitly.
- Optimistic revision checks prevent silent overwrites within supported adapters.

Context trimming works on message groups so assistant tool calls are never separated from their tool results. It retains instructions, the current input, and the newest groups up to 50 messages by default. A `context_trimmed` event records counts, never discarded content.

## 7. Structured Output

The runtime converts the Zod schema to portable JSON Schema for provider hints. Final parsing follows this order:

1. Use provider structured data when returned.
2. Otherwise extract exactly one JSON value from final text; Markdown fences may be removed, but prose must not be silently guessed around ambiguous JSON.
3. Parse and validate with Zod.
4. On failure, append concise validation issues and request a corrected value without tools.
5. Repeat up to the repair limit, then throw `StructuredOutputError` with safe validation details.

String-output agents skip JSON parsing but still run output guardrails.

## 8. Events and Traces

Every event contains `runId`, monotonically increasing `sequence`, ISO timestamp, active agent name, and a typed payload. Required event families are:

- Run: `run_started`, `run_completed`, `run_failed`, `run_cancelled`, `run_limit_reached`.
- Model: `model_started`, `text_delta`, `model_completed`, `model_failed`, `retry_scheduled`, `fallback_started`.
- Tools: `tool_started`, `tool_completed`, `tool_failed`.
- Safety: `guardrail_triggered`, `approval_requested`, `approval_resolved`.
- Agents: `handoff_started`, `handoff_completed`.
- State: `session_loaded`, `session_saved`, `context_trimmed`, `output_repair_started`.

The trace collector consumes these transitions and stores spans with start/end timing, status, safe inputs or summaries, usage, and errors. Large/raw content inclusion is opt-in. A `TraceExporter` receives a completed immutable trace and cannot affect the run result if export fails; export failure is reported through a configurable diagnostic hook.

## 9. Errors, Retries, and Secret Safety

All public terminal failures extend `DexoraError` and include a stable code. Required subclasses/categories include configuration, validation, provider authentication, provider transient, timeout, cancellation, tool execution, approval denied, guardrail blocked, handoff, structured output, session storage, and run limit. Approval and tool-guardrail errors may also appear as normalized recoverable tool results; their error classes are used when policy evaluation itself fails or the runtime cannot continue safely.

Retry rules:

- Retry provider rate limits, transient server/network errors, and configured timeouts when the deadline permits.
- Do not retry authentication, invalid request, guardrail, approval, schema, cancellation, or limit failures.
- Use exponential backoff with jitter through an injectable sleeper for deterministic tests.
- Tool retries require explicit per-tool configuration and are disabled for `write`/`dangerous` risk unless deliberately opted in.

Redaction traverses safe diagnostic objects and masks keys matching credential/token/authorization patterns. Provider adapter configuration, environment variables, and request headers must never enter sessions or traces. Error causes may remain available internally but public serialization must contain only redacted data.

## 10. Test Architecture

- Unit tests cover isolated validation, policies, reducers, state transitions, serialization, and adapters.
- A scripted provider queues model responses/errors and records requests. It is the foundation for deterministic runtime integration tests.
- One provider contract suite is executed against OpenAI, Anthropic, and scripted-adapter fixtures where applicable.
- Type tests confirm inferred tool inputs, structured `RunResult<T>`, event narrowing, and invalid configuration failures.
- Fake clocks, IDs, and sleepers remove timing randomness.
- Live provider smoke tests are separate, opt-in, and excluded from normal coverage requirements.
