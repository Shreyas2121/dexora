import { describe, expect, it } from "vitest";

import type {
  ModelChunk,
  ModelProvider,
  ModelRequest,
  ModelResponse,
} from "../../src/core/index.js";

export type ProviderContractScenario =
  | {
      readonly response: ModelResponse;
      readonly type: "generate";
    }
  | {
      readonly chunks: readonly ModelChunk[];
      readonly response: ModelResponse;
      readonly type: "stream";
    };

export interface ProviderContractHarness {
  readonly provider: ModelProvider;
  requests(): readonly ModelRequest[];
}

export type ProviderContractFactory = (
  scenario: ProviderContractScenario,
) => ProviderContractHarness;

function createRequest(): ModelRequest {
  return {
    messages: [
      { role: "system", content: "Be accurate." },
      { role: "user", content: "Where is A-42?" },
    ],
    metadata: { test: true },
    model: "contract-model",
    outputSchema: {
      type: "object",
      properties: {
        answer: { type: "string" },
      },
    },
    signal: new AbortController().signal,
    tools: [
      {
        name: "get_order",
        description: "Look up an order.",
        inputSchema: {
          type: "object",
          properties: {
            orderId: { type: "string" },
          },
        },
      },
    ],
  };
}

const usage = {
  inputTokens: 10,
  outputTokens: 4,
  totalTokens: 14,
};

const response: ModelResponse = {
  finishReason: "tool_calls",
  text: "",
  toolCalls: [
    {
      id: "call-1",
      name: "get_order",
      arguments: { orderId: "A-42" },
    },
  ],
  usage,
};

const chunks: readonly ModelChunk[] = [
  { type: "text_delta", delta: "Checking" },
  {
    type: "tool_call",
    toolCall: {
      id: "call-1",
      name: "get_order",
      arguments: { orderId: "A-42" },
    },
  },
  {
    type: "completed",
    finishReason: "tool_calls",
    usage,
  },
];

export function registerModelProviderContract(
  name: string,
  createHarness: ProviderContractFactory,
): void {
  describe(`${name} model-provider contract`, () => {
    it("generates a normalized response and preserves the portable request", async () => {
      const harness = createHarness({ type: "generate", response });
      const request = createRequest();

      await expect(harness.provider.generate(request)).resolves.toEqual(response);
      expect(harness.provider.id).not.toHaveLength(0);
      expect(harness.provider.capabilities).toEqual(
        expect.objectContaining({
          streaming: expect.any(Boolean),
          structuredOutput: expect.any(Boolean),
          tools: expect.any(Boolean),
          usage: expect.any(Boolean),
        }),
      );
      expect(harness.requests()).toEqual([request]);
    });

    it("streams normalized text, tool calls, completion, and usage", async () => {
      const harness = createHarness({ type: "stream", chunks, response });
      const request = createRequest();
      const streamed: ModelChunk[] = [];

      if (harness.provider.stream === undefined) {
        throw new Error("Contract fixture does not implement streaming.");
      }

      for await (const chunk of harness.provider.stream(request)) {
        streamed.push(chunk);
      }

      expect(streamed).toEqual(chunks);
      expect(harness.requests()).toEqual([request]);
    });
  });
}
