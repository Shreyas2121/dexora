import { z } from "zod";

import { ConfigurationError } from "./errors/categories.js";

export interface RunLimits {
  readonly maxHandoffs: number;
  readonly maxOutputRepairAttempts: number;
  readonly maxProviderRetries: number;
  readonly maxRepeatedToolCalls: number;
  readonly maxSessionMessages: number;
  readonly maxToolCalls: number;
  readonly maxTurns: number;
  readonly modelCallTimeoutMs: number;
  readonly runTimeoutMs: number;
}

const positiveSafeInteger = z.number().int().positive().safe();
const nonNegativeSafeInteger = z.number().int().nonnegative().safe();

const runLimitsSchema = z
  .object({
    maxHandoffs: positiveSafeInteger,
    maxOutputRepairAttempts: nonNegativeSafeInteger,
    maxProviderRetries: nonNegativeSafeInteger,
    maxRepeatedToolCalls: positiveSafeInteger,
    maxSessionMessages: positiveSafeInteger,
    maxToolCalls: positiveSafeInteger,
    maxTurns: positiveSafeInteger,
    modelCallTimeoutMs: positiveSafeInteger,
    runTimeoutMs: positiveSafeInteger,
  })
  .strict();

export const DEFAULT_RUN_LIMITS: Readonly<RunLimits> = Object.freeze({
  maxTurns: 12,
  maxToolCalls: 30,
  maxHandoffs: 4,
  maxRepeatedToolCalls: 3,
  runTimeoutMs: 120_000,
  modelCallTimeoutMs: 30_000,
  maxProviderRetries: 2,
  maxOutputRepairAttempts: 2,
  maxSessionMessages: 50,
});

export function resolveRunLimits(overrides: Partial<RunLimits> = {}): Readonly<RunLimits> {
  const result = runLimitsSchema.safeParse({
    ...DEFAULT_RUN_LIMITS,
    ...overrides,
  });

  if (!result.success) {
    throw new ConfigurationError("Invalid run limits.", {
      details: {
        issues: result.error.issues.map((issue) => ({
          code: issue.code,
          message: issue.message,
          path: issue.path.map(String).join("."),
        })),
      },
    });
  }

  return Object.freeze(result.data);
}
