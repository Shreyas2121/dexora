import type { JsonValue } from "./types/json.js";
import { ConfigurationError } from "./errors/categories.js";

export const PORTABLE_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/u;

export interface ValidationIssue {
  readonly code: string;
  readonly message: string;
  readonly path: string;
}

export function normalizeValidationIssues(
  issues: readonly {
    readonly code: string;
    readonly message: string;
    readonly path: readonly PropertyKey[];
  }[],
): readonly JsonValue[] {
  return issues.map((issue) => ({
    code: issue.code,
    message: issue.message,
    path: issue.path.map(String).join("."),
  }));
}

export function assertPortableName(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || !PORTABLE_NAME_PATTERN.test(value)) {
    throw new ConfigurationError(
      `${field} must start with a letter and contain at most 64 letters, numbers, underscores, or hyphens.`,
      {
        details: {
          field,
        },
      },
    );
  }
}

export function assertNonBlankString(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ConfigurationError(`${field} must be a non-empty string.`, {
      details: {
        field,
      },
    });
  }
}

export function assertPositiveSafeInteger(value: unknown, field: string): asserts value is number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new ConfigurationError(`${field} must be a positive safe integer.`, {
      details: {
        field,
      },
    });
  }
}

export function assertNonNegativeSafeInteger(
  value: unknown,
  field: string,
): asserts value is number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new ConfigurationError(`${field} must be a non-negative safe integer.`, {
      details: {
        field,
      },
    });
  }
}

export function assertUniqueNames(
  values: readonly { readonly name: string }[],
  field: string,
): void {
  const names = new Set<string>();

  for (const value of values) {
    if (names.has(value.name)) {
      throw new ConfigurationError(`${field} contains duplicate name "${value.name}".`, {
        details: {
          field,
          name: value.name,
        },
      });
    }

    names.add(value.name);
  }
}
