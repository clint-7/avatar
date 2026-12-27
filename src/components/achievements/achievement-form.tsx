"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Award,
  CheckCircle2,
  FileUp,
  Info,
  Link2,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import type { AchievementType, Category, Skill } from "@/lib/types";
import type { AssessmentScores, XpWeights } from "@/lib/xp";
import { SCORE_DIMENSIONS, calculateXp, dayKey, weightedScore } from "@/lib/xp";
import {
  ALLOWED_EVIDENCE_EXTENSIONS,
  EVIDENCE_MAX_BYTES,
  EVIDENCE_MAX_FILES,
  EVIDENCE_MAX_LINKS,
  MAX_DESCRIPTION_LENGTH,
  MAX_SKILLS_PER_ACHIEVEMENT,
  MAX_TITLE_LENGTH,
} from "@/lib/constants";
import { apiRequest, ApiClientError, errorMessage } from "@/lib/client";
import { cn, formatBytes, formatNumber } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { CategoryIcon } from "@/components/category-icon";

interface LinkDraft {
  url: string;
  label: string;
}

export function AchievementForm({
  categories,
  types,
  skills,
  weights,
}: {
  categories: Category[];
  types: AchievementType[];
  skills: Skill[];
  weights: XpWeights;
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement | null>(null);

  const [categoryId, setCategoryId] = useState("");
  const [typeId, setTypeId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [completionDate, setCompletionDate] = useState(() => dayKey());
  const [skillIds, setSkillIds] = useState<string[]>([]);
  const [isProject, setIsProject] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [links, setLinks] = useState<LinkDraft[]>([]);
  const [linkDraft, setLinkDraft] = useState<LinkDraft>({ url: "", label: "" });
  const [scores, setScores] = useState<AssessmentScores>({
    difficulty: 60,
    impact: 60,
    consistency: 60,
    originality: 60,
    evidence_quality: 60,
  });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const category = categories.find((c) => c.id === categoryId) ?? null;
  const categoryTypes = useMemo(() => types.filter((t) => t.categoryId === categoryId), [types, categoryId]);
  const selectedType = categoryTypes.find((t) => t.id === typeId) ?? null;
  const baseXp = selectedType?.baseXp ?? 0;

  const selfScore = weightedScore(scores, weights);
  const estimatedXp = calculateXp(baseXp, selfScore);

  function pickCategory(id: string) {
    setCategoryId(id);
    const first = types.find((t) => t.categoryId === id);
    setTypeId(first ? first.id : "");
  }

  function toggleSkill(id: string) {
    setSkillIds((list) => {
      if (list.includes(id)) return list.filter((s) => s !== id);
      if (list.length >= MAX_SKILLS_PER_ACHIEVEMENT) {
        toast.info(`Tag up to ${MAX_SKILLS_PER_ACHIEVEMENT} skills per achievement.`);
        return list;
      }
      return [...list, id];
    });
  }

  function addFiles(list: FileList | null) {
    if (!list) return;
    const incoming = Array.from(list);
    const next = [...files];
    for (const file of incoming) {
      const ext = `.${(file.name.split(".").pop() ?? "").toLowerCase()}`;
      if (!ALLOWED_EVIDENCE_EXTENSIONS.includes(ext)) {
        toast.error(`${file.name}: only PDF, JPG, PNG or WebP files are accepted.`);
        continue;
      }
      if (file.size === 0) {
        toast.error(`${file.name} is empty.`);
        continue;
      }
      if (file.size > EVIDENCE_MAX_BYTES) {
        toast.error(`${file.name} is ${formatBytes(file.size)} — the limit is 10 MB.`);
        continue;
      }
      if (next.length >= EVIDENCE_MAX_FILES) {
        toast.info(`You can attach up to ${EVIDENCE_MAX_FILES} files.`);
        break;
      }
      if (next.some((f) => f.name === file.name && f.size === file.size)) continue;
      next.push(file);
    }
    setFiles(next);
    if (fileInput.current) fileInput.current.value = "";
  }

  function addLink() {
    const url = linkDraft.url.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) {
      toast.error("Links must start with http:// or https://");
      return;
    }
    if (links.length >= EVIDENCE_MAX_LINKS) {
      toast.info(`Up to ${EVIDENCE_MAX_LINKS} links are allowed.`);
      return;
    }
    setLinks([...links, { url, label: linkDraft.label.trim() }]);
    setLinkDraft({ url: "", label: "" });
  }

  function validate(): boolean {
    const next: Record<string, string[]> = {};
    if (title.trim().length < 5) next.title = ["Give your achievement a clear title (at least 5 characters)"];
    if (!categoryId) next.categoryId = ["Choose a category"];
    if (!typeId) next.achievementTypeId = ["Choose an achievement type"];
    if (description.trim().length < 40) next.description = ["Describe what you did, how you did it and the outcome (at least 40 characters)"];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(completionDate)) next.completionDate = ["Pick the date you completed this"];
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setFormError(null);
    if (!validate()) {
      toast.error("Please fix the highlighted fields.");
      return;
    }
    setBusy(true);
    try {
      // Create once; if uploads fail afterwards we resume from the created achievement.
      let id = createdId;
      if (!id) {
        const created = await apiRequest<{ id: string }>("/api/achievements", {
          body: {
            title: title.trim(),
            categoryId,
            achievementTypeId: typeId,
            description: description.trim(),
            completionDate,
            skillIds,
            isProject,
            links,
          },
        });
        id = created.id;
        setCreatedId(id);
      }

      let failed = 0;
      for (let i = 0; i < files.length; i++) {
        setUploading(files.length > 1 ? `Uploading file ${i + 1} of ${files.length}…` : "Uploading evidence…");
        try {
          const form = new FormData();
          form.append("file", files[i]);
          await apiRequest(`/api/achievements/${id}/evidence`, { formData: form });
        } catch (error) {
          failed += 1;
          toast.error(`${files[i].name}: ${errorMessage(error)}`);
        }
      }
      setUploading(null);

      if (failed > 0) {
        toast.warning("Achievement submitted, but some files failed to upload. Add them from the achievement page.");
      } else {
        toast.success("Submitted for review! A human reviewer will assess your evidence.");
      }
      router.push(`/achievements/${id}`);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrors(error.fieldErrors);
        setFormError(error.message);
      } else {
        setFormError(errorMessage(error));
      }
      setBusy(false);
      setUploading(null);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_330px]" noValidate>
      <div className="flex min-w-0 flex-col gap-6">
        {formError ? <Alert tone="danger">{formError}</Alert> : null}

        {/* 1. Category */}
        <Card>
          <CardHeader>
            <CardTitle>1 · What kind of achievement is this?</CardTitle>
            <p className="text-sm text-muted">Pick the category that best fits. It sets the base XP pool and who reviews it.</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {categories.map((c) => {
                const active = categoryId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => pickCategory(c.id)}
                    aria-pressed={active}
                    className={cn(
                      "flex cursor-pointer flex-col items-start gap-2 rounded-xl border p-3 text-left transition-all",
                      active ? "border-primary/60 bg-primary-soft shadow-[0_0_0_1px_rgba(139,92,246,0.25)]" : "border-border bg-elevated/40 hover:border-line-strong",
                    )}
                  >
                    <span className="grid size-8 place-items-center rounded-lg" style={{ backgroundColor: `${c.color}1f`, color: c.color }}>
                      <CategoryIcon icon={c.icon} />
                    </span>
                    <span className="text-[13px] font-semibold leading-tight">{c.name}</span>
                  </button>
                );
              })}
            </div>
            <FieldError>{errors.categoryId?.[0]}</FieldError>
            {category ? <p className="text-xs leading-relaxed text-muted">{category.description}</p> : null}

            <div>
              <Label htmlFor="type">Achievement type</Label>
              <Select id="type" value={typeId} onChange={(e) => setTypeId(e.target.value)} disabled={!categoryId}>
                {!categoryId ? <option value="">Choose a category first</option> : null}
                {categoryTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {formatNumber(t.baseXp)} base XP
                  </option>
                ))}
              </Select>
              <FieldError>{errors.achievementTypeId?.[0]}</FieldError>
              {selectedType ? (
                <FieldHint>
                  {selectedType.description} Base XP is {formatNumber(selectedType.baseXp)}; final XP = base × reviewer score ÷ 100.
                </FieldHint>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* 2. Details */}
        <Card>
          <CardHeader>
            <CardTitle>2 · Describe what you actually did</CardTitle>
            <p className="text-sm text-muted">Be specific and honest. Reviewers reward concrete outcomes and verifiable evidence.</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div>
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Shipped my first production web app to 500 users"
                maxLength={MAX_TITLE_LENGTH}
                aria-invalid={Boolean(errors.title?.length)}
              />
              <div className="flex justify-between">
                <FieldError>{errors.title?.[0]}</FieldError>
                <FieldHint>
                  {title.length}/{MAX_TITLE_LENGTH}
                </FieldHint>
              </div>
            </div>
            <div>
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What was the goal? What did you personally do? What was the measurable outcome? What obstacles did you overcome?"
                maxLength={MAX_DESCRIPTION_LENGTH}
                className="min-h-36"
                aria-invalid={Boolean(errors.description?.length)}
              />
              <div className="flex justify-between">
                <FieldError>{errors.description?.[0]}</FieldError>
                <FieldHint>
                  {description.length}/{MAX_DESCRIPTION_LENGTH} · at least 40 characters
                </FieldHint>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="completionDate">Completion date</Label>
                <Input
                  id="completionDate"
                  type="date"
                  value={completionDate}
                  max={dayKey()}
                  onChange={(e) => setCompletionDate(e.target.value)}
                  aria-invalid={Boolean(errors.completionDate?.length)}
                />
                <FieldError>{errors.completionDate?.[0]}</FieldError>
              </div>
              <div className="flex flex-col justify-center rounded-xl border border-border bg-elevated/40 px-4 py-3">
                <label htmlFor="isProject" className="flex cursor-pointer items-center justify-between gap-3">
                  <span>
                    <span className="flex items-center gap-1.5 text-sm font-semibold">
                      <Sparkles className="size-3.5 text-[#c4b5fd]" /> This is a Project
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">Featured on your profile once approved.</span>
                  </span>
                  <Switch id="isProject" checked={isProject} onCheckedChange={setIsProject} />
                </label>
              </div>
            </div>
            <div>
              <div className="mb-2 flex items-baseline justify-between">
                <Label className="mb-0">Skills demonstrated</Label>
                <span className="text-xs text-faint">
                  {skillIds.length}/{MAX_SKILLS_PER_ACHIEVEMENT}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {skills.map((s) => {
                  const active = skillIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleSkill(s.id)}
                      aria-pressed={active}
                      className={cn(
                        "cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-all",
                        active ? "border-primary/60 bg-primary-soft text-foreground" : "border-border bg-elevated/50 text-muted hover:text-foreground",
                      )}
                    >
                      <span className="mr-1.5 inline-block size-1.5 rounded-full align-middle" style={{ backgroundColor: s.color }} />
                      {s.name}
                    </button>
                  );
                })}
              </div>
              <FieldHint>Tagged skills gain skill XP when this achievement is approved.</FieldHint>
            </div>
          </CardContent>
        </Card>

        {/* 3. Evidence */}
        <Card>
          <CardHeader>
            <CardTitle>3 · Attach private evidence</CardTitle>
            <p className="text-sm text-muted">
              Add proof a reviewer can check. Evidence stays private — only you and reviewers can open it through short-lived signed links.
            </p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div>
              <input
                ref={fileInput}
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => addFiles(e.target.files)}
              />
              <Button type="button" variant="secondary" onClick={() => fileInput.current?.click()} disabled={files.length >= EVIDENCE_MAX_FILES || busy}>
                <FileUp /> Choose files
              </Button>
              <FieldHint>
                PDF, JPG, PNG or WebP · up to 10 MB each · max {EVIDENCE_MAX_FILES} files. Files are validated by content (magic bytes), not just extension.
              </FieldHint>
              {files.length > 0 ? (
                <ul className="mt-3 flex flex-col gap-2">
                  {files.map((file, i) => (
                    <li key={`${file.name}-${file.size}-${i}`} className="flex items-center gap-2 rounded-xl border border-border bg-elevated/50 px-3 py-2 text-sm">
                      <FileUp className="size-4 shrink-0 text-muted" />
                      <span className="min-w-0 flex-1 truncate">{file.name}</span>
                      <span className="shrink-0 text-xs text-faint">{formatBytes(file.size)}</span>
                      <button
                        type="button"
                        onClick={() => setFiles(files.filter((_, idx) => idx !== i))}
                        className="cursor-pointer rounded-lg p-1 text-faint hover:bg-background hover:text-danger"
                        aria-label={`Remove ${file.name}`}
                        disabled={busy}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div className="border-t border-border pt-4">
              <div className="mb-2 flex items-baseline justify-between">
                <Label className="mb-0">Evidence links</Label>
                <span className="text-xs text-faint">
                  {links.length}/{EVIDENCE_MAX_LINKS}
                </span>
              </div>
              {links.length > 0 ? (
                <ul className="mb-3 flex flex-col gap-2">
                  {links.map((l, i) => (
                    <li key={`${l.url}-${i}`} className="flex items-center gap-2 rounded-xl border border-border bg-elevated/50 px-3 py-2 text-sm">
                      <Link2 className="size-4 shrink-0 text-muted" />
                      <span className="min-w-0 flex-1 truncate">
                        {l.label ? <span className="font-medium">{l.label} · </span> : null}
                        <span className="text-muted">{l.url}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setLinks(links.filter((_, idx) => idx !== i))}
                        className="cursor-pointer rounded-lg p-1 text-faint hover:bg-background hover:text-danger"
                        aria-label="Remove link"
                        disabled={busy}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
                <div>
                  <Label htmlFor="link-url">URL</Label>
                  <Input
                    id="link-url"
                    type="url"
                    placeholder="https://github.com/you/project"
                    value={linkDraft.url}
                    onChange={(e) => setLinkDraft({ ...linkDraft, url: e.target.value })}
                    maxLength={600}
                    disabled={busy}
                  />
                </div>
                <div>
                  <Label htmlFor="link-label">Label (optional)</Label>
                  <Input
                    id="link-label"
                    placeholder="GitHub repo"
                    value={linkDraft.label}
                    onChange={(e) => setLinkDraft({ ...linkDraft, label: e.target.value })}
                    maxLength={80}
                    disabled={busy}
                  />
                </div>
                <Button type="button" variant="secondary" onClick={addLink} disabled={!linkDraft.url.trim() || links.length >= EVIDENCE_MAX_LINKS || busy}>
                  <Plus /> Add link
                </Button>
              </div>
              <FieldHint>Only public http(s) links — never link to files containing sensitive personal data.</FieldHint>
            </div>
          </CardContent>
        </Card>

        {/* 4. Self estimate */}
        <Card>
          <CardHeader>
            <CardTitle>4 · Your honest self-estimate</CardTitle>
            <p className="text-sm text-muted">
              Optional and non-binding. Reviewers see your estimate only after scoring independently — it is not saved as a review.
            </p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {SCORE_DIMENSIONS.map((dim) => (
              <div key={dim.key}>
                <div className="mb-1 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">
                      {dim.label} <span className="ml-1 text-xs font-normal text-faint">weight {weights[dim.key]}%</span>
                    </p>
                    <p className="text-xs text-muted">{dim.blurb}</p>
                  </div>
                  <span className="w-10 shrink-0 text-right font-display text-lg font-bold tabular-nums">{Math.round(scores[dim.key])}</span>
                </div>
                <Slider
                  value={scores[dim.key]}
                  onValueChange={(v) => setScores({ ...scores, [dim.key]: v })}
                  ariaLabel={`${dim.label} self-estimate`}
                  disabled={busy}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Sticky preview */}
      <aside className="flex flex-col gap-5 lg:sticky lg:top-24 lg:self-start">
        <Card className="relative overflow-hidden p-5">
          <div className="pointer-events-none absolute -right-14 -top-14 size-44 rounded-full bg-primary/25 blur-3xl" />
          <div className="relative">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#c4b5fd]">Live preview</p>
            <div className="mt-3 flex items-center gap-2">
              {category ? (
                <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: `${category.color}1f`, color: category.color }}>
                  <CategoryIcon icon={category.icon} className="size-3" /> {category.name}
                </span>
              ) : (
                <span className="text-xs text-faint">No category selected</span>
              )}
              {isProject ? <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-[#c4b5fd]">Project</span> : null}
            </div>
            <h2 className={cn("mt-3 font-display text-lg font-bold leading-snug", !title && "text-faint")}>{title || "Your achievement title"}</h2>
            <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted">
              {description || "Your description will appear here. Strong descriptions explain the goal, your actions, the outcome and the hurdles."}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border bg-elevated/50 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Base XP</p>
                <p className="mt-0.5 font-display text-xl font-bold tabular-nums">{formatNumber(baseXp)}</p>
              </div>
              <div className="rounded-xl border border-border bg-elevated/50 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Self-est. score</p>
                <p className="mt-0.5 font-display text-xl font-bold tabular-nums">{selfScore.toFixed(1)}</p>
              </div>
            </div>
            <div className="mt-3 rounded-xl border border-primary/30 bg-primary-soft p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#c4b5fd]">Potential XP if approved</p>
              <p className="mt-1 font-display text-3xl font-bold tracking-tight">{formatNumber(estimatedXp)}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                {formatNumber(baseXp)} base × {selfScore.toFixed(1)} ÷ 100. Your self-estimate is a preview only — the official score is set by a human
                reviewer using the same weighted formula.
              </p>
            </div>
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-[11px] text-faint">
                <span>Evidence completeness</span>
                <span>
                  {files.length + links.length} item{files.length + links.length === 1 ? "" : "s"}
                </span>
              </div>
              <Progress value={Math.min(100, ((files.length + links.length) / 2) * 100)} className="h-1.5" />
            </div>
          </div>
        </Card>

        <Alert tone="info" title="What happens after you submit">
          <ol className="mt-1 flex list-decimal flex-col gap-1 pl-4">
            <li>An AI pre-assessment flags risks and missing evidence for reviewers.</li>
            <li>A human reviewer opens your private evidence and scores five dimensions.</li>
            <li>If approved, XP and skill XP land in your ledger instantly. If not, you get feedback.</li>
          </ol>
        </Alert>

        <div className="flex items-center gap-2 rounded-xl border border-border bg-elevated/40 px-4 py-3 text-xs text-muted">
          <Award className="size-4 shrink-0 text-[#c4b5fd]" />
          <span>No XP is awarded until approval. You can edit evidence while the status is “Submitted”.</span>
        </div>

        <Button type="submit" size="lg" disabled={busy} className="w-full">
          {busy ? <Loader2 className="animate-spin" /> : uploading ? <FileUp /> : <Send />}
          {uploading ?? (busy ? "Submitting…" : "Submit for review")}
        </Button>
        {createdId ? (
          <p className="text-center text-xs text-muted">
            Achievement created. If uploads keep failing,{" "}
            <Link href={`/achievements/${createdId}`} className="font-semibold text-[#c4b5fd] underline">
              open it
            </Link>{" "}
            to finish adding evidence.
          </p>
        ) : (
          <p className="flex items-center justify-center gap-1.5 text-center text-xs text-faint">
            <CheckCircle2 className="size-3.5" /> Submissions are final once a reviewer starts.
          </p>
        )}
        <div className="flex items-start gap-2 text-[11px] leading-relaxed text-faint">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          Submitting false or fabricated evidence can lead to rejection, removal or account suspension.
        </div>
        <div className="flex items-start gap-2 text-[11px] leading-relaxed text-faint">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          Duplicate submissions for the same achievement are blocked automatically.
        </div>
      </aside>
    </form>
  );
}
