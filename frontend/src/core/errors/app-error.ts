export interface AppErrorPayload {
  readonly code: string;
  readonly message: string;
}

const FRIENDLY_MESSAGES: Readonly<Record<string, string>> = {
  dmx_port_busy: "L'interfaccia DMX è già usata da un altro programma. Chiudi l'altro programma o l'altra finestra di VJ.",
  dmx_port_missing: "L'interfaccia DMX non è collegata. Controlla il cavo USB.",
};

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
    if (isPayload(cause)) return new AppError(cause.code, FRIENDLY_MESSAGES[cause.code] ?? cause.message, { cause });
    if (cause instanceof Error) return new AppError("unexpected", cause.message, { cause });
    return new AppError("unexpected", String(cause), { cause });
  }
}
