export {
  DEXORA_ERROR_CODES,
  DexoraError,
  type DexoraErrorCode,
  type DexoraErrorOptions,
  type SerializedDexoraError,
} from "./base.js";
export {
  ApprovalDeniedError,
  CancellationError,
  ConfigurationError,
  type ErrorContext,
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
} from "./categories.js";
