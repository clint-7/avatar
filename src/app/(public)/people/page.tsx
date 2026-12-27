import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, ChevronRight, Info, Search, ShieldQuestion, Sparkles, Star } from "lucide-react";
import { listPublicFigures } from "@/server/services/public-figures";
import { countryFlag } from "@/lib/countries";
import { cn, formatNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/pagination";

export const metadata: Metadata = {
  title: "Famous people — benchmark profiles",
  description:
    "Curated, source-backed profiles of famous people mapped onto AVATAR's XP scale. Every score is an unofficial estimate and never mixed into member leaderboards.",
};

const PAGE_SIZE = 12;

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export default async function PeopleDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Math.floor(Number(sp.page ?? "1")) || 1);

  // First pass without a category filter so we always know the full category list.
  const all = await listPublicFigures({ q, limit: 1 });
  const category = sp.category && all.categories.includes(sp.category) ? sp.category : "";
  const { items, total, categories } = await listPublicFigures({
    q,
    category: category || undefined,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  });

  function categoryHref(cat: string) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (cat) params.set("category", cat);
    const qs = params.toString();
    return qs ? `/people?${qs}` : "/people";
  }

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border bg-background-soft">
        <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-primary/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-1/4 size-72 rounded-full bg-accent/10 blur-3xl" />
        <div className="relative mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary">
            <Star className="size-3.5" /> Famous people · benchmark profiles
          </span>
          <h1 className="mt-4 max-w-2xl font-display text-3xl font-bold tracking-tight sm:text-5xl">
            How would history&apos;s greats score on AVATAR?
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
            These are curated profiles of well-documented people, with each milestone tied to public sources. Their scores are{" "}
            <span className="font-semibold text-foreground">unofficial estimates</span> that illustrate the scale — they are not AVATAR members, never appear on
            member leaderboards, and never earn verified XP.
          </p>

          <div className="mt-7 flex flex-wrap items-start gap-2 rounded-2xl border border-warning/25 bg-warning/10 px-4 py-3 text-xs leading-relaxed text-muted">
            <Info className="mt-0.5 size-4 shrink-0 text-warning" />
            <span className="max-w-3xl">
              <span className="font-semibold text-foreground">Estimated, not verified.</span> Milestone XP values are approximations derived from the same
              formula members use, applied to publicly documented achievements. They are not audited, not reviewed in the AVATAR pipeline, and not a judgement
              of anyone&apos;s worth.
            </span>
          </div>

          <form action="/people" method="get" className="mt-7 flex max-w-xl flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
              <input
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Search by name, field or achievement…"
                aria-label="Search famous people"
                className="h-11 w-full rounded-xl border border-border bg-card pl-10 pr-3.5 text-sm shadow-sm placeholder:text-faint focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
              />
            </div>
            {category ? <input type="hidden" name="category" value={category} /> : null}
            <Button type="submit" size="md">
              Search
            </Button>
          </form>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
        {/* Category chips */}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={categoryHref("")}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
              !category ? "border-primary/50 bg-primary-soft text-primary" : "border-border bg-card text-muted hover:border-line-strong hover:text-foreground",
            )}
          >
            All fields
          </Link>
          {categories.map((c) => (
            <Link
              key={c}
              href={categoryHref(c)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                category === c ? "border-primary/50 bg-primary-soft text-primary" : "border-border bg-card text-muted hover:border-line-strong hover:text-foreground",
              )}
            >
              {c}
            </Link>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted">
            {total} profile{total === 1 ? "" : "s"}
            {q ? (
              <>
                {" "}
                for <span className="font-semibold text-foreground">“{q}”</span>
              </>
            ) : null}
            {category ? (
              <>
                {" "}
                in <span className="font-semibold text-foreground">{category}</span>
              </>
            ) : null}
          </p>
          {(q || category) && (
            <Link href="/people" className="text-xs font-semibold text-primary hover:underline">
              Clear filters
            </Link>
          )}
        </div>

        {items.length === 0 ? (
          <div className="mt-6 flex flex-col items-center justify-center rounded-3xl border border-dashed border-line-strong bg-card px-6 py-16 text-center">
            <ShieldQuestion className="mb-3 size-6 text-faint" />
            <h2 className="font-display text-lg font-bold">No profiles match those filters</h2>
            <p className="mt-1.5 max-w-sm text-sm text-muted">Try a broader search, or clear the filters to browse every curated profile.</p>
            <Button asChild variant="secondary" className="mt-5">
              <Link href="/people">Show all profiles</Link>
            </Button>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((f) => (
              <Link
                key={f.id}
                href={`/people/${f.slug}`}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-card transition-all hover:-translate-y-0.5 hover:border-line-strong"
              >
                <div className="pointer-events-none absolute -right-12 -top-12 size-36 rounded-full opacity-20 blur-2xl" style={{ backgroundColor: f.avatarColor }} />
                <div className="relative flex items-start gap-3.5">
                  <span
                    className="grid size-14 shrink-0 place-items-center rounded-2xl font-display text-lg font-bold text-white shadow-inner"
                    style={{ background: `linear-gradient(135deg, ${f.avatarColor}, #1e1b4b)` }}
                  >
                    {initials(f.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="flex items-center gap-1.5 truncate font-display text-lg font-bold leading-tight">
                      <span className="truncate">{f.name}</span>
                      {f.isFeatured ? <Star className="size-3.5 shrink-0 fill-warning text-warning" /> : null}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{f.headline}</p>
                  </div>
                </div>

                <div className="relative mt-4 flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary">{f.category}</Badge>
                  {f.countryCode ? (
                    <Badge variant="outline">
                      {countryFlag(f.countryCode)} {f.countryCode}
                    </Badge>
                  ) : null}
                  {f.claimStatus === "claimed_verified" ? (
                    <Badge variant="success">Verified by claimant</Badge>
                  ) : f.claimStatus === "claim_pending" ? (
                    <Badge variant="warning">Claim under review</Badge>
                  ) : null}
                </div>

                <div className="relative mt-4 grid grid-cols-2 gap-2 rounded-xl border border-border bg-elevated/50 px-3 py-2.5 text-center">
                  <div>
                    <p className="font-display text-base font-bold tabular-nums">{f.milestoneCount}</p>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-faint">Milestones</p>
                  </div>
                  <div>
                    <p className="font-display text-base font-bold tabular-nums">{f.sourceCount}</p>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-faint">Sources cited</p>
                  </div>
                </div>

                <div className="relative mt-4 flex flex-1 items-end justify-between gap-2 border-t border-border pt-4">
                  <div>
                    <p className="font-display text-2xl font-bold tabular-nums">~{formatNumber(f.estimatedXp)} XP</p>
                    <p className="text-[11px] text-faint">Estimated — curated, not verified</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                    Profile <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}

        <Pagination page={page} total={total} pageSize={PAGE_SIZE} basePath="/people" params={{ q: q || undefined, category: category || undefined }} />

        {/* Claim CTA */}
        <div className="mt-12 grid gap-6 rounded-3xl border border-border bg-background-soft p-6 shadow-card sm:p-8 lg:grid-cols-[1.3fr_0.7fr] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">
              <Sparkles className="size-3.5" /> Are you, or do you represent, one of these people?
            </span>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight">Claim a curated profile</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
              Anyone can open a profile and submit a claim with verification details. An admin reviews every claim by hand — once approved, the profile is
              marked as claimed and linked to the claimant&apos;s account. Claiming never changes the estimated score into verified member XP.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-4 text-xs text-muted">
            <p className="flex items-start gap-2">
              <BookOpen className="mt-0.5 size-4 shrink-0 text-primary" /> Every milestone lists its public sources so you can check the reasoning.
            </p>
            <p className="flex items-start gap-2">
              <ShieldQuestion className="mt-0.5 size-4 shrink-0 text-primary" /> Spot an error? Add it to the verification notes when you open a claim — admins read every
              one.
            </p>
            <Button asChild variant="secondary" size="sm" className="mt-1">
              <Link href={items[0] ? `/people/${items[0].slug}` : "/people"}>
                Open a profile <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
