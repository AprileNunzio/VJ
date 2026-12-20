import { installGlobalErrorHandler } from "./core/errors/global-error-handler.ts";
import { consumeUrlToken } from "./core/ipc/session.ts";
import "./features/shell/vj-shell.ts";

consumeUrlToken();
installGlobalErrorHandler();
