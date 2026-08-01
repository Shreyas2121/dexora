import { z } from "zod";

import { ConfigurationError } from "./errors/categories.js";
import { resolveRunLimits, type RunLimits } from "./limits.js";
import type { AnyTool } from "./tool.js";
import type { JsonObject, MaybePromise } from "./types/json.js";
import { assertNonBlankString, assertPortableName, assertUniqueNames } from "./validation.js";

export interface ModelTarget {
  readonly model: string;
  readonly provider: string;
}

export interface InstructionContext {
  readonly metadata: JsonObject;
  readonly runId: string;
  readonly sessionId: string;
}

export interface HandoffDefinition {
  readonly description: string;
  readonly name: string;
  readonly resolve: () => Agent<unknown>;
}

export interface AgentConfig<TOutput = string> {
  readonly fallbacks?: readonly ModelTarget[];
  readonly handoffs?: readonly HandoffDefinition[];
  readonly instructions: string | ((context: InstructionContext) => MaybePromise<string>);
  readonly limits?: Partial<RunLimits>;
  readonly model: ModelTarget;
  readonly name: string;
  readonly outputSchema?: z.ZodType<TOutput>;
  readonly tools?: readonly AnyTool[];
}

function copyModelTarget(target: ModelTarget, field: string): Readonly<ModelTarget> {
  if (typeof target !== "object" || target === null) {
    throw new ConfigurationError(`${field} must be a model target.`, {
      details: { field },
    });
  }

  assertNonBlankString(target.provider, `${field} provider`);
  assertNonBlankString(target.model, `${field} model`);

  return Object.freeze({
    model: target.model,
    provider: target.provider,
  });
}

function modelTargetKey(target: ModelTarget): string {
  return `${target.provider}\u0000${target.model}`;
}

function copyHandoff(handoff: HandoffDefinition): Readonly<HandoffDefinition> {
  if (typeof handoff !== "object" || handoff === null) {
    throw new ConfigurationError("Agent handoffs must contain valid handoff definitions.", {
      details: { field: "handoffs" },
    });
  }

  assertPortableName(handoff.name, "Handoff name");
  assertNonBlankString(handoff.description, "Handoff description");

  if (typeof handoff.resolve !== "function") {
    throw new ConfigurationError("Handoff resolve must be a function.", {
      details: {
        field: "resolve",
        handoffName: handoff.name,
      },
    });
  }

  return Object.freeze({
    description: handoff.description,
    name: handoff.name,
    resolve: handoff.resolve,
  });
}

export class Agent<TOutput = string> {
  readonly fallbacks: readonly Readonly<ModelTarget>[];
  readonly handoffs: readonly Readonly<HandoffDefinition>[];
  readonly instructions: string | ((context: InstructionContext) => MaybePromise<string>);
  readonly limits: Readonly<RunLimits>;
  readonly model: Readonly<ModelTarget>;
  readonly name: string;
  readonly outputSchema: z.ZodType<TOutput> | undefined;
  readonly tools: readonly AnyTool[];

  constructor(config: AgentConfig<TOutput>) {
    if (typeof config !== "object" || config === null) {
      throw new ConfigurationError("Agent configuration must be an object.", {
        details: { field: "agent" },
      });
    }

    assertPortableName(config.name, "Agent name");

    if (typeof config.instructions === "string") {
      assertNonBlankString(config.instructions, "Agent instructions");
    } else if (typeof config.instructions !== "function") {
      throw new ConfigurationError("Agent instructions must be a non-empty string or function.", {
        details: { field: "instructions" },
      });
    }

    if (config.fallbacks !== undefined && !Array.isArray(config.fallbacks)) {
      throw new ConfigurationError("Agent fallbacks must be an array.", {
        details: { field: "fallbacks" },
      });
    }

    if (config.tools !== undefined && !Array.isArray(config.tools)) {
      throw new ConfigurationError("Agent tools must be an array.", {
        details: { field: "tools" },
      });
    }

    if (config.handoffs !== undefined && !Array.isArray(config.handoffs)) {
      throw new ConfigurationError("Agent handoffs must be an array.", {
        details: { field: "handoffs" },
      });
    }

    const model = copyModelTarget(config.model, "Agent model");
    const fallbacks = (config.fallbacks ?? []).map((target, index) =>
      copyModelTarget(target, `Agent fallback ${index}`),
    );
    const modelKeys = new Set([modelTargetKey(model)]);

    for (const fallback of fallbacks) {
      const key = modelTargetKey(fallback);

      if (modelKeys.has(key)) {
        throw new ConfigurationError(
          `Agent model targets contain duplicate "${fallback.provider}/${fallback.model}".`,
          {
            details: {
              field: "fallbacks",
              model: fallback.model,
              provider: fallback.provider,
            },
          },
        );
      }

      modelKeys.add(key);
    }

    const tools = [...(config.tools ?? [])];
    for (const tool of tools) {
      if (typeof tool !== "object" || tool === null) {
        throw new ConfigurationError("Agent tools must contain valid tool definitions.", {
          details: { field: "tools" },
        });
      }
      assertPortableName(tool.name, "Tool name");

      if (
        typeof tool.parse !== "function" ||
        typeof tool.execute !== "function" ||
        !(tool.input instanceof z.ZodType)
      ) {
        throw new ConfigurationError("Agent tools must be created with defineTool().", {
          details: {
            field: "tools",
            toolName: tool.name,
          },
        });
      }
    }
    assertUniqueNames(tools, "Agent tools");

    const handoffs = (config.handoffs ?? []).map(copyHandoff);
    assertUniqueNames(handoffs, "Agent handoffs");

    if (config.outputSchema !== undefined && !(config.outputSchema instanceof z.ZodType)) {
      throw new ConfigurationError("Agent outputSchema must be a Zod schema.", {
        details: { field: "outputSchema" },
      });
    }

    this.name = config.name;
    this.instructions = config.instructions;
    this.model = model;
    this.fallbacks = Object.freeze(fallbacks);
    this.tools = Object.freeze(tools);
    this.handoffs = Object.freeze(handoffs);
    this.outputSchema = config.outputSchema;
    this.limits = resolveRunLimits(config.limits);

    Object.freeze(this);
  }
}
