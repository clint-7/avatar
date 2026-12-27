"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, errorMessage } from "@/lib/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/input";

export function RegisterForm({ next }: { next: string | null }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!acceptTerms) {
      setFieldErrors({ acceptTerms: ["You must accept the terms to continue"] });
      return;
    }
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const result = await apiRequest<{ needsEmailConfirmation: boolean; next: string }>("/api/auth/register", {
        body: { email, password, displayName, acceptTerms },
      });
      if (result.needsEmailConfirmation) {
        router.push("/login?checkEmail=1");
        return;
      }
      toast.success("Account created. Let's set up your profile.");
      router.push(next && next.startsWith("/") ? next : "/onboarding");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setFieldErrors((err as { fieldErrors?: Record<string, string[]> }).fieldErrors ?? {});
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {error ? <Alert tone="danger">{error}</Alert> : null}

      <div>
        <Label htmlFor="displayName">Your name</Label>
        <Input
          id="displayName"
          name="displayName"
          autoComplete="name"
          required
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Alex Rivera"
          aria-invalid={Boolean(fieldErrors.displayName?.length)}
        />
        <FieldError>{fieldErrors.displayName?.[0]}</FieldError>
      </div>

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
        <Label htmlFor="password">Password</Label>
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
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
        <FieldHint>Use at least 8 characters with a letter and a number.</FieldHint>
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-relaxed text-muted">
        <input
          type="checkbox"
          checked={acceptTerms}
          onChange={(e) => setAcceptTerms(e.target.checked)}
          className="mt-0.5 size-4 cursor-pointer accent-[#8b5cf6]"
        />
        <span>
          I agree to document real achievements honestly, and understand that XP is only awarded after human review.
        </span>
      </label>
      <FieldError>{fieldErrors.acceptTerms?.[0]}</FieldError>

      <Button type="submit" size="lg" disabled={busy} className="mt-1 w-full">
        {busy ? <Loader2 className="animate-spin" /> : <UserPlus />}
        {busy ? "Creating your account…" : "Create free account"}
      </Button>
      <p className="text-center text-xs leading-relaxed text-faint">
        Every account starts at Level 1 with 0 XP. Your progress comes only from verified achievements.
      </p>
    </form>
  );
}
