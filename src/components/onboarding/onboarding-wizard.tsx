"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CircleAlert, Loader2, Sparkles, UserCheck } from "lucide-react";
import { toast } from "sonner";
import type { Category, Skill } from "@/lib/types";
import { MAX_BIO_LENGTH, USERNAME_REGEX } from "@/lib/constants";
import { COUNTRIES } from "@/lib/countries";
import { apiRequest, ApiClientError, errorMessage } from "@/lib/client";
import { cn } from "@/lib/utils";
import type { AvatarState } from "@/server/avatars";
import { Avatar } from "@/components/ui/avatar";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/input";
import { CategoryChip } from "@/components/category-icon";
import { AvatarStudio } from "@/components/avatar/avatar-studio";

const STEPS = [
  { title: "Claim your handle", blurb: "This is how people find and tag you." },
  { title: "Tell your story", blurb: "A little context goes a long way." },
  { title: "Create your avatar", blurb: "Your identity mark across profiles, leaderboards and achievements." },
  { title: "Pick your starting ground", blurb: "Choose skills and interests to shape your dashboard." },
];

const AVATAR_STEP = 2;

type Availability = "idle" | "checking" | "available" | "taken" | "invalid";

export function OnboardingWizard({
  initialName,
  email,
  skills,
  categories,
  avatarState,
}: {
  initialName: string;
  email: string;
  skills: Skill[];
  categories: Category[];
  avatarState: AvatarState;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState(initialName);
  const [bio, setBio] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [region, setRegion] = useState("");
  const [avatarUrl, setAvatarUrl] = useState(avatarState.avatarUrl);
  const [skillIds, setSkillIds] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [checked, setChecked] = useState<{ username: string; state: Availability; msg: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Availability is derived during render from the current input; only the
  // debounced network result is stored in state.
  const trimmedUsername = username.trim().toLowerCase();
  const usernameIssue: { state: Availability; msg: string } | null = !trimmedUsername
    ? { state: "idle", msg: "" }
    : !USERNAME_REGEX.test(trimmedUsername)
      ? { state: "invalid", msg: "3–20 characters: lowercase letters, numbers or underscores." }
      : null;
  const checkedForCurrent = checked && checked.username === trimmedUsername ? checked : null;
  const availability: Availability = usernameIssue ? usernameIssue.state : checkedForCurrent ? checkedForCurrent.state : "checking";
  const availabilityMsg = usernameIssue
    ? usernameIssue.msg
    : checkedForCurrent
      ? checkedForCurrent.msg
      : "Checking availability…";

  useEffect(() => {
    const value = username.trim().toLowerCase();
    if (!value || !USERNAME_REGEX.test(value)) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const result = await apiRequest<{ available: boolean; reason: string | null }>(
          `/api/username-available?username=${encodeURIComponent(value)}`,
        );
        if (cancelled) return;
        setChecked({
          username: value,
          state: result.available ? "available" : "taken",
          msg: result.available ? `@${value} is yours for the taking.` : (result.reason ?? "That username is taken."),
        });
      } catch {
        if (!cancelled) setChecked({ username: value, state: "idle", msg: "" });
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username]);

  function toggle(list: string[], value: string, setter: (next: string[]) => void, max: number) {
    if (list.includes(value)) setter(list.filter((v) => v !== value));
    else if (list.length < max) setter([...list, value]);
    else toast.info(`You can pick up to ${max}.`);
  }

  function validateStep(current: number): boolean {
    const next: Record<string, string[]> = {};
    if (current === 0) {
      const u = username.trim().toLowerCase();
      if (!USERNAME_REGEX.test(u)) next.username = ["Username must be 3–20 characters: lowercase letters, numbers or underscores"];
      else if (availability === "taken") next.username = ["That username is already taken"];
      if (displayName.trim().length < 2) next.displayName = ["Display name must be at least 2 characters"];
      if (bio.length > MAX_BIO_LENGTH) next.bio = [`Bio must be at most ${MAX_BIO_LENGTH} characters`];
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function goNext() {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  }

  async function submit() {
    if (!validateStep(0) || busy) {
      if (Object.keys(errors).length) setStep(0);
      return;
    }
    setBusy(true);
    setFormError(null);
    setErrors({});
    try {
      await apiRequest("/api/onboarding", {
        body: {
          username: username.trim().toLowerCase(),
          displayName: displayName.trim(),
          bio: bio.trim(),
          countryCode: countryCode.trim().toUpperCase(),
          region: region.trim(),
          avatarUrl,
          skillIds,
          interests,
        },
      });
      toast.success("Identity ready. Welcome to AVATAR!");
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrors(err.fieldErrors);
        setFormError(err.message);
      } else {
        setFormError(errorMessage(err));
      }
      setBusy(false);
    }
  }

  function handleAvatarChange(token: string) {
    setAvatarUrl(token);
    setErrors((prev) => {
      if (!prev.avatarUrl) return prev;
      const next = { ...prev };
      delete next.avatarUrl;
      return next;
    });
  }

  return (
    <div className={cn("w-full transition-[max-width] duration-300", step === AVATAR_STEP ? "max-w-5xl" : "max-w-2xl")}>
      <div className="card-surface overflow-hidden rounded-3xl">
        <div className="border-b border-border px-6 pt-6 sm:px-8">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#c4b5fd]">
            <Sparkles className="size-3.5" /> Step {step + 1} of {STEPS.length}
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">{STEPS[step].title}</h1>
          <p className="mt-1 text-sm text-muted">{STEPS[step].blurb}</p>
          <div className="mt-5 flex gap-1.5 pb-4">
            {STEPS.map((_, i) => (
              <div key={i} className={cn("h-1.5 flex-1 rounded-full transition-colors", i <= step ? "bg-primary" : "bg-elevated")} />
            ))}
          </div>
        </div>

        <div className="px-6 py-6 sm:px-8">
          {formError ? (
            <Alert tone="danger" className="mb-5">
              {formError}
            </Alert>
          ) : null}

          {step === 0 ? (
            <div className="flex flex-col gap-5">
              <div>
                <Label htmlFor="username">Username</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-faint">@</span>
                  <Input
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))}
                    placeholder="alex_builds"
                    className="pl-8"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-invalid={Boolean(errors.username?.length) || availability === "taken" || availability === "invalid"}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2">
                    {availability === "checking" ? <Loader2 className="size-4 animate-spin text-faint" /> : null}
                    {availability === "available" ? <Check className="size-4 text-success" /> : null}
                    {availability === "taken" || availability === "invalid" ? <CircleAlert className="size-4 text-danger" /> : null}
                  </span>
                </div>
                <FieldError>{errors.username?.[0] ?? (availability === "taken" || availability === "invalid" ? availabilityMsg : undefined)}</FieldError>
                {availability === "available" ? <p className="mt-1.5 text-xs font-medium text-success">{availabilityMsg}</p> : null}
                {availability === "idle" ? <FieldHint>3–20 characters. Lowercase letters, numbers and underscores only.</FieldHint> : null}
              </div>
              <div>
                <Label htmlFor="displayName">Display name</Label>
                <Input
                  id="displayName"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Rivera"
                  maxLength={60}
                  aria-invalid={Boolean(errors.displayName?.length)}
                />
                <FieldError>{errors.displayName?.[0]}</FieldError>
              </div>
              <div>
                <Label htmlFor="bio">Short bio</Label>
                <Textarea
                  id="bio"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="What are you working toward? (optional)"
                  maxLength={MAX_BIO_LENGTH}
                  aria-invalid={Boolean(errors.bio?.length)}
                />
                <div className="flex items-center justify-between">
                  <FieldError>{errors.bio?.[0]}</FieldError>
                  <FieldHint>
                    {bio.length}/{MAX_BIO_LENGTH}
                  </FieldHint>
                </div>
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="flex flex-col gap-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="country">Country</Label>
                  <Select id="country" value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
                    <option value="">Prefer not to say</option>
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  <FieldHint>Used for country leaderboards. You can hide it in settings.</FieldHint>
                </div>
                <div>
                  <Label htmlFor="region">Region or city</Label>
                  <Input
                    id="region"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    placeholder="e.g. California, Lagos, Bavaria"
                    maxLength={80}
                  />
                  <FieldHint>Optional. Powers regional leaderboards.</FieldHint>
                </div>
              </div>
              <Alert tone="info" title="You start at Level 1 with 0 XP">
                Every member begins at Level 1. XP only arrives after a human reviewer approves an achievement — we never award XP for signing up.
              </Alert>
            </div>
          ) : null}

          {step === AVATAR_STEP ? (
            <div className="flex flex-col gap-4">
              {errors.avatarUrl?.length ? (
                <Alert tone="danger">{errors.avatarUrl[0]}</Alert>
              ) : null}
              <AvatarStudio
                initial={avatarState}
                displayName={displayName || username || "New Member"}
                mode="onboarding"
                onAvatarChange={handleAvatarChange}
              />
            </div>
          ) : null}

          {step === 3 ? (
            <div className="flex flex-col gap-6">
              <div>
                <div className="mb-2 flex items-baseline justify-between">
                  <Label className="mb-0">Skills to grow</Label>
                  <span className="text-xs text-faint">{skillIds.length}/10 selected</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {skills.map((s) => {
                    const active = skillIds.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggle(skillIds, s.id, setSkillIds, 10)}
                        className={cn(
                          "cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-all",
                          active
                            ? "border-transparent text-white shadow-[0_6px_18px_-8px_rgba(0,0,0,0.6)]"
                            : "border-border bg-elevated text-muted hover:border-line-strong hover:text-foreground",
                        )}
                        style={active ? { backgroundColor: s.color, color: "#0b0b12" } : undefined}
                        aria-pressed={active}
                      >
                        {s.name}
                      </button>
                    );
                  })}
                </div>
                <FieldHint>Skills level up separately from your overall level as you tag them on approved achievements.</FieldHint>
              </div>
              <div>
                <div className="mb-2 flex items-baseline justify-between">
                  <Label className="mb-0">Interests</Label>
                  <span className="text-xs text-faint">{interests.length}/8 selected</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {categories.map((c) => {
                    const active = interests.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggle(interests, c.id, setInterests, 8)}
                        className={cn(
                          "cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-all",
                          active ? "border-primary/60 bg-primary-soft text-foreground" : "border-border bg-elevated text-muted hover:text-foreground",
                        )}
                        aria-pressed={active}
                      >
                        <CategoryChip name={c.name} icon={c.icon} color={c.color} className="border-0 bg-transparent px-0 py-0" />
                      </button>
                    );
                  })}
                </div>
                <FieldHint>We use interests to suggest missions and people to follow. You can change them anytime.</FieldHint>
              </div>
              <div className="rounded-2xl border border-border bg-elevated/60 p-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-faint">Preview</p>
                <div className="mt-3 flex items-center gap-3">
                  <Avatar name={displayName || "New Member"} avatarUrl={avatarUrl} size="lg" />
                  <div className="min-w-0">
                    <p className="truncate font-display text-base font-semibold">{displayName || "Your name"}</p>
                    <p className="truncate text-sm text-muted">@{username || "username"} · Level 1 · Initiate</p>
                    {bio ? <p className="mt-0.5 line-clamp-2 text-xs text-faint">{bio}</p> : null}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border bg-background-soft/60 px-6 py-4 sm:px-8">
          <Button type="button" variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || busy}>
            <ArrowLeft /> Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button type="button" onClick={goNext}>
              Continue <ArrowRight />
            </Button>
          ) : (
            <Button type="button" onClick={submit} disabled={busy} size="lg">
              {busy ? <Loader2 className="animate-spin" /> : <UserCheck />}
              {busy ? "Building your profile…" : "Enter AVATAR"}
            </Button>
          )}
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-faint">
        Signed in as {email}. You&apos;ll be able to change everything except your username later in settings.
      </p>
    </div>
  );
}
