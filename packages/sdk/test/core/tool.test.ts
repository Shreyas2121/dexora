import { z } from "zod";
import { describe, expect, expectTypeOf, it } from "vitest";

import {
  ConfigurationError,
  ValidationError,
  defineTool,
  type Tool,
  type ToolContext,
  type ToolDefinition,
  type ToolRisk,
} from "../../src/core/index.js";

const context: ToolContext = {
  agentName: "support",
  metadata: {},
  runId: "run-1",
  sessionId: "session-1",
  signal: new AbortController().signal,
};

function createTool() {
  return defineTool({
    name: "get_order",
    description: "Find an order by identifier.",
    input: z.object({
      orderId: z.string(),
    }),
    execute: async ({ orderId }) => ({
      orderId,
      status: "shipped" as const,
    }),
  });
}

describe("defineTool", () => {
  it("infers schema input and asynchronous result types", async () => {
    const tool = createTool();
    const input = tool.parse({ orderId: "A-42" });
    const result = await tool.execute(input, context);

    expectTypeOf(input).toEqualTypeOf<{ orderId: string }>();
    expectTypeOf(result).toEqualTypeOf<{ orderId: string; status: "shipped" }>();
    expect(result).toEqual({ orderId: "A-42", status: "shipped" });
  });

  it("supports synchronous execution", () => {
    const tool = defineTool({
      name: "add",
      description: "Add two numbers.",
      input: z.object({ left: z.number(), right: z.number() }),
      execute: ({ left, right }) => left + right,
    });

    expect(tool.execute(tool.parse({ left: 2, right: 3 }), context)).toBe(5);
  });

  it("normalizes schema validation failures", () => {
    const tool = createTool();

    expect(() => tool.parse({ orderId: 42 })).toThrow(ValidationError);

    try {
      tool.parse({ orderId: 42 });
      expect.unreachable("Expected tool parsing to fail.");
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).details).toMatchObject({
        toolName: "get_order",
        issues: [{ path: "orderId" }],
      });
    }
  });

  it("uses safe defaults and freezes copied configuration", () => {
    const retry = { attempts: 2 };
    const tool = defineTool({
      name: "update_order",
      description: "Update an order.",
      input: z.object({ orderId: z.string() }),
      risk: "write",
      retry,
      timeoutMs: 1_000,
      execute: ({ orderId }) => ({ orderId }),
    });

    retry.attempts = 9;

    expect(tool.risk).toBe("write");
    expect(tool.timeoutMs).toBe(1_000);
    expect(tool.retry).toEqual({ attempts: 2 });
    expect(Object.isFrozen(tool)).toBe(true);
    expect(Object.isFrozen(tool.retry)).toBe(true);
    expect(createTool().risk).toBe("read");
  });

  it("preserves typed custom serialization", () => {
    const tool = defineTool({
      name: "timestamp",
      description: "Return a timestamp.",
      input: z.object({}),
      execute: () => new Date("2026-08-01T00:00:00.000Z"),
      serialize: (date) => date.toISOString(),
    });

    expect(tool.serialize?.(new Date("2026-08-01T00:00:00.000Z"))).toBe("2026-08-01T00:00:00.000Z");
  });

  it.each([
    ["1invalid", "description", 1, 0, "read"],
    ["valid_name", "   ", 1, 0, "read"],
    ["valid_name", "description", 0, 0, "read"],
    ["valid_name", "description", 1, -1, "read"],
    ["valid_name", "description", 1, 0, "critical"],
  ])("rejects invalid configuration %#", (name, description, timeoutMs, attempts, risk) => {
    expect(() =>
      defineTool({
        name,
        description,
        input: z.object({}),
        timeoutMs,
        retry: { attempts },
        risk: risk as ToolRisk,
        execute: () => null,
      }),
    ).toThrow(ConfigurationError);
  });

  it("rejects non-schema input from JavaScript callers", () => {
    const definition = {
      name: "invalid_schema",
      description: "Has an invalid schema.",
      input: {},
      execute: () => null,
    } as unknown as ToolDefinition<unknown, null>;

    expect(() => defineTool(definition)).toThrow(ConfigurationError);
  });

  it.each([
    null,
    {
      name: "invalid_retry",
      description: "Invalid retry.",
      input: z.object({}),
      retry: null,
      execute: () => null,
    },
    {
      name: "invalid_execute",
      description: "Invalid execution function.",
      input: z.object({}),
      execute: null,
    },
    {
      name: "invalid_serializer",
      description: "Invalid serializer.",
      input: z.object({}),
      execute: () => null,
      serialize: 42,
    },
  ])("normalizes malformed JavaScript definitions %#", (definition) => {
    expect(() => defineTool(definition as unknown as ToolDefinition<unknown, unknown>)).toThrow(
      ConfigurationError,
    );
  });

  it("retains the public typed tool contract", () => {
    expectTypeOf(createTool()).toMatchTypeOf<
      Tool<{ orderId: string }, { orderId: string; status: "shipped" }>
    >();
  });
});
