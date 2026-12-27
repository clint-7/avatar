"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpenCheck, Check, Layers, ListChecks, Loader2, Plus, Save, Tag } from "lucide-react";
import { toast } from "sonner";
import type { AchievementType, Category, Mission, MissionKind, Skill } from "@/lib/types";
import { SKILL_BRANCHES } from "@/lib/skills";
import { cn, formatNumber } from "@/lib/utils";
import { ApiClientError, apiRequest, errorMessage } from "@/lib/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { CategoryIcon } from "@/components/category-icon";

type Tab = "types" | "categories" | "skills" | "missions";

const TABS: { key: Tab; label: string; icon: React.ElementType; count: (p: TaxonomyProps) => number }[] = [
  { key: "types", label: "Achievement types", icon: BookOpenCheck, count: (p) => p.types.length },
  { key: "categories", label: "Categories", icon: Tag, count: (p) => p.categories.length },
  { key: "skills", label: "Skills", icon: Layers, count: (p) => p.skills.length },
  { key: "missions", label: "Missions", icon: ListChecks, count: (p) => p.missions.length },
];

export interface TaxonomyProps {
  categories: Category[];
  types: AchievementType[];
  skills: Skill[];
  missions: Mission[];
}

function firstError(error: unknown): string {
  if (error instanceof ApiClientError) return Object.values(error.fieldErrors)[0]?.[0] ?? error.message;
  return errorMessage(error);
}

