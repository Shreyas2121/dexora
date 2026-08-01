import type { JsonObject } from "../types/json.js";

export const DEXORA_ERROR_CODES = {
  approvalDenied: "approval_denied",
  cancellation: "cancellation",
  configuration: "configuration",
  guardrailBlocked: "guardrail_blocked",
  handoff: "handoff",
  providerAuthentication: "provider_authentication",
  providerTransient: "provider_transient",
  runLimit: "run_limit",
  sessionStorage: "session_storage",
  structuredOutput: "structured_output",
  timeout: "timeout",
  toolExecution: "tool_execution",
  validation: "validation",
} as const;

export type DexoraErrorCode = (typeof DEXORA_ERROR_CODES)[keyof typeof DEXORA_ERROR_CODES];

export interface DexoraErrorOptions {
  readonly cause?: unknown;
  readonly code: DexoraErrorCode;
  readonly details?: JsonObject;
  readonly retryable?: boolean;
}

export interface SerializedDexoraError {
  readonly code: DexoraErrorCode;
  readonly details?: JsonObject;
  readonly message: string;
  readonly name: string;
  readonly retryable: boolean;
}

export class DexoraError extends Error {
  readonly code: DexoraErrorCode;
  readonly details: JsonObject | undefined;
  readonly retryable: boolean;

  constructor(message: string, options: DexoraErrorOptions) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });

    this.name = new.target.name;
    this.code = options.code;
    this.details =
      options.details === undefined ? undefined : Object.freeze({ ...options.details });
    this.retryable = options.retryable ?? false;
  }

  toJSON(): SerializedDexoraError {
    const serialized: SerializedDexoraError = {
      code: this.code,
      message: this.message,
      name: this.name,
      retryable: this.retryable,
    };

    if (this.details === undefined) {
      return serialized;
    }

    return {
      ...serialized,
      details: this.details,
    };
  }
}
