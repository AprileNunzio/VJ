export interface AppErrorPayload {
  readonly code: string;
  readonly message: string;
}

const isPayload = (value: unknown): value is AppErrorPayload =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Record<string, unknown>)["code"] === "string" &&
  typeof (value as Record<string, unknown>)["message"] === "string";

export class AppError extends Error {
  readonly code: string;

  constructor(code: string, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "AppError";
    this.code = code;
  }

  static from(cause: unknown): AppError {
    if (cause instanceof AppError) return cause;
    if (isPayload(cause)) return new AppError(cause.code, cause.message, { cause });
    if (cause instanceof Error) return new AppError("unexpected", cause.message, { cause });
    return new AppError("unexpected", String(cause), { cause });
  }
}