export function TaxonomyManager(props: TaxonomyProps) {
  const [tab, setTab] = useState<Tab>("types");
  const counts = { types: props.types.length, categories: props.categories.length, skills: props.skills.length, missions: props.missions.length };

  return (
    <div className="flex flex-col gap-5">
      <div className="scrollbar-none flex gap-1.5 overflow-x-auto border-b border-border pb-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              aria-current={tab === t.key ? "page" : undefined}
              className={cn(
                "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors",
                tab === t.key ? "bg-primary-soft text-foreground" : "text-muted hover:bg-elevated/60 hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" /> {t.label}
              <span className="ml-0.5 rounded-full bg-elevated px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-faint">{counts[t.key]}</span>
            </button>
          );
        })}
      </div>

      {tab === "types" ? <TypesPanel categories={props.categories} types={props.types} /> : null}
      {tab === "categories" ? <CategoriesPanel categories={props.categories} /> : null}
      {tab === "skills" ? <SkillsPanel skills={props.skills} /> : null}
      {tab === "missions" ? <MissionsPanel missions={props.missions} /> : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Achievement types                                                          */
/* -------------------------------------------------------------------------- */

function TypesPanel({ categories, types }: { categories: Category[]; types: AchievementType[] }) {
  const router = useRouter();
  const [items, setItems] = useState(types);
  const [syncedTypes, setSyncedTypes] = useState(types);
  if (syncedTypes !== types) {
    setSyncedTypes(types);
    setItems(types);
  }
  const [filter, setFilter] = useState("all");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [draft, setDraft] = useState({ categoryId: categories[0]?.id ?? "", name: "", baseXp: "150", description: "" });

  const original = useMemo(() => new Map(types.map((t) => [t.id, t])), [types]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const visible = filter === "all" ? items : items.filter((t) => t.categoryId === filter);

  function patch(id: string, changes: Partial<AchievementType>) {
    setItems((list) => list.map((t) => (t.id === id ? { ...t, ...changes } : t)));
  }

  async function save(t: AchievementType) {
    if (savingId) return;
    setSavingId(t.id);
    try {
      await apiRequest(`/api/admin/achievement-types/${t.id}`, {
        method: "PATCH",
        body: { name: t.name, description: t.description, baseXp: Math.round(t.baseXp), active: t.active },
      });
      toast.success(`Saved “${t.name}”. Base XP updates apply to new submissions only.`);
      router.refresh();
    } catch (error) {
      toast.error(firstError(error));
    } finally {
      setSavingId(null);
    }
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (adding) return;
    setAdding(true);
    try {
      await apiRequest("/api/admin/achievement-types", {
        body: { categoryId: draft.categoryId, name: draft.name.trim(), baseXp: Math.round(Number(draft.baseXp)), description: draft.description.trim() },
      });
      toast.success(`Added achievement type “${draft.name.trim()}”.`);
      setDraft({ categoryId: draft.categoryId, name: "", baseXp: "150", description: "" });
      setShowAdd(false);
      router.refresh();
    } catch (error) {
      toast.error(firstError(error));
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="type-filter" className="mb-0 text-xs text-muted">
            Category
          </Label>
          <Select id="type-filter" value={filter} onChange={(e) => setFilter(e.target.value)} className="h-9 w-48 text-xs">
            <option value="all">All categories ({items.length})</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({items.filter((t) => t.categoryId === c.id).length})
              </option>
            ))}
          </Select>
        </div>
        <Button type="button" size="sm" variant={showAdd ? "ghost" : "secondary"} onClick={() => setShowAdd((v) => !v)}>
          {showAdd ? "Close" : <><Plus /> New achievement type</>}
        </Button>
      </div>

      {showAdd ? (
        <form onSubmit={add} className="card-surface grid gap-3 rounded-2xl p-4 sm:grid-cols-[180px_minmax(0,1fr)_120px_auto] sm:items-end">
          <div>
            <Label htmlFor="new-type-cat">Category</Label>
            <Select id="new-type-cat" value={draft.categoryId} onChange={(e) => setDraft((d) => ({ ...d, categoryId: e.target.value }))} required>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="new-type-name">Name</Label>
            <Input id="new-type-name" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} placeholder="e.g. Open-source release" minLength={2} maxLength={80} required />
            <Input
              value={draft.description}
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              placeholder="Short description shown when members pick this type (optional)"
              maxLength={300}
              className="mt-2 h-9 text-xs"
              aria-label="New type description"
            />
          </div>
          <div>
            <Label htmlFor="new-type-xp">Base XP</Label>
            <Input
              id="new-type-xp"
              type="number"
              min={10}
              max={10000}
              step={10}
              value={draft.baseXp}
              onChange={(e) => setDraft((d) => ({ ...d, baseXp: e.target.value }))}
              required
              className="tabular-nums"
            />
          </div>
          <Button type="submit" disabled={adding}>
            {adding ? <Loader2 className="animate-spin" /> : <Plus />} Add type
          </Button>
        </form>
      ) : null}

      <div className="card-surface overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-[11px] font-bold uppercase tracking-wider text-faint">
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 w-28">Base XP</th>
                <th className="px-4 py-3 w-24 text-center">Active</th>
                <th className="px-4 py-3 w-28 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((t) => {
                const orig = original.get(t.id);
                const cat = catMap.get(t.categoryId);
                const dirty = Boolean(orig && (orig.name !== t.name || orig.description !== t.description || orig.baseXp !== Math.round(t.baseXp) || orig.active !== t.active));
                return (
                  <tr key={t.id} className={cn(!t.active && "bg-elevated/30 opacity-75")}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {cat ? (
                          <span className="grid size-7 shrink-0 place-items-center rounded-lg" style={{ backgroundColor: `${cat.color}1a`, color: cat.color }}>
                            <CategoryIcon icon={cat.icon} className="size-3.5" />
                          </span>
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <Input value={t.name} onChange={(e) => patch(t.id, { name: e.target.value })} className="h-8 max-w-xs px-2.5 text-[13px] font-semibold" aria-label="Type name" />
                          <Input
                            value={t.description}
                            onChange={(e) => patch(t.id, { description: e.target.value })}
                            placeholder="No description"
                            className="mt-1.5 h-7 max-w-lg px-2.5 text-[11px] text-muted"
                            aria-label="Type description"
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Input
                        type="number"
                        min={10}
                        max={10000}
                        step={10}
                        value={t.baseXp}
                        onChange={(e) => patch(t.id, { baseXp: e.target.value === "" ? 0 : Number(e.target.value) })}
                        className="h-8 px-2.5 text-right text-xs tabular-nums"
                        aria-label={`Base XP for ${t.name}`}
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Switch checked={t.active} onCheckedChange={(v) => patch(t.id, { active: v })} aria-label={`${t.name} active`} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button type="button" size="sm" variant={dirty ? "default" : "secondary"} disabled={!dirty || savingId !== null} onClick={() => void save(t)}>
                        {savingId === t.id ? <Loader2 className="animate-spin" /> : dirty ? <Save /> : <Check />} {dirty ? "Save" : "Saved"}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {visible.length === 0 ? <p className="px-4 py-10 text-center text-sm text-muted">No achievement types in this category yet.</p> : null}
      </div>
      <p className="text-xs leading-relaxed text-faint">
        Base XP is the pool multiplied by the weighted reviewer score ÷ 100. Editing a type never changes XP already written to the ledger; it applies to newly
        submitted achievements. Deactivating hides a type from the submission form without removing history.
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Categories                                                                 */
/* -------------------------------------------------------------------------- */

function CategoriesPanel({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [items, setItems] = useState(categories);
  const [syncedCategories, setSyncedCategories] = useState(categories);
  if (syncedCategories !== categories) {
    setSyncedCategories(categories);
    setItems(categories);
  }
  const [savingId, setSavingId] = useState<string | null>(null);

  const original = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  function patch(id: string, changes: Partial<Category>) {
    setItems((list) => list.map((c) => (c.id === id ? { ...c, ...changes } : c)));
  }

  async function save(c: Category) {
    if (savingId) return;
    setSavingId(c.id);
    try {
      await apiRequest(`/api/admin/categories/${c.id}`, {
        method: "PATCH",
        body: { name: c.name, description: c.description, color: c.color, icon: c.icon, active: c.active, sortOrder: Math.round(c.sortOrder) },
      });
      toast.success(`Saved category “${c.name}”.`);
      router.refresh();
    } catch (error) {
      toast.error(firstError(error));
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {items.map((c) => {
        const orig = original.get(c.id);
        const dirty = Boolean(
          orig && (orig.name !== c.name || orig.description !== c.description || orig.color !== c.color || orig.icon !== c.icon || orig.active !== c.active || Math.round(orig.sortOrder) !== Math.round(c.sortOrder)),
        );
        return (
          <div key={c.id} className={cn("card-surface rounded-2xl p-4", !c.active && "opacity-75")}>
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${c.color}1f`, color: c.color }}>
                <CategoryIcon icon={c.icon} className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <Input value={c.name} onChange={(e) => patch(c.id, { name: e.target.value })} className="h-9 px-2.5 font-display text-sm font-bold" aria-label="Category name" />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-faint">Active</span>
                <Switch checked={c.active} onCheckedChange={(v) => patch(c.id, { active: v })} aria-label={`${c.name} active`} />
              </div>
            </div>

            <Textarea
              value={c.description}
              onChange={(e) => patch(c.id, { description: e.target.value })}
              className="mt-3 min-h-16 px-2.5 py-2 text-xs leading-relaxed"
              aria-label="Category description"
              maxLength={300}
            />

            <div className="mt-3 grid grid-cols-[auto_auto_88px_minmax(0,1fr)] items-end gap-2">
              <div>
                <Label htmlFor={`color-${c.id}`} className="text-[11px] text-muted">
                  Color
                </Label>
                <div className="flex items-center gap-1.5">
                  <input
                    id={`color-${c.id}`}
                    type="color"
                    value={c.color}
                    onChange={(e) => patch(c.id, { color: e.target.value })}
                    className="h-9 w-9 cursor-pointer rounded-lg border border-border bg-transparent p-0.5"
                    aria-label="Pick color"
                  />
                  <Input value={c.color} onChange={(e) => patch(c.id, { color: e.target.value })} className="h-9 w-24 px-2 font-mono text-[11px]" aria-label="Hex color" />
                </div>
              </div>
              <div>
                <Label htmlFor={`icon-${c.id}`} className="text-[11px] text-muted">
                  Icon key
                </Label>
                <Input id={`icon-${c.id}`} value={c.icon} onChange={(e) => patch(c.id, { icon: e.target.value })} className="h-9 w-28 px-2 text-xs" maxLength={40} />
              </div>
              <div>
                <Label htmlFor={`order-${c.id}`} className="text-[11px] text-muted">
                  Order
                </Label>
                <Input
                  id={`order-${c.id}`}
                  type="number"
                  min={0}
                  max={999}
                  value={c.sortOrder}
                  onChange={(e) => patch(c.id, { sortOrder: e.target.value === "" ? 0 : Number(e.target.value) })}
                  className="h-9 px-2 text-right text-xs tabular-nums"
                />
              </div>
              <div className="flex justify-end">
                <Button type="button" size="sm" variant={dirty ? "default" : "secondary"} disabled={!dirty || savingId !== null} onClick={() => void save(c)}>
                  {savingId === c.id ? <Loader2 className="animate-spin" /> : dirty ? <Save /> : <Check />} {dirty ? "Save" : "Saved"}
                </Button>
              </div>
            </div>
          </div>
        );
      })}
      <p className="text-xs leading-relaxed text-faint lg:col-span-2">
        The eight categories are fixed in number (the brand promises eight arenas) and cannot be deleted. Icon keys map to the built-in icon set
        (code, flask, palette, dumbbell, globe, briefcase, book, users…). Changes take effect across onboarding, submission and profiles immediately.
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Skills                                                                     */
/* -------------------------------------------------------------------------- */

const BRANCH_OPTIONS = [...SKILL_BRANCHES.map((b) => ({ id: b.id, label: b.label })), { id: "general", label: "General" }];

function SkillsPanel({ skills }: { skills: Skill[] }) {
  const router = useRouter();
  const [items, setItems] = useState(skills);
  const [syncedSkills, setSyncedSkills] = useState(skills);
  if (syncedSkills !== skills) {
    setSyncedSkills(skills);
    setItems(skills);
  }
  const [savingId, setSavingId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: "", branch: "general", color: "#a78bfa", description: "", sortOrder: "0" });

  const original = useMemo(() => new Map(skills.map((s) => [s.id, s])), [skills]);

  function patch(id: string, changes: Partial<Skill>) {
    setItems((list) => list.map((s) => (s.id === id ? { ...s, ...changes } : s)));
  }

  async function save(s: Skill) {
    if (savingId) return;
    setSavingId(s.id);
    try {
      await apiRequest("/api/admin/skills", {
        body: { id: s.id, name: s.name, description: s.description, color: s.color, branch: s.branch, active: s.active, sortOrder: Math.round(s.sortOrder) },
      });
      toast.success(`Saved skill “${s.name}”.`);
      router.refresh();
    } catch (error) {
      toast.error(firstError(error));
    } finally {
      setSavingId(null);
    }
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (adding) return;
    setAdding(true);
    try {
      const result = await apiRequest<{ id: string }>("/api/admin/skills", {
        body: {
          name: draft.name.trim(),
          branch: draft.branch,
          color: draft.color,
          description: draft.description.trim(),
          sortOrder: Number(draft.sortOrder) || 0,
          active: true,
        },
      });
      toast.success(`Added skill “${draft.name.trim()}” (id: ${result.id}).`);
      setDraft({ name: "", branch: "general", color: "#a78bfa", description: "", sortOrder: "0" });
      setShowAdd(false);
      router.refresh();
    } catch (error) {
      toast.error(firstError(error));
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          <span className="font-semibold text-foreground">{items.length}</span> skills across {SKILL_BRANCHES.length} branches. Skills level 1–20 separately from
          the overall level.
        </p>
        <Button type="button" size="sm" variant={showAdd ? "ghost" : "secondary"} onClick={() => setShowAdd((v) => !v)}>
          {showAdd ? "Close" : <><Plus /> New skill</>}
        </Button>
      </div>

      {showAdd ? (
        <form onSubmit={add} className="card-surface grid gap-3 rounded-2xl p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_170px_132px_100px_auto] lg:items-end">
          <div>
            <Label htmlFor="new-skill-name">Name</Label>
            <Input id="new-skill-name" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} placeholder="e.g. Public speaking" minLength={2} maxLength={60} required />
            <Input
              value={draft.description}
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              placeholder="Short description (optional)"
              maxLength={300}
              className="mt-2 h-9 text-xs"
              aria-label="New skill description"
            />
          </div>
          <div>
            <Label htmlFor="new-skill-branch">Branch</Label>
            <Select id="new-skill-branch" value={draft.branch} onChange={(e) => setDraft((d) => ({ ...d, branch: e.target.value }))}>
              {BRANCH_OPTIONS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="new-skill-color">Color</Label>
            <div className="flex items-center gap-1.5">
              <input
                id="new-skill-color"
                type="color"
                value={draft.color}
                onChange={(e) => setDraft((d) => ({ ...d, color: e.target.value }))}
                className="h-11 w-10 cursor-pointer rounded-lg border border-border bg-transparent p-0.5"
              />
              <Input value={draft.color} onChange={(e) => setDraft((d) => ({ ...d, color: e.target.value }))} className="h-11 px-2 font-mono text-[11px]" aria-label="Skill hex color" />
            </div>
          </div>
          <div>
            <Label htmlFor="new-skill-order">Order</Label>
            <Input
              id="new-skill-order"
              type="number"
              min={0}
              max={999}
              value={draft.sortOrder}
              onChange={(e) => setDraft((d) => ({ ...d, sortOrder: e.target.value }))}
              className="text-right tabular-nums"
            />
          </div>
          <Button type="submit" disabled={adding}>
            {adding ? <Loader2 className="animate-spin" /> : <Plus />} Add skill
          </Button>
        </form>
      ) : null}

      <div className="card-surface overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-[11px] font-bold uppercase tracking-wider text-faint">
                <th className="px-4 py-3">Skill</th>
                <th className="px-4 py-3 w-44">Branch</th>
                <th className="px-4 py-3 w-40">Color</th>
                <th className="px-4 py-3 w-20 text-right">Order</th>
                <th className="px-4 py-3 w-20 text-center">Active</th>
                <th className="px-4 py-3 w-28 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((s) => {
                const orig = original.get(s.id);
                const dirty = Boolean(
                  orig && (orig.name !== s.name || orig.description !== s.description || orig.color !== s.color || orig.branch !== s.branch || orig.active !== s.active || Math.round(orig.sortOrder) !== Math.round(s.sortOrder)),
                );
                return (
                  <tr key={s.id} className={cn(!s.active && "bg-elevated/30 opacity-75")}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                        <div className="min-w-0 flex-1">
                          <Input value={s.name} onChange={(e) => patch(s.id, { name: e.target.value })} className="h-8 max-w-xs px-2.5 text-[13px] font-semibold" aria-label="Skill name" />
                          <Input
                            value={s.description}
                            onChange={(e) => patch(s.id, { description: e.target.value })}
                            placeholder="No description"
                            className="mt-1.5 h-7 max-w-md px-2.5 text-[11px] text-muted"
                            aria-label="Skill description"
                          />
                          <p className="mt-1 px-1 text-[10px] text-faint">id: {s.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Select value={BRANCH_OPTIONS.some((b) => b.id === s.branch) ? s.branch : "general"} onChange={(e) => patch(s.id, { branch: e.target.value })} className="h-9 text-xs" aria-label={`Branch for ${s.name}`}>
                        {BRANCH_OPTIONS.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.label}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={s.color}
                          onChange={(e) => patch(s.id, { color: e.target.value })}
                          className="h-8 w-8 cursor-pointer rounded-lg border border-border bg-transparent p-0.5"
                          aria-label={`Color for ${s.name}`}
                        />
                        <Input value={s.color} onChange={(e) => patch(s.id, { color: e.target.value })} className="h-8 w-24 px-2 font-mono text-[11px]" aria-label="Hex color" />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Input
                        type="number"
                        min={0}
                        max={999}
                        value={s.sortOrder}
                        onChange={(e) => patch(s.id, { sortOrder: e.target.value === "" ? 0 : Number(e.target.value) })}
                        className="h-8 px-2 text-right text-xs tabular-nums"
                        aria-label={`Sort order for ${s.name}`}
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Switch checked={s.active} onCheckedChange={(v) => patch(s.id, { active: v })} aria-label={`${s.name} active`} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button type="button" size="sm" variant={dirty ? "default" : "secondary"} disabled={!dirty || savingId !== null} onClick={() => void save(s)}>
                        {savingId === s.id ? <Loader2 className="animate-spin" /> : dirty ? <Save /> : <Check />} {dirty ? "Save" : "Saved"}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Missions                                                                   */
/* -------------------------------------------------------------------------- */

interface MissionDraft {
  id?: string;
  slug: string;
  title: string;
  description: string;
  kind: MissionKind;
  category: string;
  xpReward: string;
  requiresProof: boolean;
  proofHint: string;
  minLevel: string;
  sortOrder: string;
  active: boolean;
}

const EMPTY_MISSION: MissionDraft = {
  slug: "",
  title: "",
  description: "",
  kind: "daily",
  category: "learning",
  xpReward: "15",
  requiresProof: true,
  proofHint: "",
  minLevel: "1",
  sortOrder: "10",
  active: true,
};

function MissionsPanel({ missions }: { missions: Mission[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<MissionDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categories = useMemo(() => [...new Set(missions.map((m) => m.category))].sort(), [missions]);
  const daily = missions.filter((m) => m.kind === "daily");
  const weekly = missions.filter((m) => m.kind === "weekly");

  function openNew() {
    setError(null);
    setEditing({ ...EMPTY_MISSION, sortOrder: String(missions.length + 1) });
  }

  function openEdit(m: Mission) {
    setError(null);
    setEditing({
      id: m.id,
      slug: m.slug,
      title: m.title,
      description: m.description,
      kind: m.kind,
      category: m.category,
      xpReward: String(m.xpReward),
      requiresProof: m.requiresProof,
      proofHint: m.proofHint,
      minLevel: String(m.minLevel),
      sortOrder: String(m.sortOrder),
      active: m.active,
    });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        title: editing.title.trim(),
        description: editing.description.trim(),
        kind: editing.kind,
        category: editing.category.trim(),
        xpReward: Math.round(Number(editing.xpReward)),
        requiresProof: editing.requiresProof,
        proofHint: editing.proofHint.trim(),
        minLevel: Math.round(Number(editing.minLevel)),
        sortOrder: Math.round(Number(editing.sortOrder)),
        active: editing.active,
      };
      if (editing.id) body.id = editing.id;
      else if (editing.slug.trim()) body.slug = editing.slug.trim();
      await apiRequest("/api/admin/missions", { body });
      toast.success(editing.id ? `Saved mission “${editing.title.trim()}”.` : `Created mission “${editing.title.trim()}”.`);
      setEditing(null);
      router.refresh();
    } catch (err) {
      setError(firstError(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(m: Mission) {
    try {
      await apiRequest("/api/admin/missions", {
        body: {
          id: m.id,
          title: m.title,
          description: m.description,
          kind: m.kind,
          category: m.category,
          xpReward: m.xpReward,
          requiresProof: m.requiresProof,
          proofHint: m.proofHint,
          minLevel: m.minLevel,
          sortOrder: m.sortOrder,
          active: !m.active,
        },
      });
      toast.success(m.active ? `“${m.title}” hidden from the board.` : `“${m.title}” is live again.`);
      router.refresh();
    } catch (err) {
      toast.error(firstError(err));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          <Badge variant="secondary">Daily cap 75 XP</Badge> <Badge variant="secondary" className="ml-1">Weekly cap 220 XP</Badge>{" "}
          <span className="ml-1 text-xs text-faint">Caps are enforced server-side; mission XP is always unverified.</span>
        </p>
        <Button type="button" size="sm" onClick={openNew}>
          <Plus /> New mission
        </Button>
      </div>

      {[
        { label: "Daily missions", list: daily },
        { label: "Weekly missions", list: weekly },
      ].map((group) => (
        <div key={group.label}>
          <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-faint">
            {group.label} · {group.list.length}
          </h3>
          <div className="flex flex-col gap-2">
            {group.list.map((m) => (
              <div key={m.id} className={cn("card-surface flex flex-wrap items-start gap-3 rounded-2xl px-4 py-3", !m.active && "opacity-65")}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{m.title}</p>
                    <Badge variant={m.kind === "daily" ? "secondary" : "default"} className="capitalize">
                      {m.kind}
                    </Badge>
                    <Badge variant="outline">{m.category}</Badge>
                    {m.requiresProof ? <Badge variant="warning">Proof required</Badge> : null}
                    {!m.active ? <Badge variant="outline">Inactive</Badge> : null}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{m.description}</p>
                  {m.proofHint ? <p className="mt-1 text-[11px] text-faint">Proof hint: {m.proofHint}</p> : null}
                  <p className="mt-1 text-[11px] text-faint">
                    slug: {m.slug} · sort {m.sortOrder} · min level {m.minLevel}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-bold text-[#c4b5fd]">+{formatNumber(m.xpReward)} XP</span>
                  <Switch checked={m.active} onCheckedChange={() => void toggleActive(m)} aria-label={`${m.title} active`} />
                  <Button type="button" size="sm" variant="secondary" onClick={() => openEdit(m)}>
                    Edit
                  </Button>
                </div>
              </div>
            ))}
            {group.list.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">No {group.label.toLowerCase()} yet.</p>
            ) : null}
          </div>
        </div>
      ))}

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && !saving && setEditing(null)}>
        {editing ? (
          <DialogContent
            title={editing.id ? "Edit mission" : "New mission"}
            description="Missions rotate deterministically per member, day and week. XP is capped and never counts as verified XP."
            className="max-w-2xl"
          >
            <form onSubmit={save} className="flex flex-col gap-4" noValidate>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="m-title">Title</Label>
                  <Input id="m-title" value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} minLength={3} maxLength={100} required />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="m-desc">Description</Label>
                  <Textarea id="m-desc" value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} minLength={10} maxLength={500} required className="min-h-20" />
                </div>
                <div>
                  <Label htmlFor="m-kind">Kind</Label>
                  <Select id="m-kind" value={editing.kind} onChange={(e) => setEditing({ ...editing, kind: e.target.value as MissionKind })}>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="m-cat">Category</Label>
                  <Input id="m-cat" list="mission-categories" value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })} minLength={2} maxLength={40} required />
                  <datalist id="mission-categories">
                    {categories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <Label htmlFor="m-xp">XP reward</Label>
                  <Input id="m-xp" type="number" min={1} max={120} value={editing.xpReward} onChange={(e) => setEditing({ ...editing, xpReward: e.target.value })} required className="tabular-nums" />
                </div>
                <div>
                  <Label htmlFor="m-level">Minimum level</Label>
                  <Input id="m-level" type="number" min={1} max={100} value={editing.minLevel} onChange={(e) => setEditing({ ...editing, minLevel: e.target.value })} required className="tabular-nums" />
                </div>
                <div>
                  <Label htmlFor="m-order">Sort order</Label>
                  <Input id="m-order" type="number" min={0} max={999} value={editing.sortOrder} onChange={(e) => setEditing({ ...editing, sortOrder: e.target.value })} className="tabular-nums" />
                </div>
                {!editing.id ? (
                  <div>
                    <Label htmlFor="m-slug">Slug (optional)</Label>
                    <Input id="m-slug" value={editing.slug} onChange={(e) => setEditing({ ...editing, slug: e.target.value.toLowerCase() })} placeholder="auto from title" pattern="[a-z0-9-]{3,50}" className="font-mono text-xs" />
                  </div>
                ) : (
                  <div className="flex items-end">
                    <p className="pb-3 text-[11px] text-faint">slug: {editing.slug}</p>
                  </div>
                )}
                <div className="sm:col-span-2">
                  <Label htmlFor="m-hint">Proof hint (shown when proof is required)</Label>
                  <Input id="m-hint" value={editing.proofHint} onChange={(e) => setEditing({ ...editing, proofHint: e.target.value })} maxLength={300} />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-elevated/40 px-3.5 py-2.5 text-sm font-medium">
                  Requires proof
                  <Switch checked={editing.requiresProof} onCheckedChange={(v) => setEditing({ ...editing, requiresProof: v })} aria-label="Requires proof" />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-elevated/40 px-3.5 py-2.5 text-sm font-medium">
                  Active on the board
                  <Switch checked={editing.active} onCheckedChange={(v) => setEditing({ ...editing, active: v })} aria-label="Active" />
                </label>
              </div>

              {error ? <p className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{error}</p> : null}

              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setEditing(null)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <Loader2 className="animate-spin" /> : <Save />} {editing.id ? "Save mission" : "Create mission"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
