import { errorChannel } from "./error-channel.ts";

export const installGlobalErrorHandler = (target: Window = window): void => {
  target.addEventListener("error", (event) => {
    errorChannel.report(event.error ?? event.message);
  });
  target.addEventListener("unhandledrejection", (event) => {
    event.preventDefault();
    errorChannel.report(event.reason);
  });
};
