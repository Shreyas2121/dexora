import { describe, expect, it } from "vitest";

import type { ConversationMessage, JsonValue, TokenUsage } from "../../src/core/index.js";

function messageKind(message: ConversationMessage): string {
  switch (message.role) {
    case "system":
      return "system";
    case "user":
      return "user";
    case "assistant":
      return "assistant";
    case "tool":
      return "tool";
    default: {
      const exhaustive: never = message;
      return exhaustive;
    }
  }
}

describe("portable core types", () => {
  it("represents recursively nested JSON", () => {
    const value: JsonValue = {
      agent: "Dexora",
      capabilities: ["tools", { handoffs: true }],
      limits: {
        turns: 12,
      },
    };

    expect(value).toMatchObject({ agent: "Dexora" });
  });

  it("narrows every normalized message role", () => {
    const messages: readonly ConversationMessage[] = [
      { role: "system", content: "Be accurate." },
      { role: "user", content: "Find my order." },
      { role: "assistant", content: "", toolCalls: [] },
      {
        role: "tool",
        toolCallId: "call-1",
        toolName: "find_order",
        content: { status: "shipped" },
        isError: false,
      },
    ];

    expect(messages.map(messageKind)).toEqual(["system", "user", "assistant", "tool"]);
  });

  it("uses normalized token usage when a provider reports it", () => {
    const usage: TokenUsage = {
      inputTokens: 10,
      outputTokens: 5,
      totalTokens: 15,
    };

    expect(usage.totalTokens).toBe(15);
  });
});
