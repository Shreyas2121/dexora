import { describe, expect, it } from "vitest";

import {
  ApprovalDeniedError,
  CancellationError,
  ConfigurationError,
  DEXORA_ERROR_CODES,
  DexoraError,
  GuardrailBlockedError,
  HandoffError,
  ProviderAuthenticationError,
  ProviderTransientError,
  RunLimitError,
  SessionStorageError,
  StructuredOutputError,
  TimeoutError,
  ToolExecutionError,
  ValidationError,
  type ErrorContext,
} from "../../src/core/index.js";

type ErrorConstructor = new (message: string, context?: ErrorContext) => DexoraError;

const nonRetryableCases: readonly [ErrorConstructor, string, string][] = [
  [ConfigurationError, "ConfigurationError", DEXORA_ERROR_CODES.configuration],
  [ValidationError, "ValidationError", DEXORA_ERROR_CODES.validation],
  [
    ProviderAuthenticationError,
    "ProviderAuthenticationError",
    DEXORA_ERROR_CODES.providerAuthentication,
  ],
  [TimeoutError, "TimeoutError", DEXORA_ERROR_CODES.timeout],
  [CancellationError, "CancellationError", DEXORA_ERROR_CODES.cancellation],
  [ToolExecutionError, "ToolExecutionError", DEXORA_ERROR_CODES.toolExecution],
  [ApprovalDeniedError, "ApprovalDeniedError", DEXORA_ERROR_CODES.approvalDenied],
  [GuardrailBlockedError, "GuardrailBlockedError", DEXORA_ERROR_CODES.guardrailBlocked],
  [HandoffError, "HandoffError", DEXORA_ERROR_CODES.handoff],
  [StructuredOutputError, "StructuredOutputError", DEXORA_ERROR_CODES.structuredOutput],
  [SessionStorageError, "SessionStorageError", DEXORA_ERROR_CODES.sessionStorage],
  [RunLimitError, "RunLimitError", DEXORA_ERROR_CODES.runLimit],
];

describe("Dexora errors", () => {
  it.each(nonRetryableCases)(
    "%s uses its stable non-retryable category",
    (ErrorType, expectedName, expectedCode) => {
      const error = new ErrorType("failure");

      expect(error).toBeInstanceOf(DexoraError);
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe(expectedName);
      expect(error.code).toBe(expectedCode);
      expect(error.retryable).toBe(false);
    },
  );

  it("marks only transient provider failures retryable by default", () => {
    const error = new ProviderTransientError("provider unavailable");

    expect(error.code).toBe(DEXORA_ERROR_CODES.providerTransient);
    expect(error.retryable).toBe(true);
  });

  it("omits details when none were supplied", () => {
    expect(new ConfigurationError("invalid configuration").toJSON()).toEqual({
      code: DEXORA_ERROR_CODES.configuration,
      message: "invalid configuration",
      name: "ConfigurationError",
      retryable: false,
    });
  });

  it("serializes safe fields without exposing stack or cause", () => {
    const cause = new Error("internal secret");
    const error = new ToolExecutionError("tool failed", {
      cause,
      details: {
        toolName: "lookup_order",
      },
    });

    expect(error.cause).toBe(cause);
    expect(Object.isFrozen(error.details)).toBe(true);
    expect(error.toJSON()).toEqual({
      code: DEXORA_ERROR_CODES.toolExecution,
      details: {
        toolName: "lookup_order",
      },
      message: "tool failed",
      name: "ToolExecutionError",
      retryable: false,
    });
    expect(error.toJSON()).not.toHaveProperty("cause");
    expect(error.toJSON()).not.toHaveProperty("stack");
  });
});
