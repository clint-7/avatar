"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import type { ProfileSettings, ProfileVisibility } from "@/lib/types";
import { MAX_BIO_LENGTH } from "@/lib/constants";
import { COUNTRIES } from "@/lib/countries";
import { VISIBILITY_LABELS } from "@/lib/constants";
import { apiRequest, ApiClientError, errorMessage } from "@/lib/client";
import { cn, formatDate } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

type TabKey = "profile" | "privacy" | "notifications" | "security" | "account";

const TABS: { key: TabKey; label: string; icon: React.ReactNode }[] = [
  { key: "profile", label: "Profile", icon: <UserRound className="size-4" /> },
  { key: "privacy", label: "Privacy", icon: <Eye className="size-4" /> },
  { key: "notifications", label: "Notifications", icon: <Bell className="size-4" /> },
  { key: "security", label: "Security", icon: <KeyRound className="size-4" /> },
  { key: "account", label: "Data & account", icon: <ShieldAlert className="size-4" /> },
];

const VISIBILITY_COPY: Record<ProfileVisibility, string> = {
  public: "Anyone can see your profile, XP, skills and approved achievements.",
  followers: "Only people who follow you can see your approved achievements and stats.",
  private: "Only you and staff can see your content. Your profile still shows your name and level.",
};

export interface SettingsUser {
  username: string;
  email: string;
  displayName: string;
  bio: string;
  countryCode: string | null;
  region: string | null;
  avatarUrl: string;
  role: string;
  createdAt: string;
}

