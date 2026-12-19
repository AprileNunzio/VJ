import { AppError } from "./app-error.ts";

type ErrorListener = (error: AppError) => void;

const listeners = new Set<ErrorListener>();

export const errorChannel = {
  report(cause: unknown): AppError {
    const error = AppError.from(cause);
    console.error(`[${error.code}]`, error.message, error.cause ?? "");
    listeners.forEach((listener) => listener(error));
    return error;
  },
  subscribe(listener: ErrorListener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
