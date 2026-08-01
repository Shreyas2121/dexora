import { z } from "zod";

import { ConfigurationError, ValidationError } from "./errors/categories.js";
import type { JsonObject, JsonValue, MaybePromise } from "./types/json.js";
import {
  assertNonBlankString,
  assertNonNegativeSafeInteger,
  assertPortableName,
  assertPositiveSafeInteger,
  normalizeValidationIssues,
} from "./validation.js";

export type ToolRisk = "read" | "write" | "dangerous";

export interface ToolContext {
  readonly agentName: string;
  readonly metadata: JsonObject;
  readonly runId: string;
  readonly sessionId: string;
  readonly signal: AbortSignal;
}

export interface ToolRetryPolicy {
  readonly attempts: number;
}

export interface ToolDefinition<TInput, TResult> {
  readonly description: string;
  readonly execute: (input: TInput, context: ToolContext) => MaybePromise<TResult>;
  readonly input: z.ZodType<TInput>;
  readonly name: string;
  readonly retry?: ToolRetryPolicy;
  readonly risk?: ToolRisk;
  readonly serialize?: (result: TResult) => JsonValue;
  readonly timeoutMs?: number;
}

export interface AnyTool {
  readonly description: string;
  execute(input: never, context: ToolContext): MaybePromise<unknown>;
  readonly input: z.ZodType<unknown>;
  readonly name: string;
  parse(input: unknown): unknown;
  readonly retry: Readonly<ToolRetryPolicy> | undefined;
  readonly risk: ToolRisk;
  readonly serialize: ((result: never) => JsonValue) | undefined;
  readonly timeoutMs: number | undefined;
}

export interface Tool<TInput, TResult> extends AnyTool {
  execute(input: TInput, context: ToolContext): MaybePromise<TResult>;
  readonly input: z.ZodType<TInput>;
  parse(input: unknown): TInput;
  readonly serialize: ((result: TResult) => JsonValue) | undefined;
}

const TOOL_RISKS: ReadonlySet<ToolRisk> = new Set(["read", "write", "dangerous"]);

function validateToolDefinition<TInput, TResult>(
  definition: ToolDefinition<TInput, TResult>,
): void {
  if (typeof definition !== "object" || definition === null) {
    throw new ConfigurationError("Tool definition must be an object.", {
      details: { field: "tool" },
    });
  }

  assertPortableName(definition.name, "Tool name");
  assertNonBlankString(definition.description, "Tool description");

  if (!(definition.input instanceof z.ZodType)) {
    throw new ConfigurationError("Tool input must be a Zod schema.", {
      details: {
        field: "input",
        toolName: definition.name,
      },
    });
  }

  if (typeof definition.execute !== "function") {
    throw new ConfigurationError("Tool execute must be a function.", {
      details: {
        field: "execute",
        toolName: definition.name,
      },
    });
  }

  if (definition.risk !== undefined && !TOOL_RISKS.has(definition.risk)) {
    throw new ConfigurationError('Tool risk must be "read", "write", or "dangerous".', {
      details: {
        field: "risk",
        toolName: definition.name,
      },
    });
  }

  if (definition.timeoutMs !== undefined) {
    assertPositiveSafeInteger(definition.timeoutMs, "Tool timeoutMs");
  }

  if (definition.retry !== undefined) {
    if (typeof definition.retry !== "object" || definition.retry === null) {
      throw new ConfigurationError("Tool retry must be an object.", {
        details: {
          field: "retry",
          toolName: definition.name,
        },
      });
    }

    assertNonNegativeSafeInteger(definition.retry.attempts, "Tool retry attempts");
  }

  if (definition.serialize !== undefined && typeof definition.serialize !== "function") {
    throw new ConfigurationError("Tool serialize must be a function.", {
      details: {
        field: "serialize",
        toolName: definition.name,
      },
    });
  }
}

export function defineTool<TInput, TResult>(
  definition: ToolDefinition<TInput, TResult>,
): Tool<TInput, TResult> {
  validateToolDefinition(definition);

  const retry =
    definition.retry === undefined
      ? undefined
      : Object.freeze({
          attempts: definition.retry.attempts,
        });
  const execute = definition.execute;
  const input = definition.input;
  const serialize = definition.serialize;

  return Object.freeze({
    description: definition.description,
    execute(inputValue: TInput, context: ToolContext): MaybePromise<TResult> {
      return execute(inputValue, context);
    },
    input,
    name: definition.name,
    parse(inputValue: unknown): TInput {
      const result = input.safeParse(inputValue);

      if (!result.success) {
        throw new ValidationError(`Invalid input for tool "${definition.name}".`, {
          details: {
            issues: normalizeValidationIssues(result.error.issues),
            toolName: definition.name,
          },
        });
      }

      return result.data;
    },
    retry,
    risk: definition.risk ?? "read",
    serialize,
    timeoutMs: definition.timeoutMs,
  });
}
