import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { getDb } from "./db";
import { nowIso } from "./db/types";
import { ApiError, isApiError } from "./errors";

export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
  origin: string | null;
}

export function clientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || null;
  return request.headers.get("x-real-ip")?.trim() || null;
}

export function requestMeta(request: Request): RequestMeta {
  return {
    ip: clientIp(request),
    userAgent: request.headers.get("user-agent"),
    origin: request.headers.get("origin"),
  };
}

function allowedOrigins(request: Request): Set<string> {
  const allowed = new Set<string>();
  try {
    allowed.add(new URL(request.url).origin);
  } catch {
    /* ignore */
  }
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (host) {
    const proto = request.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
    allowed.add(`${proto}://${host}`);
  }
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) {
    try {
      allowed.add(new URL(configured).origin);
    } catch {
      /* ignore */
    }
  }
  return allowed;
}

/**
 * Lightweight CSRF defence for state-changing API calls: a browser request
 * carrying an Origin header must come from this app's own origin. Requests
 * without an Origin header (curl, server-to-server) are allowed through the
 * normal session/authorisation checks.
 */
export function assertSameOrigin(request: Request): void {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  const origin = request.headers.get("origin");
  if (origin) {
    if (!allowedOrigins(request).has(origin)) {
      throw new ApiError(403, "BAD_ORIGIN", "Cross-origin request blocked.");
    }
    return;
  }
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") {
    throw new ApiError(403, "BAD_ORIGIN", "Cross-site request blocked.");
  }
}

export function json<T>(data: T, init?: { status?: number; headers?: HeadersInit }): NextResponse {
  const response = NextResponse.json(data, { status: init?.status ?? 200, headers: init?.headers });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export function errorResponse(error: unknown): NextResponse {
  if (isApiError(error)) {
    return json(
      { error: { code: error.code, message: error.message, fieldErrors: error.fieldErrors } },
      { status: error.status },
    );
  }
  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "_";
      (fieldErrors[key] ??= []).push(issue.message);
    }
    return json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: error.issues[0]?.message ?? "Please check the highlighted fields.",
          fieldErrors,
        },
      },
      { status: 422 },
    );
  }
  const message = error instanceof Error ? error.message : String(error);
  if (/unique constraint|duplicate key/i.test(message)) {
    return json(
      { error: { code: "CONFLICT", message: "That already exists. If it should not, refresh and try again." } },
      { status: 409 },
    );
  }
  console.error("[ascend:api] unhandled error:", error);
  return json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong on our side. Please try again." } },
    { status: 500 },
  );
}

/** Wrap a route handler with uniform JSON error handling. */
export async function handleApi(fn: () => Promise<NextResponse | Response>): Promise<NextResponse> {
  try {
    const response = await fn();
    if (response instanceof NextResponse) {
      if (!response.headers.has("Cache-Control")) response.headers.set("Cache-Control", "no-store");
      return response;
    }
    return response as NextResponse;
  } catch (error) {
    return errorResponse(error);
  }
}

/** Parse + validate a JSON body. Rejects malformed JSON and oversized bodies. */
export async function parseJsonBody<T>(request: Request, schema: ZodType<T>): Promise<T> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Send a JSON body with Content-Type: application/json.");
  }
  const text = await request.text();
  if (text.length > 100_000) throw new ApiError(413, "BODY_TOO_LARGE", "Request body is too large.");
  let raw: unknown;
  try {
    raw = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Request body is not valid JSON.");
  }
  return schema.parse(raw);
}

export interface RateLimitResult {
  count: number;
  remaining: number;
  resetAt: string;
}

/**
 * Fixed-window rate limiter backed by the database so limits hold across
 * serverless instances. Throws 429 when the limit is exceeded.
 */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const db = await getDb();
  const now = new Date();
  const threshold = new Date(now.getTime() - windowMs).toISOString();
  const row = await db.get<{ count: number; window_start: string }>(
    `INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN rate_limits.window_start < ? THEN 1 ELSE rate_limits.count + 1 END,
       window_start = CASE WHEN rate_limits.window_start < ? THEN excluded.window_start ELSE rate_limits.window_start END
     RETURNING count, window_start`,
    [key, now.toISOString(), threshold, threshold],
  );
  const count = Number(row?.count ?? 1);
  const windowStart = String(row?.window_start ?? now.toISOString());
  const resetAt = new Date(new Date(windowStart).getTime() + windowMs).toISOString();

  // Opportunistic cleanup of stale buckets (cheap, indexed by primary key prefix-free scan but small table).
  if (Math.random() < 0.02) {
    const stale = new Date(now.getTime() - 24 * 3600_000).toISOString();
    await db.run("DELETE FROM rate_limits WHERE window_start < ?", [stale]).catch(() => undefined);
  }

  if (count > limit) {
    const retryAfter = Math.max(1, Math.ceil((new Date(resetAt).getTime() - now.getTime()) / 1000));
    const error = new ApiError(429, "RATE_LIMITED", "Too many requests. Please slow down and try again shortly.");
    (error as ApiError & { retryAfter?: number }).retryAfter = retryAfter;
    throw error;
  }
  return { count, remaining: Math.max(0, limit - count), resetAt };
}

export function rateLimitResponse(error: ApiError): NextResponse {
  const retryAfter = (error as ApiError & { retryAfter?: number }).retryAfter ?? 60;
  return json(
    { error: { code: error.code, message: error.message } },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}

export function noContent(): NextResponse {
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

export function parsePagination(searchParams: URLSearchParams, defaultSize = 20, maxSize = 100) {
  const page = Math.max(1, Math.floor(Number(searchParams.get("page") ?? "1")) || 1);
  const pageSize = Math.min(maxSize, Math.max(1, Math.floor(Number(searchParams.get("pageSize") ?? defaultSize)) || defaultSize));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export { nowIso };
