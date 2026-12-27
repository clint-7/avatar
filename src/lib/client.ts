"use client";

export class ApiClientError extends Error {
  code: string;
  fieldErrors: Record<string, string[]>;
  status: number;

  constructor(message: string, code: string, fieldErrors: Record<string, string[]>, status: number) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.status = status;
  }

  firstFieldError(field: string): string | undefined {
    return this.fieldErrors[field]?.[0];
  }
}

interface ApiRequestOptions {
  method?: string;
  body?: unknown;
  formData?: FormData;
  signal?: AbortSignal;
}

/** Small typed fetch wrapper for the AVATAR JSON API. Throws ApiClientError with server messages. */
export async function apiRequest<T = unknown>(url: string, options: ApiRequestOptions = {}): Promise<T> {
  const init: RequestInit = {
    method: options.method ?? (options.body !== undefined || options.formData ? "POST" : "GET"),
    credentials: "same-origin",
    signal: options.signal,
  };
  if (options.formData) {
    init.body = options.formData;
  } else if (options.body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(options.body);
  }

  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiClientError("Network error. Check your connection and try again.", "NETWORK", {}, 0);
  }

  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string; fieldErrors?: Record<string, string[]> } } | null)?.error;
    throw new ApiClientError(
      err?.message ?? "Something went wrong. Please try again.",
      err?.code ?? "ERROR",
      err?.fieldErrors ?? {},
      res.status,
    );
  }
  return data as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

// ---------------------------------------------------------------------------
// Celebration events (level-up overlay lives in the app shell)
// ---------------------------------------------------------------------------

export interface LevelUpDetail {
  level: number;
  title?: string;
}

export const LEVEL_UP_EVENT = "ascend:levelup";

export function celebrateLevelUp(detail: LevelUpDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<LevelUpDetail>(LEVEL_UP_EVENT, { detail }));
}
