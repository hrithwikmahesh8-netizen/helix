// Forwards browser-side errors to the Helix observability API in API mode.
// In demo mode this is a no-op so the prototype keeps working offline.
import { api } from "./api-client";
import { isApiMode } from "./data-mode";

let installed = false;

export function installErrorReporting() {
  if (installed || typeof window === "undefined" || !isApiMode()) return;
  installed = true;

  const send = (message: string, stack?: string) => {
    try {
      void api.observability.reportClientError({
        message: message.slice(0, 2000),
        ...(stack ? { stack: stack.slice(0, 20000) } : {}),
        url: window.location.href.slice(0, 500),
        userAgent: navigator.userAgent.slice(0, 500),
      });
    } catch {
      /* ignore reporting failures */
    }
  };

  window.addEventListener("error", (event) => {
    send(event.message || "Unknown error", event.error?.stack);
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    const message = reason instanceof Error ? reason.message : String(reason);
    const stack = reason instanceof Error ? reason.stack : undefined;
    send(message, stack);
  });
}

export function reportClientError(error: unknown) {
  if (!isApiMode()) return;
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack : undefined;
  try {
    void api.observability.reportClientError({
      message: message.slice(0, 2000),
      ...(stack ? { stack: stack.slice(0, 20000) } : {}),
      ...(typeof window !== "undefined" ? { url: window.location.href.slice(0, 500) } : {}),
      ...(typeof navigator !== "undefined" ? { userAgent: navigator.userAgent.slice(0, 500) } : {}),
    });
  } catch {
    /* ignore */
  }
}
