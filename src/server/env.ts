export type DataBackend = "sqlite" | "postgres";

export function dataBackend(): DataBackend {
  return process.env.DATABASE_URL ? "postgres" : "sqlite";
}

export function supabaseUrl(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
}

export function supabaseAnonKey(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
}

export function supabaseServiceKey(): string {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
}

export function isSupabaseAuthConfigured(): boolean {
  return Boolean(supabaseUrl() && supabaseAnonKey());
}

export function isSupabaseStorageConfigured(): boolean {
  return Boolean(supabaseUrl() && supabaseServiceKey());
}

export function authMode(): "supabase" | "local" {
  return isSupabaseAuthConfigured() ? "supabase" : "local";
}

export function storageMode(): "supabase" | "local" {
  return isSupabaseStorageConfigured() ? "supabase" : "local";
}

/** True when the app is running with the zero-config local backend (demo data present). */
export function isLocalDemoMode(): boolean {
  return dataBackend() === "sqlite" && authMode() === "local";
}

export function isGoogleOAuthConfigured(): boolean {
  // Google OAuth is provided through Supabase Auth once the Supabase env + provider are configured.
  return isSupabaseAuthConfigured();
}

export function appUrl(requestOrigin?: string | null): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL ?? "").trim().replace(/\/$/, "");
  if (configured && !configured.includes("localhost")) return configured;
  if (requestOrigin) return requestOrigin.replace(/\/$/, "");
  return configured || "http://localhost:3000";
}
