// Data mode switch. Demo mode is the default so the prototype keeps working offline.
// Set VITE_DATA_MODE=api when the API integration for a screen is ready.
export type DataMode = "demo" | "api";

export function getDataMode(): DataMode {
  return import.meta.env["VITE_DATA_MODE"] === "api" ? "api" : "demo";
}

export function isApiMode(): boolean {
  return getDataMode() === "api";
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env["VITE_API_URL"] as string | undefined;
  return (configured || "http://127.0.0.1:4000/api").replace(/\/+$/, "");
}
