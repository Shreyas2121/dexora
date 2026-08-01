import type { JsonObject } from "./types/json.js";
import type { ConversationMessage, ModelToolCall } from "./types/messages.js";
import type { TokenUsage } from "./types/usage.js";

export interface ProviderCapabilities {
  readonly streaming: boolean;
  readonly structuredOutput: boolean;
  readonly tools: boolean;
  readonly usage: boolean;
}

export interface ModelToolDefinition {
  readonly description: string;
  readonly inputSchema: JsonObject;
  readonly name: string;
}

export interface ModelRequest {
  readonly messages: readonly ConversationMessage[];
  readonly metadata: JsonObject;
  readonly model: string;
  readonly outputSchema?: JsonObject;
  readonly signal: AbortSignal;
  readonly tools: readonly ModelToolDefinition[];
}

export type ModelFinishReason = "stop" | "tool_calls" | "length" | "content_filter" | "other";

export interface ModelResponse {
  readonly finishReason: ModelFinishReason;
  readonly text: string;
  readonly toolCalls: readonly ModelToolCall[];
  readonly usage?: TokenUsage;
}

export interface ModelTextDeltaChunk {
  readonly delta: string;
  readonly type: "text_delta";
}

export interface ModelToolCallChunk {
  readonly toolCall: ModelToolCall;
  readonly type: "tool_call";
}

export interface ModelCompletedChunk {
  readonly finishReason: ModelFinishReason;
  readonly type: "completed";
  readonly usage?: TokenUsage;
}

export type ModelChunk = ModelTextDeltaChunk | ModelToolCallChunk | ModelCompletedChunk;

export interface ModelProvider {
  readonly capabilities: Readonly<ProviderCapabilities>;
  readonly id: string;
  generate(request: ModelRequest): Promise<ModelResponse>;
  stream?(request: ModelRequest): AsyncIterable<ModelChunk>;
}
