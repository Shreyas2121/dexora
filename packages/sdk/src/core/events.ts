import type { SerializedDexoraError } from "./errors/base.js";
import type { RunLimits } from "./limits.js";
import type { ModelFinishReason } from "./provider.js";
import type { ToolRisk } from "./tool.js";
import type { JsonValue } from "./types/json.js";
import type { TokenUsage } from "./types/usage.js";

export type GuardrailStage = "input" | "output" | "tool";
export type GuardrailAction = "allow" | "block" | "transform" | "require_approval";

export interface RunEventPayloadMap<TOutput = unknown> {
  readonly run_started: {
    readonly sessionId: string;
  };
  readonly run_completed: {
    readonly output: TOutput;
    readonly stopReason: "completed";
    readonly usage: TokenUsage;
  };
  readonly run_failed: {
    readonly error: SerializedDexoraError;
    readonly stopReason: "failed";
  };
  readonly run_cancelled: {
    readonly error: SerializedDexoraError;
    readonly stopReason: "cancelled";
  };
  readonly run_limit_reached: {
    readonly limit: keyof RunLimits;
    readonly stopReason: "limit_reached";
    readonly value: number;
  };
  readonly model_started: {
    readonly attempt: number;
    readonly model: string;
    readonly provider: string;
  };
  readonly text_delta: {
    readonly delta: string;
  };
  readonly model_completed: {
    readonly finishReason: ModelFinishReason;
    readonly usage?: TokenUsage;
  };
  readonly model_failed: {
    readonly attempt: number;
    readonly error: SerializedDexoraError;
    readonly model: string;
    readonly provider: string;
  };
  readonly retry_scheduled: {
    readonly attempt: number;
    readonly delayMs: number;
    readonly error: SerializedDexoraError;
  };
  readonly fallback_started: {
    readonly error: SerializedDexoraError;
    readonly fromModel: string;
    readonly fromProvider: string;
    readonly toModel: string;
    readonly toProvider: string;
  };
  readonly tool_started: {
    readonly arguments: JsonValue;
    readonly toolCallId: string;
    readonly toolName: string;
  };
  readonly tool_completed: {
    readonly durationMs: number;
    readonly result: JsonValue;
    readonly toolCallId: string;
    readonly toolName: string;
  };
  readonly tool_failed: {
    readonly durationMs: number;
    readonly error: SerializedDexoraError;
    readonly toolCallId: string;
    readonly toolName: string;
  };
  readonly guardrail_triggered: {
    readonly action: GuardrailAction;
    readonly guardrailName: string;
    readonly reason: string;
    readonly stage: GuardrailStage;
  };
  readonly approval_requested: {
    readonly reason: string;
    readonly risk: ToolRisk;
    readonly toolCallId: string;
    readonly toolName: string;
  };
  readonly approval_resolved: {
    readonly approved: boolean;
    readonly reason?: string;
    readonly toolCallId: string;
    readonly toolName: string;
  };
  readonly handoff_started: {
    readonly fromAgent: string;
    readonly toAgent: string;
  };
  readonly handoff_completed: {
    readonly fromAgent: string;
    readonly toAgent: string;
  };
  readonly session_loaded: {
    readonly messageCount: number;
    readonly revision: number;
    readonly sessionId: string;
  };
  readonly session_saved: {
    readonly messageCount: number;
    readonly revision: number;
    readonly sessionId: string;
  };
  readonly context_trimmed: {
    readonly removedMessageCount: number;
    readonly retainedMessageCount: number;
  };
  readonly output_repair_started: {
    readonly attempt: number;
    readonly issues: readonly JsonValue[];
  };
}

export type RunEventType = keyof RunEventPayloadMap<unknown>;

export type RunEventOf<TType extends RunEventType, TOutput = unknown> = Readonly<{
  agentName: string;
  payload: RunEventPayloadMap<TOutput>[TType];
  runId: string;
  sequence: number;
  timestamp: string;
  type: TType;
}>;

export type RunEvent<TOutput = unknown> = {
  readonly [TType in RunEventType]: RunEventOf<TType, TOutput>;
}[RunEventType];
