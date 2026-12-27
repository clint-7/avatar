"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2, Pencil, Plus, Save, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Category, PublicFigure } from "@/lib/types";
import { COUNTRIES, countryFlag } from "@/lib/countries";
import { ApiClientError, apiRequest, errorMessage } from "@/lib/client";
import { cn, formatNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

interface MilestoneDraft {
  title: string;
  description: string;
  periodLabel: string;
  categoryId: string;
  estimatedXp: string;
}
interface SourceDraft {
  title: string;
  url: string;
  publisher: string;
  publishedLabel: string;
}
interface SkillDraft {
  name: string;
  level: string;
}
interface FigureDraft {
  id?: string;
  name: string;
  slug: string;
  headline: string;
  category: string;
  countryCode: string;
  bio: string;
  avatarColor: string;
  isFeatured: boolean;
  skills: SkillDraft[];
  milestones: MilestoneDraft[];
  sources: SourceDraft[];
}

const EMPTY_DRAFT: FigureDraft = {
  name: "",
  slug: "",
  headline: "",
  category: "",
  countryCode: "",
  bio: "",
  avatarColor: "#7c3aed",
  isFeatured: false,
  skills: [],
  milestones: [],
  sources: [],
};

function toDraft(f: PublicFigure): FigureDraft {
  return {
    id: f.id,
    name: f.name,
    slug: f.slug,
    headline: f.headline,
    category: f.category,
    countryCode: f.countryCode ?? "",
    bio: f.bio,
    avatarColor: f.avatarColor,
    isFeatured: f.isFeatured,
    skills: f.skills.map((s) => ({ name: s.name, level: String(s.level) })),
    milestones: f.milestones.map((m) => ({
      title: m.title,
      description: m.description,
      periodLabel: m.periodLabel,
      categoryId: m.categoryId ?? "",
      estimatedXp: String(m.estimatedXp),
    })),
    sources: f.sources.map((s) => ({ title: s.title, url: s.url, publisher: s.publisher, publishedLabel: s.publishedLabel })),
  };
}

const CLAIM_BADGE = {
  unclaimed: { label: "Unclaimed", variant: "outline" as const },
  claim_pending: { label: "Claim pending", variant: "warning" as const },
  claimed_verified: { label: "Claimed & verified", variant: "success" as const },
};

export function FiguresManager({ figures, categories }: { figures: PublicFigure[]; categories: Category[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState<FigureDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const categoryNames = useMemo(() => [...new Set(figures.map((f) => f.category))].sort(), [figures]);
  const draftSum = useMemo(() => (draft ? draft.milestones.reduce((sum, m) => sum + (Math.round(Number(m.estimatedXp)) || 0), 0) : 0), [draft]);
  const draftLabel = (draft?.name ?? "").trim() || "This";

  function openNew() {
    setErrors({});
    setFormError(null);
    setDraft({ ...EMPTY_DRAFT, milestones: [], sources: [], skills: [] });
  }

  function openEdit(f: PublicFigure) {
    setErrors({});
    setFormError(null);
    setDraft(toDraft(f));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!draft || saving) return;
    setErrors({});
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        name: draft.name.trim(),
        slug: draft.slug.trim() || undefined,
        headline: draft.headline.trim(),
        category: draft.category.trim(),
        countryCode: draft.countryCode,
        bio: draft.bio.trim(),
        avatarColor: draft.avatarColor,
        isFeatured: draft.isFeatured,
        skills: draft.skills.filter((s) => s.name.trim().length >= 2).map((s) => ({ name: s.name.trim(), level: Math.round(Number(s.level)) || 1 })),
        milestones: draft.milestones.map((m) => ({
          title: m.title.trim(),
          description: m.description.trim(),
          periodLabel: m.periodLabel.trim(),
          categoryId: m.categoryId || null,
          estimatedXp: Math.max(0, Math.round(Number(m.estimatedXp)) || 0),
        })),
        sources: draft.sources.map((s) => ({ title: s.title.trim(), url: s.url.trim(), publisher: s.publisher.trim(), publishedLabel: s.publishedLabel.trim() })),
      };
      if (draft.id) {
        await apiRequest(`/api/admin/public-figures/${draft.id}`, { method: "PATCH", body: payload });
        toast.success(`Saved “${payload.name}”. Estimated score recalculated from milestones.`);
      } else {
        await apiRequest("/api/admin/public-figures", { body: payload });
        toast.success(`Created benchmark profile “${payload.name}”.`);
      }
      setDraft(null);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrors(err.fieldErrors);
        setFormError(errorMessage(err));
      } else setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function patchDraft(changes: Partial<FigureDraft>) {
    setDraft((d) => (d ? { ...d, ...changes } : d));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          <span className="font-semibold text-foreground">{figures.length}</span> curated benchmark profile{figures.length === 1 ? "" : "s"}. Every profile is an
          unofficial estimate and is excluded from member leaderboards.
        </p>
        <Button type="button" size="sm" onClick={openNew}>
          <Plus /> New benchmark profile
        </Button>
      </div>

      {figures.length === 0 ? (
        <div className="card-surface rounded-2xl px-6 py-12 text-center">
          <p className="font-semibold">No benchmark profiles yet</p>
          <p className="mt-1 text-sm text-muted">Create one with sourced milestones to illustrate the XP scale.</p>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {figures.map((f) => {
            const badge = CLAIM_BADGE[f.claimStatus];
            return (
              <div key={f.id} className={cn("card-surface rounded-2xl p-4", !f.isFeatured && "border-border")}>
                <div className="flex items-start gap-3">
                  <span
                    className="grid size-12 shrink-0 place-items-center rounded-2xl font-display text-sm font-bold text-white"
                    style={{ background: `linear-gradient(135deg, ${f.avatarColor}, #1e1b4b)` }}
                  >
                    {f.name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p[0])
                      .join("")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="font-display text-base font-bold">{f.name}</h3>
                      {f.isFeatured ? <Star className="size-3.5 fill-warning text-warning" /> : null}
                    </div>
                    <p className="truncate text-xs text-faint">
                      /people/{f.slug} · {f.category}
                      {f.countryCode ? ` · ${countryFlag(f.countryCode)} ${f.countryCode}` : ""}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{f.headline}</p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <Badge variant={badge.variant}>{badge.label}</Badge>
                  {f.claimedByUsername ? <Badge variant="outline">@{f.claimedByUsername}</Badge> : null}
                  <Badge variant="secondary">{f.milestones.length} milestones</Badge>
                  <Badge variant="secondary">{f.sources.length} sources</Badge>
                  <Badge variant="secondary">{f.skills.length} skills</Badge>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
                  <p className="font-display text-lg font-bold tabular-nums">
                    ~{formatNumber(f.estimatedXp)} <span className="text-[11px] font-semibold uppercase tracking-wider text-faint">estimated XP</span>
                  </p>
                  <div className="flex items-center gap-1.5">
                    <Button asChild size="sm" variant="ghost">
                      <Link href={`/people/${f.slug}`} target="_blank">
                        <ExternalLink /> View
                      </Link>
                    </Button>
                    <Button type="button" size="sm" variant="secondary" onClick={() => openEdit(f)}>
                      <Pencil /> Edit
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Editor dialog */}
      <Dialog open={Boolean(draft)} onOpenChange={(open) => !open && !saving && setDraft(null)}>
        {draft ? (
          <DialogContent
            title={draft.id ? `Edit ${draft.name || "profile"}` : "New benchmark profile"}
            description="The headline estimated score is always the sum of milestone estimates. Cite public sources for every factual claim."
            className="max-w-3xl"
          >
            <form onSubmit={save} noValidate className="flex flex-col gap-5">
              {/* Basics */}
              <section className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="f-name">Name</Label>
                  <Input id="f-name" value={draft.name} onChange={(e) => patchDraft({ name: e.target.value })} minLength={2} maxLength={80} required aria-invalid={Boolean(errors.name)} />
                  <FieldError>{errors.name?.[0]}</FieldError>
                </div>
                <div>
                  <Label htmlFor="f-slug">Slug (URL: /people/…)</Label>
                  <Input
                    id="f-slug"
                    value={draft.slug}
                    onChange={(e) => patchDraft({ slug: e.target.value.toLowerCase() })}
                    placeholder="auto from name"
                    pattern="[a-z0-9-]{2,60}"
                    className="font-mono text-xs"
                    aria-invalid={Boolean(errors.slug)}
                  />
                  <FieldError>{errors.slug?.[0]}</FieldError>
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="f-headline">Headline</Label>
                  <Input id="f-headline" value={draft.headline} onChange={(e) => patchDraft({ headline: e.target.value })} minLength={2} maxLength={140} required aria-invalid={Boolean(errors.headline)} />
                  <FieldError>{errors.headline?.[0]}</FieldError>
                </div>
                <div>
                  <Label htmlFor="f-category">Field / category</Label>
                  <Input id="f-category" list="figure-categories" value={draft.category} onChange={(e) => patchDraft({ category: e.target.value })} minLength={2} maxLength={40} required aria-invalid={Boolean(errors.category)} />
                  <datalist id="figure-categories">
                    {categoryNames.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                  <FieldError>{errors.category?.[0]}</FieldError>
                </div>
                <div>
                  <Label htmlFor="f-country">Country</Label>
                  <Select id="f-country" value={draft.countryCode} onChange={(e) => patchDraft({ countryCode: e.target.value })}>
                    <option value="">Not specified</option>
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="f-bio">Bio</Label>
                  <Textarea id="f-bio" value={draft.bio} onChange={(e) => patchDraft({ bio: e.target.value })} minLength={20} maxLength={2000} required className="min-h-24" aria-invalid={Boolean(errors.bio)} />
                  <FieldError>{errors.bio?.[0]}</FieldError>
                </div>
                <div className="flex items-end gap-3">
                  <div>
                    <Label htmlFor="f-color">Accent color</Label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="f-color"
                        type="color"
                        value={draft.avatarColor}
                        onChange={(e) => patchDraft({ avatarColor: e.target.value })}
                        className="h-11 w-10 cursor-pointer rounded-lg border border-border bg-transparent p-0.5"
                      />
                      <Input value={draft.avatarColor} onChange={(e) => patchDraft({ avatarColor: e.target.value })} className="h-11 w-28 px-2 font-mono text-[11px]" aria-label="Hex accent color" />
                    </div>
                  </div>
                  <label className="flex h-11 flex-1 cursor-pointer items-center justify-between gap-2 rounded-xl border border-border bg-elevated/40 px-3.5 text-sm font-medium">
                    Featured on landing
                    <Switch checked={draft.isFeatured} onCheckedChange={(v) => patchDraft({ isFeatured: v })} aria-label="Featured" />
                  </label>
                </div>
              </section>

              {/* Milestones */}
              <section className="rounded-2xl border border-border bg-elevated/25 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold">Milestones ({draft.milestones.length})</h3>
                    <p className="text-[11px] text-faint">Each milestone carries an estimated XP value in the same scale as member achievements.</p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => patchDraft({ milestones: [...draft.milestones, { title: "", description: "", periodLabel: "", categoryId: "", estimatedXp: "500" }] })}
                  >
                    <Plus /> Add milestone
                  </Button>
                </div>
                {errors["milestones"]?.[0] ? <FieldError>{errors["milestones"][0]}</FieldError> : null}
                <div className="mt-3 flex flex-col gap-2.5">
                  {draft.milestones.map((m, i) => (
                    <div key={i} className="rounded-xl border border-border bg-card p-3">
                      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_120px_110px_140px_auto]">
                        <Input
                          value={m.title}
                          onChange={(e) => patchDraft({ milestones: draft.milestones.map((x, xi) => (xi === i ? { ...x, title: e.target.value } : x)) })}
                          placeholder="Milestone title"
                          aria-label={`Milestone ${i + 1} title`}
                          className="h-9 text-[13px]"
                          required
                        />
                        <Input
                          value={m.periodLabel}
                          onChange={(e) => patchDraft({ milestones: draft.milestones.map((x, xi) => (xi === i ? { ...x, periodLabel: e.target.value } : x)) })}
                          placeholder="e.g. 2019"
                          aria-label={`Milestone ${i + 1} period`}
                          className="h-9 text-xs"
                          required
                        />
                        <Select
                          value={m.categoryId}
                          onChange={(e) => patchDraft({ milestones: draft.milestones.map((x, xi) => (xi === i ? { ...x, categoryId: e.target.value } : x)) })}
                          aria-label={`Milestone ${i + 1} category`}
                          className="h-9 text-xs"
                        >
                          <option value="">No category</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </Select>
                        <Input
                          type="number"
                          min={0}
                          max={500000}
                          step={50}
                          value={m.estimatedXp}
                          onChange={(e) => patchDraft({ milestones: draft.milestones.map((x, xi) => (xi === i ? { ...x, estimatedXp: e.target.value } : x)) })}
                          aria-label={`Milestone ${i + 1} estimated XP`}
                          className="h-9 text-right text-xs tabular-nums"
                          required
                        />
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Remove milestone ${i + 1}`}
                          onClick={() => patchDraft({ milestones: draft.milestones.filter((_, xi) => xi !== i) })}
                          className="text-danger"
                        >
                          <Trash2 />
                        </Button>
                      </div>
                      <Textarea
                        value={m.description}
                        onChange={(e) => patchDraft({ milestones: draft.milestones.map((x, xi) => (xi === i ? { ...x, description: e.target.value } : x)) })}
                        placeholder="What happened and why does it matter? (5–800 characters)"
                        aria-label={`Milestone ${i + 1} description`}
                        className="mt-2 min-h-16 py-2 text-xs"
                        maxLength={800}
                        required
                      />
                    </div>
                  ))}
                  {draft.milestones.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line-strong px-3 py-4 text-center text-xs text-muted">No milestones yet. Add at least one so the profile has an estimated score.</p>
                  ) : null}
                </div>
                <p className="mt-2.5 text-right text-xs text-muted">
                  Headline estimate: <span className="font-display text-base font-bold tabular-nums text-foreground">~{formatNumber(draftSum)} XP</span>
                </p>
              </section>

              {/* Sources */}
              <section className="rounded-2xl border border-border bg-elevated/25 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold">Sources ({draft.sources.length})</h3>
                  <Button type="button" size="sm" variant="secondary" onClick={() => patchDraft({ sources: [...draft.sources, { title: "", url: "", publisher: "", publishedLabel: "" }] })}>
                    <Plus /> Add source
                  </Button>
                </div>
                <div className="mt-3 flex flex-col gap-2.5">
                  {draft.sources.map((s, i) => (
                    <div key={i} className="rounded-xl border border-border bg-card p-3">
                      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                        <Input
                          value={s.title}
                          onChange={(e) => patchDraft({ sources: draft.sources.map((x, xi) => (xi === i ? { ...x, title: e.target.value } : x)) })}
                          placeholder="Source title"
                          aria-label={`Source ${i + 1} title`}
                          className="h-9 text-[13px]"
                          required
                        />
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Remove source ${i + 1}`}
                          onClick={() => patchDraft({ sources: draft.sources.filter((_, xi) => xi !== i) })}
                          className="text-danger"
                        >
                          <Trash2 />
                        </Button>
                      </div>
                      <Input
                        type="url"
                        value={s.url}
                        onChange={(e) => patchDraft({ sources: draft.sources.map((x, xi) => (xi === i ? { ...x, url: e.target.value } : x)) })}
                        placeholder="https://…"
                        aria-label={`Source ${i + 1} URL`}
                        className="mt-2 h-9 text-xs"
                        required
                      />
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <Input
                          value={s.publisher}
                          onChange={(e) => patchDraft({ sources: draft.sources.map((x, xi) => (xi === i ? { ...x, publisher: e.target.value } : x)) })}
                          placeholder="Publisher (e.g. Nobel Prize, BBC)"
                          aria-label={`Source ${i + 1} publisher`}
                          className="h-9 text-xs"
                        />
                        <Input
                          value={s.publishedLabel}
                          onChange={(e) => patchDraft({ sources: draft.sources.map((x, xi) => (xi === i ? { ...x, publishedLabel: e.target.value } : x)) })}
                          placeholder="Published (e.g. Oct 2021)"
                          aria-label={`Source ${i + 1} published label`}
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>
                  ))}
                  {draft.sources.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line-strong px-3 py-3 text-center text-xs text-muted">Please cite at least one public source.</p>
                  ) : null}
                </div>
              </section>

              {/* Skills */}
              <section className="rounded-2xl border border-border bg-elevated/25 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold">Curated skill estimates ({draft.skills.length})</h3>
                  <Button type="button" size="sm" variant="secondary" onClick={() => patchDraft({ skills: [...draft.skills, { name: "", level: "15" }] })}>
                    <Plus /> Add skill
                  </Button>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {draft.skills.map((s, i) => (
                    <div key={i} className="flex items-center gap-2 rounded-xl border border-border bg-card p-2">
                      <Input
                        value={s.name}
                        onChange={(e) => patchDraft({ skills: draft.skills.map((x, xi) => (xi === i ? { ...x, name: e.target.value } : x)) })}
                        placeholder="Skill name"
                        aria-label={`Skill ${i + 1} name`}
                        className="h-8 min-w-0 flex-1 px-2 text-xs"
                      />
                      <Input
                        type="number"
                        min={1}
                        max={20}
                        value={s.level}
                        onChange={(e) => patchDraft({ skills: draft.skills.map((x, xi) => (xi === i ? { ...x, level: e.target.value } : x)) })}
                        aria-label={`Skill ${i + 1} level (1-20)`}
                        className="h-8 w-16 px-2 text-right text-xs tabular-nums"
                      />
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Remove skill ${i + 1}`}
                        onClick={() => patchDraft({ skills: draft.skills.filter((_, xi) => xi !== i) })}
                        className="text-danger"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-faint">Levels 1–20, shown as curated estimates — never as assessed skill XP.</p>
              </section>

              {formError ? <p className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{formError}</p> : null}

              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setDraft(null)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <Loader2 className="animate-spin" /> : <Save />} {draft.id ? "Save profile" : "Create profile"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>
      <p className="sr-only" aria-live="polite">
        {draft ? `Editing ${draftLabel}` : ""}
      </p>
    </div>
  );
}
