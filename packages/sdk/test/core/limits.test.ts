import { describe, expect, it } from "vitest";

import {
  ConfigurationError,
  DEFAULT_RUN_LIMITS,
  resolveRunLimits,
  type RunLimits,
} from "../../src/core/index.js";

describe("run limits", () => {
  it("returns the documented frozen defaults", () => {
    const limits = resolveRunLimits();

    expect(limits).toEqual({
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
    expect(limits).not.toBe(DEFAULT_RUN_LIMITS);
    expect(Object.isFrozen(limits)).toBe(true);
    expect(Object.isFrozen(DEFAULT_RUN_LIMITS)).toBe(true);
  });

  it("merges partial overrides", () => {
    expect(resolveRunLimits({ maxTurns: 5, runTimeoutMs: 10_000 })).toMatchObject({
      maxTurns: 5,
      maxToolCalls: 30,
      runTimeoutMs: 10_000,
    });
  });

  it("allows zero retries and repair attempts", () => {
    expect(resolveRunLimits({ maxProviderRetries: 0, maxOutputRepairAttempts: 0 })).toMatchObject({
      maxProviderRetries: 0,
      maxOutputRepairAttempts: 0,
    });
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    "rejects invalid positive limits: %s",
    (maxTurns) => {
      expect(() => resolveRunLimits({ maxTurns })).toThrow(ConfigurationError);
    },
  );

  it("rejects negative retry counts", () => {
    expect(() => resolveRunLimits({ maxProviderRetries: -1 })).toThrow(ConfigurationError);
  });

  it("rejects unknown properties from JavaScript callers", () => {
    const overrides = {
      maxTurns: 5,
      misspelledLimit: 10,
    } as Partial<RunLimits>;

    expect(() => resolveRunLimits(overrides)).toThrow(ConfigurationError);
  });

  it("returns useful normalized validation issues", () => {
    try {
      resolveRunLimits({ maxTurns: 0 });
      expect.unreachable("Expected invalid limits to throw.");
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigurationError);
      expect((error as ConfigurationError).details).toMatchObject({
        issues: [
          {
            path: "maxTurns",
          },
        ],
      });
    }
  });
});
