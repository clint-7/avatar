"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ImageUp,
  Lock,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  ACCESSORIES,
  AVATAR_CONFIG_KEYS,
  BACKGROUNDS,
  EFFECTS,
  FRAMES,
  HAIR_COLORS,
  HAIR_STYLES,
  NEW_MEMBER_CONFIGS,
  OUTFITS,
  RARITY_META,
  SKIN_TONES,
  encodeArtAvatar,
  encodePhotoAvatar,
  findOption,
  lookRarity,
  unlockMet,
  type AvatarConfig,
  type AvatarConfigKey,
  type AvatarOption,
  type AvatarRarity,
} from "@/lib/avatar";
import { apiRequest, errorMessage } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AvatarState } from "@/server/avatars";

interface AvatarStudioProps {
  initial: AvatarState;
  displayName?: string;
  /** "studio": saves to the server with the Save button. "onboarding": illustrated edits are emitted via onAvatarChange. */
  mode?: "studio" | "onboarding";
  onAvatarChange?: (avatarUrl: string) => void;
}

const GROUP_LABELS: Record<AvatarConfigKey, string> = {
  skin: "Skin",
  hair: "Hair",
  hairColor: "Color",
  outfit: "Outfit",
  accessory: "Accessory",
  background: "Backdrop",
  frame: "Frame",
  effect: "Effect",
};

const QUICK_STYLE_KEYS: AvatarConfigKey[] = AVATAR_CONFIG_KEYS.filter((k) => k !== "frame" && k !== "effect");

function sameLook(a: AvatarConfig, b: AvatarConfig): boolean {
  return QUICK_STYLE_KEYS.every((k) => a[k] === b[k]);
}

function stopMotion<T extends object>(config: T): T {
  return { ...config };
}

