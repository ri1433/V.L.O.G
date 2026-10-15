export type ApiErrorCode =
  | "UNAUTHENTICATED"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_ERROR"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "PAYLOAD_TOO_LARGE"
  | "INVALID_CREDENTIALS"
  | "RATE_LIMITED"
  | "PASSWORD_REJECTED";

const safeErrors = {
  PASSWORD_REJECTED: { status: 400, message: "Choose a different password that meets the requirements." },
  FORBIDDEN: { status: 403, message: "This request is not allowed." },
  INVALID_INPUT: { status: 400, message: "Check your details and try again." },
  UNSUPPORTED_MEDIA_TYPE: { status: 415, message: "This request format is not supported." },
  PAYLOAD_TOO_LARGE: { status: 413, message: "This request is too large." },
  INVALID_CREDENTIALS: { status: 401, message: "Check your email and password. Confirm your email before signing in." },
  RATE_LIMITED: { status: 429, message: "Too many attempts. Please wait a minute before trying again." },
  UNAUTHENTICATED: {
    status: 401,
    message: "Sign in to continue.",
  },
  SERVICE_UNAVAILABLE: {
    status: 503,
    message: "Authentication is not available. Please try again later.",
  },
  INTERNAL_ERROR: {
    status: 500,
    message: "The request could not be completed.",
  },
} as const;

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;

  constructor(code: ApiErrorCode) {
    super(safeErrors[code].message);
    this.name = "ApiError";
    this.code = code;
    this.status = safeErrors[code].status;
  }
}

export function asApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError("INTERNAL_ERROR");
}
