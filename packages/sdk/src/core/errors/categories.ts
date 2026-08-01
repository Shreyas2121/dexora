import type { JsonObject } from "../types/json.js";
import { DEXORA_ERROR_CODES, DexoraError } from "./base.js";

export interface ErrorContext {
  readonly cause?: unknown;
  readonly details?: JsonObject;
}

export class ConfigurationError extends DexoraError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, { ...context, code: DEXORA_ERROR_CODES.configuration });
  }
}

export class ValidationError extends DexoraError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, { ...context, code: DEXORA_ERROR_CODES.validation });
  }
}

export class ProviderAuthenticationError extends DexoraError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, { ...context, code: DEXORA_ERROR_CODES.providerAuthentication });
  }
}

export class ProviderTransientError extends DexoraError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, {
      ...context,
      code: DEXORA_ERROR_CODES.providerTransient,
      retryable: true,
    });
  }
}

export class TimeoutError extends DexoraError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, { ...context, code: DEXORA_ERROR_CODES.timeout });
  }
}

export class CancellationError extends DexoraError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, { ...context, code: DEXORA_ERROR_CODES.cancellation });
  }
}

export class ToolExecutionError extends DexoraError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, { ...context, code: DEXORA_ERROR_CODES.toolExecution });
  }
}

export class ApprovalDeniedError extends DexoraError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, { ...context, code: DEXORA_ERROR_CODES.approvalDenied });
  }
}

export class GuardrailBlockedError extends DexoraError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, { ...context, code: DEXORA_ERROR_CODES.guardrailBlocked });
  }
}

export class HandoffError extends DexoraError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, { ...context, code: DEXORA_ERROR_CODES.handoff });
  }
}

export class StructuredOutputError extends DexoraError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, { ...context, code: DEXORA_ERROR_CODES.structuredOutput });
  }
}

export class SessionStorageError extends DexoraError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, { ...context, code: DEXORA_ERROR_CODES.sessionStorage });
  }
}

export class RunLimitError extends DexoraError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, { ...context, code: DEXORA_ERROR_CODES.runLimit });
  }
}