export function AvatarStudio({ initial, displayName, mode = "studio", onAvatarChange }: AvatarStudioProps) {
  const [state, setState] = React.useState<AvatarState>(initial);
  const [tab, setTab] = React.useState<"illustrated" | "photo">(initial.mode === "photo" ? "photo" : "illustrated");
  const [draft, setDraft] = React.useState<AvatarConfig>(() =>
    initial.mode === "photo" ? { ...initial.config, frame: initial.frame, effect: initial.effect } : stopMotion(initial.config),
  );
  const [activeGroup, setActiveGroup] = React.useState<AvatarConfigKey>("skin");
  const [photoGroup, setPhotoGroup] = React.useState<"frame" | "effect">("frame");
  const [busy, setBusy] = React.useState<"save" | "photo-save" | "upload" | "remove" | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const ctx = state.context;
  const version = state.photoUpdatedAt ? String(Date.parse(state.photoUpdatedAt)) : null;
  const artToken = encodeArtAvatar(draft);
  const photoToken = state.hasPhoto && version ? encodePhotoAvatar(state.userId, version, draft.frame, draft.effect) : null;
  const previewToken = tab === "photo" && photoToken ? photoToken : artToken;
  const illustratedDirty = artToken !== state.avatarUrl;
  const photoDirty = state.hasPhoto && (draft.frame !== state.frame || draft.effect !== state.effect);
  const rarity = lookRarity(draft);
  const rarityMeta = RARITY_META[rarity];

  function updateDraft(next: AvatarConfig, emit = true) {
    setDraft(next);
    if (emit) onAvatarChange?.(encodeArtAvatar(next));
  }

  function pick(key: AvatarConfigKey, id: string) {
    const option = findOption(key, id);
    if (!option || !unlockMet(option.unlock, ctx)) return;
    updateDraft({ ...draft, [key]: id });
  }

  function applyQuickStyle(config: AvatarConfig) {
    setTab("illustrated");
    updateDraft({ ...config, frame: draft.frame, effect: draft.effect });
  }

  function switchTab(next: "illustrated" | "photo") {
    setTab(next);
    if (next === "photo") {
      setDraft((prev) => ({ ...prev, frame: state.frame, effect: state.effect }));
    } else {
      setDraft((prev) => ({ ...prev, frame: state.config.frame, effect: state.config.effect }));
    }
  }

  function adoptState(next: AvatarState) {
    setState(next);
    if (next.mode === "photo") {
      setDraft({ ...next.config, frame: next.frame, effect: next.effect });
    } else {
      setDraft(stopMotion(next.config));
    }
    onAvatarChange?.(next.avatarUrl);
  }

  async function saveIllustrated() {
    setBusy("save");
    try {
      const res = await apiRequest<{ state: AvatarState }>("/api/avatar", { method: "PUT", body: { mode: "illustrated", config: draft } });
      adoptState(res.state);
      toast.success("Avatar saved. Looking sharp.");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  async function savePhotoStyle() {
    setBusy("photo-save");
    try {
      const res = await apiRequest<{ state: AvatarState }>("/api/avatar", {
        method: "PUT",
        body: { mode: "photo", frame: draft.frame, effect: draft.effect },
      });
      adoptState(res.state);
      toast.success("Photo style saved.");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  async function handleFile(file: File | undefined | null) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Upload a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error("Profile photos must be 4 MB or smaller.");
      return;
    }
    setBusy("upload");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await apiRequest<{ state: AvatarState }>("/api/avatar/photo", { method: "POST", formData: form });
      adoptState(res.state);
      setTab("photo");
      toast.success("Profile photo updated.");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removePhoto() {
    setBusy("remove");
    try {
      const res = await apiRequest<{ state: AvatarState }>("/api/avatar/photo", { method: "DELETE" });
      adoptState(res.state);
      setTab("illustrated");
      toast.success("Photo removed. Back to your illustrated look.");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start">
      {/* ---------------------------------------------------------------- */}
      {/* Preview                                                           */}
      {/* ---------------------------------------------------------------- */}
      <div className="surface-float surface-sheen relative overflow-hidden rounded-3xl lg:sticky lg:top-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full opacity-60 blur-3xl"
          style={{ background: `radial-gradient(circle, ${rarityMeta.glow}, transparent 68%)` }}
        />
        <div className="relative flex flex-col items-center px-6 pb-6 pt-8">
          <div className="mb-4 flex w-full items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/25 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/70">
              <Sparkles className="size-3 text-[#c4b5fd]" /> Live preview
            </span>
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em]"
              style={{ borderColor: rarityMeta.border, color: rarityMeta.color, background: "rgba(0,0,0,0.25)" }}
              title="Highest rarity tier in the current look"
            >
              <span className="size-1.5 rounded-full" style={{ background: rarityMeta.color }} />
              {rarityMeta.label}
            </span>
          </div>

          <div className="relative grid min-h-[16rem] w-full place-items-center py-2">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={previewToken}
                initial={{ scale: 0.94, opacity: 0, rotate: -1.5 }}
                animate={{ scale: 1, opacity: 1, rotate: 0 }}
                exit={{ scale: 0.96, opacity: 0 }}
                transition={{ type: "spring", stiffness: 320, damping: 24, mass: 0.6 }}
              >
                <Avatar
                  name={displayName || "Your avatar"}
                  avatarUrl={previewToken}
                  size="5xl"
                  idle
                  showLevel
                  level={ctx.level}
                  ring
                />
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="mt-3 flex flex-col items-center gap-1.5 text-center">
            {displayName ? <p className="font-display text-lg font-bold tracking-tight">{displayName}</p> : null}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.12em]"
                style={{ borderColor: `${state.tier.color}55`, color: state.tier.color, background: `${state.tier.color}14` }}
              >
                {state.tier.label} tier
              </span>
              <Badge variant="secondary">Level {ctx.level}</Badge>
              <Badge variant="secondary">
                {ctx.approvedAchievements} verified achievement{ctx.approvedAchievements === 1 ? "" : "s"}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted">{state.tier.blurb}</p>
            {state.nextTier ? (
              <p className="text-[11px] text-faint">
                Next tier: <span className="font-semibold" style={{ color: state.nextTier.color }}>{state.nextTier.label}</span> at Level{" "}
                {state.nextTier.minLevel}
              </p>
            ) : (
              <p className="text-[11px] text-faint">Highest avatar tier reached.</p>
            )}
          </div>

          <div className="mt-5 w-full space-y-2">
            {mode === "studio" ? (
              tab === "illustrated" ? (
                <Button className="w-full" onClick={saveIllustrated} disabled={!illustratedDirty || busy !== null}>
                  {busy === "save" ? <RefreshCw className="animate-spin" /> : illustratedDirty ? <Save /> : <Check />}
                  {busy === "save" ? "Saving…" : illustratedDirty ? "Save look" : "Look saved"}
                </Button>
              ) : photoDirty ? (
                <Button className="w-full" onClick={savePhotoStyle} disabled={busy !== null}>
                  {busy === "photo-save" ? <RefreshCw className="animate-spin" /> : <Save />}
                  {busy === "photo-save" ? "Saving…" : "Save frame & effect"}
                </Button>
              ) : (
                <p className="rounded-xl border border-white/8 bg-black/20 px-3 py-2 text-center text-[11px] text-faint">
                  Frame and effect on your photo are up to date.
                </p>
              )
            ) : (
              <p className="rounded-xl border border-white/8 bg-black/20 px-3 py-2 text-center text-[11px] text-faint">
                This is how your avatar will appear. You can fine-tune it any time from your Avatar studio.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Controls                                                          */}
      {/* ---------------------------------------------------------------- */}
      <div className="space-y-5">
        <div className="card-surface rounded-3xl p-4 sm:p-5">
          <div className="flex flex-col gap-4">
            <div className="inline-flex w-full rounded-2xl border border-border bg-black/25 p-1 sm:w-auto sm:self-start" role="tablist" aria-label="Avatar source">
              {(["illustrated", "photo"] as const).map((value) => {
                const active = tab === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchTab(value)}
                    className={cn(
                      "relative inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold transition-colors sm:flex-none",
                      active ? "text-white" : "text-muted hover:text-foreground",
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="avatar-studio-tab"
                        className="absolute inset-0 rounded-xl bg-[linear-gradient(135deg,rgba(124,58,237,0.9),rgba(56,189,248,0.55))] shadow-[0_8px_24px_-10px_rgba(139,92,246,0.9)]"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      />
                    ) : null}
                    <span className="relative inline-flex items-center gap-1.5">
                      {value === "illustrated" ? <Sparkles className="size-3.5" /> : <ImageUp className="size-3.5" />}
                      {value === "illustrated" ? "Illustrated" : "Profile photo"}
                    </span>
                  </button>
                );
              })}
            </div>

            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(event) => void handleFile(event.target.files?.[0])}
            />

            {tab === "illustrated" ? (
              <>
                {/* Quick styles */}
                <div>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-faint">Quick styles</p>
                  <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                    {NEW_MEMBER_CONFIGS.map((preset) => {
                      const selected = sameLook(draft, preset.config);
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyQuickStyle(preset.config)}
                          aria-pressed={selected}
                          title={preset.label}
                          className={cn(
                            "group flex shrink-0 cursor-pointer flex-col items-center gap-1.5 rounded-2xl border px-2.5 pb-2 pt-2.5 transition-all",
                            selected
                              ? "border-primary/70 bg-primary/10 shadow-[0_0_28px_-12px_rgba(139,92,246,0.9)]"
                              : "border-border bg-black/20 hover:border-line-strong hover:bg-elevated/60",
                          )}
                        >
                          <Avatar name={preset.label} avatarUrl={encodeArtAvatar(preset.config)} size="lg" />
                          <span className="text-[10px] font-semibold text-muted group-hover:text-foreground">{preset.label.replace("The ", "")}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Group pills */}
                <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Avatar layers">
                  {AVATAR_CONFIG_KEYS.map((key) => {
                    const active = activeGroup === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveGroup(key)}
                        className={cn(
                          "relative inline-flex h-8 cursor-pointer items-center rounded-full px-3 text-xs font-semibold transition-colors",
                          active ? "text-white" : "border border-border bg-black/20 text-muted hover:border-line-strong hover:text-foreground",
                        )}
                      >
                        {active ? (
                          <motion.span
                            layoutId="avatar-group-pill"
                            className="absolute inset-0 rounded-full bg-[linear-gradient(120deg,#7c3aed,#6d28d9_60%,#0ea5e9)] shadow-[0_6px_18px_-8px_rgba(139,92,246,0.9)]"
                            transition={{ type: "spring", stiffness: 480, damping: 36 }}
                          />
                        ) : null}
                        <span className="relative">{GROUP_LABELS[key]}</span>
                      </button>
                    );
                  })}
                </div>

                <OptionGrid
                  groupKey={activeGroup}
                  selected={draft[activeGroup]}
                  ctx={ctx}
                  onPick={pick}
                />
              </>
            ) : (
              <>
                {state.hasPhoto ? (
                  <div className="flex flex-col gap-3 rounded-2xl border border-border bg-black/20 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">Profile photo is live</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted">
                        {state.photoUpdatedAt ? `Updated ${new Date(state.photoUpdatedAt).toLocaleString()}. ` : ""}
                        Stored privately and served only to people allowed to see your profile.
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()} disabled={busy !== null}>
                        {busy === "upload" ? <RefreshCw className="animate-spin" /> : <Upload />}
                        Replace
                      </Button>
                      <Button variant="ghost" size="sm" onClick={removePhoto} disabled={busy !== null}>
                        {busy === "remove" ? <RefreshCw className="animate-spin" /> : <Trash2 />}
                        Remove
                      </Button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={busy !== null}
                    className="group flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong bg-black/20 px-5 py-8 text-center transition-colors hover:border-primary/60 hover:bg-primary/5 disabled:cursor-wait"
                  >
                    <span className="grid size-12 place-items-center rounded-2xl bg-primary/15 text-[#c4b5fd] transition-transform group-hover:scale-105">
                      {busy === "upload" ? <RefreshCw className="size-5 animate-spin" /> : <Upload className="size-5" />}
                    </span>
                    <span className="font-display text-sm font-semibold">{busy === "upload" ? "Uploading…" : "Upload a profile photo"}</span>
                    <span className="max-w-sm text-xs leading-relaxed text-muted">
                      JPG, PNG or WebP up to 4 MB. Your photo is magic-byte checked, stored privately, and can be paired with the frames and
                      effects you have unlocked.
                    </span>
                  </button>
                )}

                {/* Frame + effect pickers for photos */}
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-faint">Photo styling</p>
                    <div className="inline-flex rounded-full border border-border bg-black/20 p-0.5">
                      {(["frame", "effect"] as const).map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setPhotoGroup(key)}
                          className={cn(
                            "cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition-colors",
                            photoGroup === key ? "bg-elevated text-foreground" : "text-muted hover:text-foreground",
                          )}
                        >
                          {GROUP_LABELS[key]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <OptionGrid groupKey={photoGroup} selected={draft[photoGroup]} ctx={ctx} onPick={pick} />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Upcoming unlocks */}
        <div className="card-surface rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold tracking-tight">Unlocks ahead</h3>
              <p className="mt-0.5 text-xs text-muted">
                Cosmetics are earned through verified progress — nothing here is for sale.
              </p>
            </div>
            <Lock className="size-4 shrink-0 text-faint" aria-hidden="true" />
          </div>
          {state.upcoming.length === 0 ? (
            <p className="mt-3 rounded-xl border border-white/8 bg-black/20 px-3 py-2.5 text-xs text-muted">
              Every cosmetic is unlocked. Your collection is complete.
            </p>
          ) : (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {state.upcoming.map((u) => {
                const meta = RARITY_META[u.rarity];
                return (
                  <li
                    key={`${u.group}:${u.id}`}
                    className="flex items-center gap-2.5 rounded-xl border border-white/8 bg-black/20 px-3 py-2"
                  >
                    <span
                      className="grid size-7 shrink-0 place-items-center rounded-lg border text-[10px] font-bold"
                      style={{ borderColor: meta.border, color: meta.color, background: `${meta.color}14` }}
                    >
                      <Lock className="size-3" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold">{u.label}</span>
                      <span className="block truncate text-[11px] text-faint">
                        {u.groupLabel} · {u.hint}
                      </span>
                    </span>
                    <span
                      className="ml-auto shrink-0 text-[9px] font-bold uppercase tracking-[0.12em]"
                      style={{ color: meta.color }}
                    >
                      {meta.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Option grid
// ---------------------------------------------------------------------------

interface UnlockCtx {
  level: number;
  approvedAchievements: number;
  categoryCounts: Record<string, number>;
}

function OptionGrid({
  groupKey,
  selected,
  ctx,
  onPick,
}: {
  groupKey: AvatarConfigKey;
  selected: string;
  ctx: UnlockCtx;
  onPick: (key: AvatarConfigKey, id: string) => void;
}) {
  const options: AvatarOption[] =
    groupKey === "skin"
      ? SKIN_TONES
      : groupKey === "hair"
        ? HAIR_STYLES
        : groupKey === "hairColor"
          ? HAIR_COLORS
          : groupKey === "outfit"
            ? OUTFITS
            : groupKey === "accessory"
              ? ACCESSORIES
              : groupKey === "background"
                ? BACKGROUNDS
                : groupKey === "frame"
                  ? FRAMES
                  : EFFECTS;

  return (
    <div role="tabpanel" aria-label={GROUP_LABELS[groupKey]}>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5">
        {options.map((option) => {
          const unlocked = unlockMet(option.unlock, ctx);
          const active = selected === option.id;
          const meta = RARITY_META[option.rarity];
          return (
            <button
              key={option.id}
              type="button"
              disabled={!unlocked}
              aria-pressed={active}
              title={unlocked ? `${option.label} · ${meta.label}` : `${option.label} — locked. ${unlockHintText(option, ctx)}`}
              onClick={() => onPick(groupKey, option.id)}
              className={cn(
                "group relative flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border px-2 pb-2 pt-2.5 text-center transition-all",
                active
                  ? "border-primary/75 bg-primary/12 shadow-[0_0_30px_-12px_rgba(139,92,246,0.95)]"
                  : "border-border bg-black/20 hover:border-line-strong hover:bg-elevated/50",
                !unlocked && "cursor-not-allowed opacity-55 hover:border-border hover:bg-black/20",
              )}
            >
              <span className="relative">
                <Swatch groupKey={groupKey} option={option} />
                {!unlocked ? (
                  <span className="absolute inset-0 grid place-items-center rounded-xl bg-black/55">
                    <Lock className="size-4 text-white/85" />
                  </span>
                ) : null}
                {active ? (
                  <span className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full border border-white/30 bg-[linear-gradient(135deg,#7c3aed,#38bdf8)] text-white shadow-md">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                ) : null}
              </span>
              <span className="w-full truncate text-[11px] font-semibold leading-tight text-foreground/90">{option.label}</span>
              <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.1em]" style={{ color: meta.color }}>
                <span className="size-1.5 rounded-full" style={{ background: meta.color }} />
                {unlocked ? meta.label : "Locked"}
              </span>
              {!unlocked ? (
                <span className="line-clamp-2 w-full text-[10px] leading-snug text-faint">{unlockHintText(option, ctx)}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function unlockHintText(option: AvatarOption, ctx: UnlockCtx): string {
  switch (option.unlock.type) {
    case "default":
      return "";
    case "level":
      return `Reach Level ${option.unlock.level}` + (ctx.level > 0 ? ` (you are ${ctx.level})` : "");
    case "achievements": {
      const have = ctx.approvedAchievements;
      return `Verify ${option.unlock.count} achievement${option.unlock.count === 1 ? "" : "s"} (${Math.min(have, option.unlock.count)}/${option.unlock.count})`;
    }
    case "category": {
      const have = ctx.categoryCounts[option.unlock.categoryId] ?? 0;
      return `${option.unlock.categoryId} ×${option.unlock.count} (${Math.min(have, option.unlock.count)}/${option.unlock.count})`;
    }
  }
}

function Swatch({ groupKey, option }: { groupKey: AvatarConfigKey; option: AvatarOption }) {
  if (groupKey === "skin") {
    const skin = SKIN_TONES.find((s) => s.id === option.id)!;
    return (
      <span
        className="block size-11 rounded-full border border-white/15 shadow-inner"
        style={{ background: `linear-gradient(140deg, ${skin.light}, ${skin.base} 55%, ${skin.shadow})` }}
      />
    );
  }
  if (groupKey === "hair" || groupKey === "accessory") {
    return (
      <span className="grid size-11 place-items-center rounded-xl border border-white/10 bg-[linear-gradient(150deg,rgba(124,58,237,0.28),rgba(56,189,248,0.14))] font-display text-[11px] font-bold uppercase tracking-wide text-white/90">
        {option.label
          .split(" ")
          .map((w) => w[0])
          .join("")
          .slice(0, 3)}
      </span>
    );
  }
  if (groupKey === "hairColor") {
    const color = HAIR_COLORS.find((c) => c.id === option.id)!;
    return (
      <span
        className="block size-11 rounded-full border border-white/15"
        style={{ background: `linear-gradient(140deg, ${color.sheen}, ${color.base} 52%, #14142a)` }}
      />
    );
  }
  if (groupKey === "outfit") {
    const outfit = OUTFITS.find((o) => o.id === option.id)!;
    return (
      <span
        className="block size-11 rounded-xl border border-white/15"
        style={{ background: `linear-gradient(140deg, ${outfit.accent} 0 30%, ${outfit.base} 30% 100%)` }}
      />
    );
  }
  if (groupKey === "background") {
    const bg = BACKGROUNDS.find((b) => b.id === option.id)!;
    return <span className="block size-11 rounded-xl border border-white/15" style={{ backgroundImage: bg.css, backgroundColor: "#0b0b18" }} />;
  }
  if (groupKey === "frame") {
    const frame = FRAMES.find((f) => f.id === option.id)!;
    if (frame.id === "none") {
      return <span className="block size-11 rounded-full border border-dashed border-white/30" />;
    }
    return (
      <span
        className="grid size-11 place-items-center rounded-full"
        style={{ background: `conic-gradient(from 210deg, ${frame.from}, ${frame.to}, ${frame.from})` }}
      >
        <span className="size-7 rounded-full bg-[#0c0c1a]" />
      </span>
    );
  }
  // effect
  const effect = EFFECTS.find((e) => e.id === option.id)!;
  if (effect.id === "none") {
    return <span className="block size-11 rounded-full border border-dashed border-white/30" />;
  }
  const meta = RARITY_META[effect.rarity];
  return (
    <span
      className="block size-11 rounded-full border border-white/15"
      style={{ background: `radial-gradient(circle at 50% 45%, ${meta.color} 0%, ${meta.glow} 38%, rgba(8,8,20,0.9) 74%)` }}
    />
  );
}

export type { AvatarRarity };
