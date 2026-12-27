import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  BookOpen,
  CalendarClock,
  ChevronRight,
  Clock,
  ExternalLink,
  Info,
  Landmark,
  Layers,
  ShieldQuestion,
  Sparkles,
  Star,
} from "lucide-react";
import { getSessionUser } from "@/server/auth/session";
import { getPublicFigureBySlug, getMyClaims } from "@/server/services/public-figures";
import { listCategories } from "@/server/services/taxonomy";
import { countryFlag, countryName } from "@/lib/countries";
import { MAX_SKILL_LEVEL } from "@/lib/levels";
import { cn, formatDate, formatNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { CategoryIcon } from "@/components/category-icon";
import { ClaimForm } from "@/components/public/claim-form";

interface Props {
  params: Promise<{ slug: string }>;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const figure = await getPublicFigureBySlug(slug);
  if (!figure) return { title: "Profile not found" };
  return {
    title: `${figure.name} — estimated benchmark profile`,
    description: `${figure.headline}. An unofficial, source-cited estimate of how ${figure.name}'s documented milestones map onto AVATAR's XP scale.`,
  };
}

const CLAIM_STATUS_META = {
  unclaimed: { label: "Unclaimed profile", variant: "outline" as const },
  claim_pending: { label: "Claim under review", variant: "warning" as const },
  claimed_verified: { label: "Claimed & verified", variant: "success" as const },
};

export default async function PublicFigurePage({ params }: Props) {
  const { slug } = await params;
  const figure = await getPublicFigureBySlug(slug);
  if (!figure) notFound();

  const [viewer, categories] = await Promise.all([getSessionUser(), listCategories()]);
  const myClaims = viewer ? await getMyClaims(viewer.id) : {};
  const myClaim = myClaims[figure.id] ?? null;
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const statusMeta = CLAIM_STATUS_META[figure.claimStatus];
  const milestoneXp = figure.milestones.reduce((sum, m) => sum + m.estimatedXp, 0);
  const maxMilestoneXp = Math.max(1, ...figure.milestones.map((m) => m.estimatedXp));

  return (
    <div>
      <div className="mx-auto w-full max-w-5xl px-4 pt-6 sm:px-6">
        <Link href="/people" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground">
          <ArrowLeft className="size-4" /> All benchmark profiles
        </Link>
      </div>

      {/* Hero */}
      <section className="mx-auto w-full max-w-5xl px-4 pt-5 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl border border-border bg-card shadow-card">
          <div className="relative h-32 sm:h-40" style={{ background: `linear-gradient(120deg, ${figure.avatarColor}, #1e1b4b 75%)` }}>
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.25),transparent_45%)]" />
            <div className="absolute right-4 top-4 flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-white/20 bg-black/25 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white/85 backdrop-blur">
                Estimated profile · not an AVATAR member
              </span>
              {figure.isFeatured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">
                  <Star className="size-3 fill-warning text-warning" /> Featured
                </span>
              ) : null}
            </div>
          </div>

          <div className="px-5 pb-6 sm:px-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="-mt-12 flex items-end gap-4 sm:-mt-14">
                <span
                  className="grid size-24 shrink-0 place-items-center rounded-3xl border-4 border-card font-display text-3xl font-bold text-white shadow-lg sm:size-28"
                  style={{ background: `linear-gradient(135deg, ${figure.avatarColor}, #1e1b4b)` }}
                >
                  {initials(figure.name)}
                </span>
                <div className="min-w-0 pb-1">
                  <h1 className="font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{figure.name}</h1>
                  <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">{figure.headline}</p>
                </div>
              </div>

              <div className="shrink-0 rounded-2xl border border-primary/25 bg-primary-soft px-4 py-3 text-right">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">Estimated score</p>
                <p className="font-display text-3xl font-bold tracking-tight tabular-nums">~{formatNumber(figure.estimatedXp)} XP</p>
                <p className="text-[11px] text-muted">Unofficial estimate · curated</p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary">{figure.category}</Badge>
              {figure.countryCode ? (
                <Badge variant="outline">
                  {countryFlag(figure.countryCode)} {countryName(figure.countryCode)}
                </Badge>
              ) : null}
              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
              <Badge variant="gold">Estimated — not verified by AVATAR</Badge>
            </div>

            {figure.claimStatus === "claimed_verified" && figure.claimedByUsername ? (
              <p className="mt-4 inline-flex items-center gap-2 rounded-xl border border-success/25 bg-success/10 px-3.5 py-2 text-sm text-foreground">
                <BadgeCheck className="size-4 text-success" />
                This profile is claimed and verified by{" "}
                <Link href={`/@${figure.claimedByUsername}`} className="font-semibold text-success hover:underline">
                  @{figure.claimedByUsername}
                </Link>
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* Disclaimer strip */}
      <section className="mx-auto w-full max-w-5xl px-4 pt-5 sm:px-6">
        <div className="flex items-start gap-2.5 rounded-2xl border border-warning/25 bg-warning/10 px-4 py-3.5 text-sm leading-relaxed text-muted">
          <Info className="mt-0.5 size-4 shrink-0 text-warning" />
          <p>
            <span className="font-semibold text-foreground">Read this first.</span> This is a curated benchmark illustration. The estimated score applies AVATAR&apos;s
            XP formula to publicly documented milestones using approximate, curator-assigned scores. It is not verified, not audited, not endorsed by {figure.name},
            and never appears on member leaderboards or counts as verified XP. Sources are cited so you can judge the reasoning yourself.
          </p>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Main */}
        <div className="flex min-w-0 flex-col gap-6">
          {figure.bio ? (
            <section className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
              <h2 className="font-display text-lg font-bold tracking-tight">About</h2>
              <p className="mt-2.5 whitespace-pre-line text-[15px] leading-relaxed text-muted">{figure.bio}</p>
            </section>
          ) : null}

          {/* Milestones */}
          <section className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
                  <Landmark className="size-4 text-primary" /> Documented milestones
                </h2>
                <p className="mt-1 text-sm text-muted">Each milestone carries an estimated XP value on AVATAR&apos;s scale.</p>
              </div>
              <div className="text-right text-xs text-muted">
                <p>
                  <span className="font-semibold text-foreground">{figure.milestones.length}</span> milestones
                </p>
                <p>
                  Sum of milestones <span className="font-semibold text-foreground tabular-nums">~{formatNumber(milestoneXp)} XP</span>
                </p>
              </div>
            </div>

            {figure.milestones.length === 0 ? (
              <p className="mt-5 rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">
                No milestones have been documented for this profile yet.
              </p>
            ) : (
              <ol className="mt-5 flex flex-col gap-3.5">
                {figure.milestones.map((m, i) => {
                  const cat = m.categoryId ? categoryMap.get(m.categoryId) : undefined;
                  return (
                    <li key={m.id} className="relative rounded-2xl border border-border bg-elevated/40 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft font-display text-[11px] font-bold text-primary">
                              {i + 1}
                            </span>
                            {m.periodLabel ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-faint">
                                <CalendarClock className="size-3" /> {m.periodLabel}
                              </span>
                            ) : null}
                            {cat ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: cat.color }}>
                                <CategoryIcon icon={cat.icon} className="size-3" /> {cat.name}
                              </span>
                            ) : null}
                          </div>
                          <h3 className="mt-1.5 font-display text-base font-bold leading-snug">{m.title}</h3>
                        </div>
                        <span className="shrink-0 rounded-full border border-primary/25 bg-primary-soft px-2.5 py-1 text-xs font-bold tabular-nums text-primary">
                          ~{formatNumber(m.estimatedXp)} XP
                        </span>
                      </div>
                      {m.description ? <p className="mt-1.5 text-sm leading-relaxed text-muted">{m.description}</p> : null}
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-elevated">
                        <div
                          className="h-full rounded-full opacity-80"
                          style={{ width: `${Math.max(4, (m.estimatedXp / maxMilestoneXp) * 100)}%`, backgroundColor: cat?.color ?? "#6d3ff2" }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {/* Sources */}
          <section className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
              <BookOpen className="size-4 text-primary" /> Sources
            </h2>
            <p className="mt-1 text-sm text-muted">Public references used to compile this profile. Links open in a new tab.</p>
            {figure.sources.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-line-strong px-4 py-5 text-center text-sm text-muted">No sources are listed yet.</p>
            ) : (
              <ul className="mt-4 flex flex-col gap-2.5">
                {figure.sources.map((s) => (
                  <li key={s.id}>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="group flex items-start justify-between gap-3 rounded-xl border border-border bg-elevated/40 px-3.5 py-3 transition-colors hover:border-primary/40"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold leading-snug text-foreground group-hover:text-primary">{s.title}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-faint">
                          <span>{s.publisher}</span>
                          {s.publishedLabel ? (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="size-3" /> {s.publishedLabel}
                              </span>
                            </>
                          ) : null}
                        </span>
                      </span>
                      <ExternalLink className="mt-0.5 size-4 shrink-0 text-faint group-hover:text-primary" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Sidebar */}
        <aside className="flex flex-col gap-5">
          {/* Estimated skills */}
          <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-base font-bold">
                <Layers className="size-4 text-primary" /> Skills
              </h2>
              <Badge variant="outline">Curated estimates</Badge>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">Approximate skill levels on AVATAR&apos;s 1–{MAX_SKILL_LEVEL} skill track. Not assessed.</p>
            {figure.skills.length === 0 ? (
              <p className="mt-4 text-sm text-muted">No skills listed.</p>
            ) : (
              <ul className="mt-4 flex flex-col gap-3.5">
                {figure.skills.map((sk) => {
                  const pct = Math.min(100, Math.max(4, (sk.level / MAX_SKILL_LEVEL) * 100));
                  return (
                    <li key={sk.name}>
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-[13px]">
                        <span className="font-medium">{sk.name}</span>
                        <span className="text-xs tabular-nums text-muted">Lv {sk.level}</span>
                      </div>
                      <Progress value={pct} className="h-1.5" />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Score breakdown */}
          <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
            <h2 className="flex items-center gap-2 font-display text-base font-bold">
              <Sparkles className="size-4 text-primary" /> How the estimate works
            </h2>
            <ul className="mt-3 flex flex-col gap-2.5 text-xs leading-relaxed text-muted">
              <li className="flex items-start gap-2">
                <ChevronRight className="mt-0.5 size-3.5 shrink-0 text-primary" /> Curators map documented milestones to AVATAR achievement types and assign
                approximate dimension scores.
              </li>
              <li className="flex items-start gap-2">
                <ChevronRight className="mt-0.5 size-3.5 shrink-0 text-primary" /> The same formula members use applies: base XP × weighted score ÷ 100.
              </li>
              <li className="flex items-start gap-2">
                <ChevronRight className="mt-0.5 size-3.5 shrink-0 text-primary" /> The estimate is not verified, not reviewed in the pipeline, and is excluded from
                all member rankings.
              </li>
            </ul>
            <Button asChild variant="secondary" size="sm" className="mt-4 w-full">
              <Link href="/leaderboard">
                Compare with verified members <ArrowUpRight />
              </Link>
            </Button>
          </section>

          {/* Claim */}
          <section className="rounded-2xl border border-border bg-card p-5 shadow-card" id="claim">
            <h2 className="flex items-center gap-2 font-display text-base font-bold">
              <ShieldQuestion className="size-4 text-primary" /> Is this you?
            </h2>

            {figure.claimStatus === "claimed_verified" ? (
              <div className="mt-3 rounded-xl border border-success/25 bg-success/10 px-3.5 py-3 text-sm leading-relaxed">
                <p className="flex items-center gap-1.5 font-semibold">
                  <BadgeCheck className="size-4 text-success" /> Verified claim on file
                </p>
                <p className="mt-1 text-xs text-muted">
                  {figure.claimedByUsername ? (
                    <>
                      This profile is managed in partnership with{" "}
                      <Link href={`/@${figure.claimedByUsername}`} className="font-semibold text-success hover:underline">
                        @{figure.claimedByUsername}
                      </Link>
                      .
                    </>
                  ) : (
                    "This profile has been claimed by a verified representative."
                  )}
                </p>
              </div>
            ) : myClaim ? (
              <div className="mt-3 flex flex-col gap-2.5">
                <div
                  className={cn(
                    "rounded-xl border px-3.5 py-3 text-sm",
                    myClaim.verificationStatus === "pending"
                      ? "border-warning/25 bg-warning/10"
                      : myClaim.verificationStatus === "rejected"
                        ? "border-danger/25 bg-danger/10"
                        : "border-success/25 bg-success/10",
                  )}
                >
                  <p className="font-semibold">
                    {myClaim.verificationStatus === "pending"
                      ? "Your claim is under review"
                      : myClaim.verificationStatus === "rejected"
                        ? "Your previous claim was not approved"
                        : "Your claim was approved"}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    Submitted {formatDate(myClaim.createdAt)}
                    {myClaim.adminNotes ? ` · Admin notes: ${myClaim.adminNotes}` : ""}
                  </p>
                </div>
                {myClaim.verificationStatus === "rejected" ? (
                  <p className="text-xs leading-relaxed text-muted">
                    You can submit a new claim below with additional verification details.
                  </p>
                ) : null}
              </div>
            ) : null}

            {figure.claimStatus !== "claimed_verified" && (!myClaim || myClaim.verificationStatus === "rejected") ? (
              viewer ? (
                <div className="mt-3">
                  <p className="text-xs leading-relaxed text-muted">
                    Submit a claim and an admin will verify it manually. Approved claims link this profile to your account — the score stays a labelled estimate.
                  </p>
                  <div className="mt-4">
                    <ClaimForm slug={figure.slug} figureName={figure.name} defaultEmail={viewer.email ?? ""} />
                  </div>
                </div>
              ) : (
                <div className="mt-3">
                  <p className="text-xs leading-relaxed text-muted">
                    Sign in to submit a claim for this profile. An admin reviews every claim by hand before it is approved.
                  </p>
                  <Button asChild variant="secondary" size="sm" className="mt-3 w-full">
                    <Link href={`/login?next=${encodeURIComponent(`/people/${figure.slug}#claim`)}`}>Sign in to claim</Link>
                  </Button>
                </div>
              )
            ) : null}
          </section>
        </aside>
      </div>
    </div>
  );
}
