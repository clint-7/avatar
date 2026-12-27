"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, errorMessage } from "@/lib/client";
import { safeNextPath } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";

interface Props {
  next: string | null;
  initialError?: string | null;
  resetDone?: boolean;
  checkEmail?: boolean;
}

const INITIAL_ERRORS: Record<string, string> = {
  oauth: "Google sign-in could not be completed. Please try again or use your email and password.",
  suspended: "This account has been suspended. Contact support if you believe this is a mistake.",
};

export function LoginForm({ next, initialError, resetDone, checkEmail }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError ? (INITIAL_ERRORS[initialError] ?? null) : null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const result = await apiRequest<{ next: string }>("/api/auth/login", {
        body: { email, password },
      });
      toast.success("Welcome back.");
      const destination = safeNextPath(next, result.next || "/dashboard");
      router.push(destination);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setFieldErrors((err as { fieldErrors?: Record<string, string[]> }).fieldErrors ?? {});
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {resetDone ? <Alert tone="success">Your password was updated. Sign in with your new password.</Alert> : null}
      {checkEmail ? (
        <Alert tone="info" title="Check your inbox">
          We sent a confirmation link to your email. Confirm it, then sign in here.
        </Alert>
      ) : null}
      {error ? <Alert tone="danger">{error}</Alert> : null}

      <div>
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          aria-invalid={Boolean(fieldErrors.email?.length)}
        />
        <FieldError>{fieldErrors.email?.[0]}</FieldError>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Password</Label>
          <Link href="/forgot-password" className="mb-1.5 text-xs font-semibold text-[#c4b5fd] hover:underline">
            Forgot password?
          </Link>
        </div>
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
            className="pr-11"
            aria-invalid={Boolean(fieldErrors.password?.length)}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-faint hover:text-foreground"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        <FieldError>{fieldErrors.password?.[0]}</FieldError>
      </div>

      <input type="hidden" name="next" value={next ?? ""} />

      <Button type="submit" size="lg" disabled={busy} className="mt-1 w-full">
        {busy ? <Loader2 className="animate-spin" /> : <LogIn />}
        {busy ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
