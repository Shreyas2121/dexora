import { z } from "zod";
import { describe, expect, expectTypeOf, it } from "vitest";

import { Agent, ConfigurationError, defineTool, type AgentConfig } from "../../src/core/index.js";

const lookupTool = defineTool({
  name: "lookup",
  description: "Look up a record.",
  input: z.object({ id: z.string() }),
  execute: ({ id }) => ({ id }),
});

function createAgent(overrides: Partial<AgentConfig> = {}): Agent {
  return new Agent({
    name: "support",
    instructions: "Resolve customer questions accurately.",
    model: {
      provider: "openai",
      model: "gpt-5-mini",
    },
    ...overrides,
  });
}

describe("Agent", () => {
  it("creates an immutable minimal agent with resolved defaults", () => {
    const agent = createAgent();

    expect(agent.name).toBe("support");
    expect(agent.model).toEqual({ provider: "openai", model: "gpt-5-mini" });
    expect(agent.tools).toEqual([]);
    expect(agent.fallbacks).toEqual([]);
    expect(agent.handoffs).toEqual([]);
    expect(agent.limits.maxTurns).toBe(12);
    expect(Object.isFrozen(agent)).toBe(true);
    expect(Object.isFrozen(agent.model)).toBe(true);
    expect(Object.isFrozen(agent.tools)).toBe(true);
  });

  it("copies mutable caller arrays and nested targets", () => {
    const model = { provider: "openai", model: "gpt-5-mini" };
    const fallback = { provider: "anthropic", model: "claude-sonnet" };
    const tools = [lookupTool];
    const fallbacks = [fallback];
    const agent = new Agent({
      name: "support",
      instructions: "Be helpful.",
      model,
      tools,
      fallbacks,
    });

    model.model = "changed";
    fallback.model = "changed";
    tools.length = 0;
    fallbacks.length = 0;

    expect(agent.model.model).toBe("gpt-5-mini");
    expect(agent.fallbacks).toEqual([{ provider: "anthropic", model: "claude-sonnet" }]);
    expect(agent.tools).toEqual([lookupTool]);
    expect(Object.isFrozen(agent.fallbacks[0])).toBe(true);
  });

  it("preserves dynamic instructions without invoking them", async () => {
    let calls = 0;
    const instructions = async () => {
      calls += 1;
      return "Dynamic instructions";
    };
    const agent = createAgent({ instructions });

    expect(calls).toBe(0);
    expect(typeof agent.instructions).toBe("function");
    if (typeof agent.instructions === "function") {
      await expect(
        agent.instructions({ metadata: {}, runId: "run-1", sessionId: "session-1" }),
      ).resolves.toBe("Dynamic instructions");
    }
    expect(calls).toBe(1);
  });

  it("resolves configured run limits", () => {
    expect(createAgent({ limits: { maxTurns: 4 } }).limits.maxTurns).toBe(4);
  });

  it("does not invoke lazy handoff resolvers during construction", () => {
    let calls = 0;
    const specialist = createAgent({ name: "specialist" });
    const agent = createAgent({
      handoffs: [
        {
          name: "specialist",
          description: "Delegate specialist questions.",
          resolve: () => {
            calls += 1;
            return specialist;
          },
        },
      ],
    });

    expect(calls).toBe(0);
    expect(agent.handoffs[0]?.resolve()).toBe(specialist);
    expect(calls).toBe(1);
    expect(Object.isFrozen(agent.handoffs[0])).toBe(true);
  });

  it("rejects duplicate tools", () => {
    expect(() => createAgent({ tools: [lookupTool, lookupTool] })).toThrow(ConfigurationError);
  });

  it("rejects duplicate handoffs", () => {
    const specialist = createAgent({ name: "specialist" });
    const handoff = {
      name: "specialist",
      description: "Delegate specialist questions.",
      resolve: () => specialist,
    };

    expect(() => createAgent({ handoffs: [handoff, handoff] })).toThrow(ConfigurationError);
  });

  it("rejects duplicate primary and fallback model targets", () => {
    expect(() =>
      createAgent({
        fallbacks: [{ provider: "openai", model: "gpt-5-mini" }],
      }),
    ).toThrow(ConfigurationError);
  });

  it("rejects duplicate fallback model targets", () => {
    expect(() =>
      createAgent({
        fallbacks: [
          { provider: "anthropic", model: "claude-sonnet" },
          { provider: "anthropic", model: "claude-sonnet" },
        ],
      }),
    ).toThrow(ConfigurationError);
  });

  it.each([
    { name: "1invalid" },
    { instructions: "   " },
    { model: { provider: "", model: "gpt-5-mini" } },
    { model: { provider: "openai", model: " " } },
  ])("rejects invalid agent configuration %#", (overrides) => {
    expect(() => createAgent(overrides as Partial<AgentConfig>)).toThrow(ConfigurationError);
  });

  it("infers structured output from its Zod schema", () => {
    const agent = new Agent({
      name: "classifier",
      instructions: "Classify the request.",
      model: { provider: "openai", model: "gpt-5-mini" },
      outputSchema: z.object({ category: z.string(), confidence: z.number() }),
    });

    expectTypeOf(agent).toEqualTypeOf<Agent<{ category: string; confidence: number }>>();
  });

  it("rejects invalid output schemas from JavaScript callers", () => {
    expect(() => createAgent({ outputSchema: {} as z.ZodType<string> })).toThrow(
      ConfigurationError,
    );
  });

  it.each([
    null,
    { instructions: null },
    { model: null },
    { tools: "lookup" },
    { fallbacks: "anthropic" },
    { handoffs: "specialist" },
    { tools: [{ name: "fake" }] },
    { tools: [null] },
    { handoffs: [null] },
    {
      handoffs: [
        {
          name: "specialist",
          description: "Delegate specialist questions.",
          resolve: null,
        },
      ],
    },
  ])("normalizes malformed JavaScript configuration %#", (value) => {
    const config =
      value === null
        ? null
        : {
            name: "support",
            instructions: "Be helpful.",
            model: { provider: "openai", model: "gpt-5-mini" },
            ...value,
          };

    expect(() => new Agent(config as unknown as AgentConfig)).toThrow(ConfigurationError);
  });
});