export function SettingsForm({
  user,
  settings: initialSettings,
  passwordRequired,
}: {
  user: SettingsUser;
  settings: ProfileSettings;
  passwordRequired: boolean;
}) {
  const [tab, setTab] = useState<TabKey>("profile");

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav className="flex gap-1.5 overflow-x-auto lg:flex-col" aria-label="Settings sections">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors",
              tab === t.key ? "bg-elevated text-foreground" : "text-muted hover:bg-elevated/50 hover:text-foreground",
              t.key === "account" && tab !== t.key && "text-danger/80 hover:text-danger",
              t.key === "account" && tab === t.key && "text-danger",
            )}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </nav>

      <div className="min-w-0">
        {tab === "profile" ? <ProfileSection user={user} /> : null}
        {tab === "privacy" ? <PrivacySection settings={initialSettings} /> : null}
        {tab === "notifications" ? <NotificationsSection settings={initialSettings} /> : null}
        {tab === "security" ? <SecuritySection passwordRequired={passwordRequired} /> : null}
        {tab === "account" ? <AccountSection user={user} passwordRequired={passwordRequired} /> : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

function ProfileSection({ user }: { user: SettingsUser }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(user.displayName);
  const [bio, setBio] = useState(user.bio);
  const [countryCode, setCountryCode] = useState(user.countryCode ?? "");
  const [region, setRegion] = useState(user.region ?? "");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrors({});
    setFormError(null);
    try {
      await apiRequest("/api/profile", {
        method: "PATCH",
        body: {
          displayName: displayName.trim(),
          bio: bio.trim(),
          countryCode: countryCode.trim(),
          region: region.trim(),
          // Avatars are edited in the avatar studio; resend the current token so the update validates.
          avatarUrl: user.avatarUrl,
        },
      });
      toast.success("Profile updated.");
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrors(error.fieldErrors);
        setFormError(error.message);
      } else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
      <Card>
        <CardHeader>
          <CardTitle>Public profile</CardTitle>
          <CardDescription>
            This is what people see at <span className="font-semibold text-foreground">/@{user.username}</span>. Your username is permanent so links and
            mentions stay reliable.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          <div className="relative flex flex-col gap-4 overflow-hidden rounded-2xl border border-border bg-elevated/40 p-4 sm:flex-row sm:items-center">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-10 -top-16 size-48 rounded-full bg-primary/20 blur-3xl"
            />
            <Avatar name={displayName || user.username} avatarUrl={user.avatarUrl} size="xl" idle className="relative" />
            <div className="relative min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-faint">Your avatar</p>
              <p className="mt-1 text-sm font-semibold">Illustrated look, profile photo, frames and effects live in the Avatar studio.</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Upload a real photo or design an illustrated identity, and unlock new cosmetics through verified progress.
              </p>
              <Button asChild variant="secondary" size="sm" className="mt-3">
                <Link href="/avatar">Open Avatar studio</Link>
              </Button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="settings-username">Username</Label>
              <Input id="settings-username" value={`@${user.username}`} readOnly disabled className="opacity-70" />
              <FieldHint>Usernames cannot be changed.</FieldHint>
            </div>
            <div>
              <Label htmlFor="settings-displayName">Display name</Label>
              <Input
                id="settings-displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={60}
                aria-invalid={Boolean(errors.displayName?.length)}
              />
              <FieldError>{errors.displayName?.[0]}</FieldError>
            </div>
          </div>

          <div>
            <Label htmlFor="settings-bio">Bio</Label>
            <Textarea
              id="settings-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={MAX_BIO_LENGTH}
              placeholder="What are you working toward?"
              aria-invalid={Boolean(errors.bio?.length)}
            />
            <div className="flex justify-between">
              <FieldError>{errors.bio?.[0]}</FieldError>
              <FieldHint>
                {bio.length}/{MAX_BIO_LENGTH}
              </FieldHint>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="settings-country">Country</Label>
              <Select id="settings-country" value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
                <option value="">Prefer not to say</option>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <FieldHint>Used for country leaderboards when visibility allows.</FieldHint>
            </div>
            <div>
              <Label htmlFor="settings-region">Region or city</Label>
              <Input
                id="settings-region"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                maxLength={80}
                placeholder="e.g. California, Lagos, Bavaria"
              />
              <FieldHint>Optional. Powers regional leaderboards.</FieldHint>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Save />} Save profile
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Shared settings toggle row
// ---------------------------------------------------------------------------

function ToggleRow({
  label,
  description,
  checked,
  onCheckedChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted">{description}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onCheckedChange} aria-label={label} />
    </label>
  );
}

function useSettingsSaver(initial: ProfileSettings) {
  const router = useRouter();
  const [settings, setSettings] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function patch(p: Partial<ProfileSettings>) {
    setSettings((s) => ({ ...s, ...p }));
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const payload = {
        profileVisibility: settings.profileVisibility,
        discoverable: settings.discoverable,
        showCountry: settings.showCountry,
        showRegion: settings.showRegion,
        showSkills: settings.showSkills,
        showFollowers: settings.showFollowers,
        allowComments: settings.allowComments,
        allowReactions: settings.allowReactions,
        allowFollows: settings.allowFollows,
        notifyFollows: settings.notifyFollows,
        notifyReactions: settings.notifyReactions,
        notifyComments: settings.notifyComments,
        notifyReviews: settings.notifyReviews,
      };
      await apiRequest("/api/settings", { method: "PATCH", body: payload });
      toast.success("Settings saved.");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return { settings, patch, save, busy, error };
}

// ---------------------------------------------------------------------------
// Privacy
// ---------------------------------------------------------------------------

function PrivacySection({ settings: initial }: { settings: ProfileSettings }) {
  const { settings, patch, save, busy, error } = useSettingsSaver(initial);
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Profile visibility</CardTitle>
          <CardDescription>Control who can see your approved achievements, stats and skills.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <div className="grid gap-2.5" role="radiogroup" aria-label="Profile visibility">
            {(Object.keys(VISIBILITY_LABELS) as ProfileVisibility[]).map((v) => {
              const active = settings.profileVisibility === v;
              return (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => patch({ profileVisibility: v })}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition-all",
                    active ? "border-primary/60 bg-primary-soft" : "border-border bg-elevated/40 hover:border-line-strong",
                  )}
                >
                  <span className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border", active ? "border-[#a78bfa]" : "border-line-strong")}>
                    {active ? <span className="size-2 rounded-full bg-[#a78bfa]" /> : null}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">{VISIBILITY_LABELS[v]}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted">{VISIBILITY_COPY[v]}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="divide-y divide-border border-t border-border pt-1">
            <ToggleRow
              label="Discoverable"
              description="Show my profile in Discover, search results and follow suggestions."
              checked={settings.discoverable}
              onCheckedChange={(v) => patch({ discoverable: v })}
            />
            <ToggleRow
              label="Show country"
              description="Display my country on my profile and leaderboard rows."
              checked={settings.showCountry}
              onCheckedChange={(v) => patch({ showCountry: v })}
            />
            <ToggleRow
              label="Show region"
              description="Display my region or city on my profile and leaderboard rows."
              checked={settings.showRegion}
              onCheckedChange={(v) => patch({ showRegion: v })}
            />
            <ToggleRow
              label="Show skills"
              description="Display my skill levels on my public profile."
              checked={settings.showSkills}
              onCheckedChange={(v) => patch({ showSkills: v })}
            />
            <ToggleRow
              label="Show follower counts"
              description="Let visitors see how many people follow me and whom I follow."
              checked={settings.showFollowers}
              onCheckedChange={(v) => patch({ showFollowers: v })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Interaction</CardTitle>
          <CardDescription>Decide how other members can engage with your approved achievements.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          <ToggleRow
            label="Allow comments"
            description="Let signed-in members comment on my public achievements."
            checked={settings.allowComments}
            onCheckedChange={(v) => patch({ allowComments: v })}
          />
          <ToggleRow
            label="Allow reactions"
            description="Let signed-in members react to my public achievements."
            checked={settings.allowReactions}
            onCheckedChange={(v) => patch({ allowReactions: v })}
          />
          <ToggleRow
            label="Allow new followers"
            description="When off, nobody new can follow you. Existing followers stay."
            checked={settings.allowFollows}
            onCheckedChange={(v) => patch({ allowFollows: v })}
          />
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="button" onClick={save} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Save />} Save privacy settings
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

function NotificationsSection({ settings: initial }: { settings: ProfileSettings }) {
  const { settings, patch, save, busy, error } = useSettingsSaver(initial);
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Notification preferences</CardTitle>
          <CardDescription>
            Choose which events create an in-app notification. Review decisions and account changes are always delivered.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {error ? (
            <div className="pb-3">
              <Alert tone="danger">{error}</Alert>
            </div>
          ) : null}
          <ToggleRow
            label="New followers"
            description="When someone starts following you."
            checked={settings.notifyFollows}
            onCheckedChange={(v) => patch({ notifyFollows: v })}
          />
          <ToggleRow
            label="Reactions"
            description="When someone reacts to one of your approved achievements."
            checked={settings.notifyReactions}
            onCheckedChange={(v) => patch({ notifyReactions: v })}
          />
          <ToggleRow
            label="Comments"
            description="When someone comments on your approved achievements."
            checked={settings.notifyComments}
            onCheckedChange={(v) => patch({ notifyComments: v })}
          />
          <ToggleRow
            label="Review updates"
            description="When a reviewer approves, rejects or requests more evidence for a submission."
            checked={settings.notifyReviews}
            onCheckedChange={(v) => patch({ notifyReviews: v })}
          />
        </CardContent>
      </Card>
      <div className="flex justify-end">
        <Button type="button" onClick={save} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Save />} Save notification settings
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Security
// ---------------------------------------------------------------------------

function SecuritySection({ passwordRequired }: { passwordRequired: boolean }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (next !== confirm) {
      setErrors({ confirm: ["Passwords do not match"] });
      return;
    }
    setBusy(true);
    setErrors({});
    setFormError(null);
    try {
      await apiRequest("/api/auth/change-password", {
        body: { currentPassword: current, newPassword: next },
      });
      toast.success("Password updated. Other sessions have been signed out.");
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrors(error.fieldErrors);
        setFormError(error.message);
      } else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription>
            {passwordRequired
              ? "Choose a strong password you don't use anywhere else. Changing it signs out your other sessions."
              : "Set or change the password for your account. Your existing sessions stay active."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          {passwordRequired ? (
            <div>
              <Label htmlFor="current-password">Current password</Label>
              <Input
                id="current-password"
                type={show ? "text" : "password"}
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                autoComplete="current-password"
                aria-invalid={Boolean(errors.currentPassword?.length)}
              />
              <FieldError>{errors.currentPassword?.[0]}</FieldError>
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type={show ? "text" : "password"}
                value={next}
                onChange={(e) => setNext(e.target.value)}
                autoComplete="new-password"
                aria-invalid={Boolean(errors.newPassword?.length)}
              />
              <FieldError>{errors.newPassword?.[0]}</FieldError>
              <FieldHint>At least 10 characters with upper and lower case letters and a number.</FieldHint>
            </div>
            <div>
              <Label htmlFor="confirm-password">Confirm new password</Label>
              <Input
                id="confirm-password"
                type={show ? "text" : "password"}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                aria-invalid={Boolean(errors.confirm?.length)}
              />
              <FieldError>{errors.confirm?.[0]}</FieldError>
            </div>
          </div>
          <label className="flex w-fit cursor-pointer items-center gap-2 text-xs font-medium text-muted">
            <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="accent-[#8b5cf6]" />
            {show ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />} Show passwords
          </label>
        </CardContent>
      </Card>
      <div className="flex justify-end">
        <Button type="submit" disabled={busy || !next || !confirm || (passwordRequired && !current)}>
          {busy ? <Loader2 className="animate-spin" /> : <KeyRound />} Update password
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Data & account
// ---------------------------------------------------------------------------

function AccountSection({ user, passwordRequired }: { user: SettingsUser; passwordRequired: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function destroy(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (confirmText !== "DELETE") {
      setErrors({ confirm: ["Type DELETE exactly to confirm"] });
      return;
    }
    setBusy(true);
    setErrors({});
    setFormError(null);
    try {
      await apiRequest("/api/account", { method: "DELETE", body: { confirm: "DELETE", password } });
      toast.success("Your account has been deleted.");
      router.push("/");
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrors(error.fieldErrors);
        setFormError(error.message);
      } else setFormError(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Download className="size-4 text-[#c4b5fd]" /> Export your data
          </CardTitle>
          <CardDescription>
            Download a JSON copy of your profile, settings, achievements, evidence metadata, reviews, XP ledger, missions, skills, comments and claims.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button asChild variant="secondary">
            <a href="/api/account/export" download>
              <Download /> Download my data (JSON)
            </a>
          </Button>
          <p className="text-xs text-faint">Generated on demand and downloaded directly to your device. Evidence files are not included — only their metadata.</p>
        </CardContent>
      </Card>

      <Card className="border-danger/25">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-danger">
            <Trash2 className="size-4" /> Delete account
          </CardTitle>
          <CardDescription>
            Permanently delete your AVATAR account and personal data. Signed in as <span className="font-semibold text-foreground">{user.email}</span> · member
            since {formatDate(user.createdAt)}.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-muted">
            <li>Your profile, achievements, evidence files, reviews, comments, reactions, follows, missions, claims and settings are deleted.</li>
            <li>
              Your public approved achievements are removed from the feed and leaderboards. The append-only audit log keeps an anonymised record that an account was
              deleted so XP integrity can be audited.
            </li>
            <li>This cannot be undone. Export your data first if you want a copy.</li>
          </ul>
          <Alert tone="warning" title="Content you reported or moderated">
            Reports you submitted are kept without your identity where possible. Moderator decisions remain in the audit log.
          </Alert>
          <div>
            <Button type="button" variant="destructive" onClick={() => setOpen(true)}>
              <Trash2 /> Delete my account…
            </Button>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-faint">
            <ShieldCheck className="size-3.5" /> You&apos;ll be asked to type DELETE and confirm with your password.
          </p>
        </CardContent>
      </Card>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (!busy) {
            setOpen(o);
            if (!o) {
              setConfirmText("");
              setPassword("");
              setErrors({});
              setFormError(null);
            }
          }
        }}
      >
        <DialogContent
          title="Delete your AVATAR account?"
          description="This permanently removes your profile, achievements, evidence files and personal data. This action cannot be undone."
        >
          <form onSubmit={destroy} className="flex flex-col gap-4" noValidate>
            {formError ? <Alert tone="danger">{formError}</Alert> : null}
            <div>
              <Label htmlFor="delete-confirm">
                Type <span className="font-mono font-bold text-danger">DELETE</span> to confirm
              </Label>
              <Input
                id="delete-confirm"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="DELETE"
                autoComplete="off"
                aria-invalid={Boolean(errors.confirm?.length)}
              />
              <FieldError>{errors.confirm?.[0]}</FieldError>
            </div>
            {passwordRequired ? (
              <div>
                <Label htmlFor="delete-password">Your password</Label>
                <Input
                  id="delete-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  aria-invalid={Boolean(errors.password?.length)}
                />
                <FieldError>{errors.password?.[0]}</FieldError>
              </div>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={busy || confirmText !== "DELETE" || (passwordRequired && !password)}>
                {busy ? <Loader2 className="animate-spin" /> : <Trash2 />} Permanently delete account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

    </div>
  );
}
