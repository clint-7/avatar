import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Award,
  CalendarDays,
  EyeOff,
  Flag,
  GitCompareArrows,
  Globe2,
  Lock,
  MapPin,
  Pencil,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import { getSessionUser, isStaff } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { getPublicProfile } from "@/server/services/profiles";
import { getThresholds } from "@/server/services/levels";
import { USERNAME_REGEX } from "@/lib/constants";
import { countryFlag, countryName } from "@/lib/countries";
import { levelTitle, skillProgress } from "@/lib/levels";
import { cn, formatDate, formatNumber } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { CategoryIcon } from "@/components/category-icon";
import { AchievementCard } from "@/components/achievement-card";
import { XpBar } from "@/components/xp-bar";
import { FollowButton } from "@/components/social/follow-button";
import { BlockButton } from "@/components/social/profile-actions";
import { ReportButton } from "@/components/social/achievement-social";

interface Props {
  params: Promise<{ handle: string }>;
}

function parseHandle(handle: string): string | null {
  const raw = decodeURIComponent(handle);
  if (!raw.startsWith("@")) return null;
  const username = raw.slice(1).toLowerCase();
  if (!USERNAME_REGEX.test(username)) return null;
  return username;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const username = parseHandle(handle);
  if (!username) return { title: "Member not found" };
  const view = await getPublicProfile(username, null);
  if (!view) return { title: "Member not found" };
  return {
    title: `${view.profile.displayName} (@${view.profile.username})`,
    description: view.profile.bio || `${view.profile.displayName} on AVATAR — Level ${view.profile.level}, ${formatNumber(view.profile.verifiedXp)} verified XP.`,
  };
}

export default async function PublicProfilePage({ params }: Props) {
  const { handle } = await params;
  const username = parseHandle(handle);
  if (!username) notFound();

  const viewer = await getSessionUser();
  const view = await getPublicProfile(username, viewer);
  if (!view) notFound();

  const { profile, settings, isSelf, canViewContent } = view;
  const viewerIsStaff = isStaff(viewer);

  // Suspended members are only visible to themselves and staff.
  if (profile.isSuspended && !isSelf && !viewerIsStaff) notFound();

  const db = await getDb();
  const thresholds = await getThresholds(db);
  const viewerSignedIn = Boolean(viewer);
  const showFollowers = settings.showFollowers || isSelf || viewerIsStaff;
  const showCountry = (settings.showCountry && profile.countryCode) || (isSelf && profile.countryCode);
  const showRegion = (settings.showRegion && profile.region) || (isSelf && profile.region);
  const showSkills = (settings.showSkills || isSelf || viewerIsStaff) && view.skills.length > 0;
  const projects = view.achievements.filter((a) => a.isProject);
  const others = view.achievements.filter((a) => !a.isProject);
  const canFollow = !isSelf && viewerSignedIn && canViewContent && settings.allowFollows && !view.isBlockedByViewer && !view.hasBlockedViewer;
  const joined = formatDate(view.joinedAt);
  const categoryMax = Math.max(1, ...view.categoryXp.map((c) => c.xp));

  const hiddenReason = view.isBlockedByViewer
    ? `You blocked @${profile.username}. Unblock them to see their achievements again.`
    : view.hasBlockedViewer
      ? `@${profile.username} has restricted who can see their content.`
      : settings.profileVisibility === "private"
        ? `${profile.displayName} keeps their profile private. Only they can see their achievements and stats.`
        : `Only followers of @${profile.username} can see their achievements and stats.`;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {profile.isSuspended ? (
        <div className="mb-5 flex items-center gap-2 rounded-2xl border border-danger/25 bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
          <Lock className="size-4" /> This account is suspended. Public content is hidden while staff review it.
        </div>
      ) : null}

      {/* Header card */}
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card shadow-card">
        <div className="h-28 bg-gradient-to-r from-[#6d3ff2] via-[#8b5cf6] to-[#0891b2] sm:h-36" />
        <div className="px-5 pb-6 sm:px-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <div className="-mt-12 shrink-0 rounded-full bg-card p-1.5 sm:-mt-14">
                <Avatar name={profile.displayName} avatarUrl={profile.avatarUrl} size="2xl" />
              </div>
              <div className="min-w-0 sm:pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{profile.displayName}</h1>
                  {profile.isDemo ? <DemoBadge /> : null}
                  {isSelf ? <Badge variant="default">You</Badge> : null}
                  {profile.role !== "user" ? (
                    <Badge variant="outline" className="capitalize">
                      {profile.role}
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-0.5 text-sm text-muted">
                  @{profile.username} · Level {profile.level} · {levelTitle(profile.level)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:pb-1">
              {isSelf ? (
                <>
                  <Button asChild variant="secondary" size="sm">
                    <Link href="/settings">
                      <Pencil /> Edit profile
                    </Link>
                  </Button>
                  <Button asChild size="sm">
                    <Link href="/dashboard">Dashboard</Link>
                  </Button>
                </>
              ) : viewerSignedIn && viewer ? (
                <>
                  {canFollow ? (
                    <FollowButton username={profile.username} initialFollowing={view.isFollowing} size="sm" />
                  ) : view.isFollowing ? (
                    <FollowButton username={profile.username} initialFollowing size="sm" />
                  ) : null}
                  <Button asChild variant="secondary" size="sm">
                    <Link href={`/compare?a=${encodeURIComponent(viewer.username)}&b=${encodeURIComponent(profile.username)}`}>
                      <GitCompareArrows /> Compare
                    </Link>
                  </Button>
                  <BlockButton username={profile.username} initialBlocked={view.isBlockedByViewer} />
                  <ReportButton targetType="profile" targetId={profile.id} signedIn label="Report" />
                </>
              ) : (
                <Button asChild size="sm">
                  <Link href={`/login?next=${encodeURIComponent(`/@${profile.username}`)}`}>
                    <UserPlus /> Sign in to follow
                  </Link>
                </Button>
              )}
            </div>
          </div>

          {profile.bio ? <p className="mt-4 max-w-3xl whitespace-pre-line text-[15px] leading-relaxed text-muted">{profile.bio}</p> : null}

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
            {showCountry && profile.countryCode ? (
              <span className="inline-flex items-center gap-1.5">
                <Globe2 className="size-3.5" /> {countryFlag(profile.countryCode)} {countryName(profile.countryCode)}
              </span>
            ) : null}
            {showRegion && profile.region ? (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5" /> {profile.region}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5" /> Joined {joined}
            </span>
            {view.isFollowing && !isSelf ? <Badge variant="secondary">Following</Badge> : null}
            {view.followsYou && !isSelf ? <Badge variant="outline">Follows you</Badge> : null}
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ProfileStat icon={<ShieldCheck className="size-4" />} label="Verified XP" value={canViewContent || isSelf ? formatNumber(profile.verifiedXp) : "—"} hint="Human-approved achievements" tone="bg-success/12 text-success" />
        <ProfileStat icon={<Sparkles className="size-4" />} label="Total XP" value={canViewContent || isSelf ? formatNumber(profile.totalXp) : "—"} hint="Verified + missions + adjustments" tone="bg-primary-soft text-primary" />
        <ProfileStat
          icon={<Trophy className="size-4" />}
          label="Global rank"
          value={canViewContent || isSelf ? (view.rank.global ? `#${view.rank.global}` : "Unranked") : "—"}
          hint={view.rank.totalGlobal ? `of ${formatNumber(view.rank.totalGlobal)} ranked members` : "Earn verified XP to rank"}
          tone="bg-warning/12 text-warning"
        />
        <ProfileStat
          icon={<Users className="size-4" />}
          label="Community"
          value={showFollowers ? `${formatNumber(view.followersCount)} / ${formatNumber(view.followingCount)}` : "Private"}
          hint={showFollowers ? "Followers / following" : "Counts hidden by this member"}
          tone="bg-accent/12 text-accent"
        />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
        {/* Main column */}
        <div className="flex min-w-0 flex-col gap-6">
          {!canViewContent ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-line-strong bg-card px-6 py-14 text-center">
              <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-elevated text-muted">
                <EyeOff className="size-5" />
              </span>
              <h2 className="font-display text-lg font-bold">Achievements are hidden</h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">{hiddenReason}</p>
              {view.isBlockedByViewer ? (
                <div className="mt-4">
                  <BlockButton username={profile.username} initialBlocked variant="secondary" />
                </div>
              ) : viewerSignedIn && settings.profileVisibility === "followers" && settings.allowFollows && !view.isBlockedByViewer && !view.hasBlockedViewer ? (
                <div className="mt-4">
                  <FollowButton username={profile.username} initialFollowing={view.isFollowing} />
                </div>
              ) : !viewerSignedIn ? (
                <Button asChild variant="secondary" className="mt-4">
                  <Link href={`/login?next=${encodeURIComponent(`/@${profile.username}`)}`}>Sign in</Link>
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              {projects.length > 0 ? (
                <section>
                  <div className="mb-3 flex items-center gap-2">
                    <Sparkles className="size-4 text-primary" />
                    <h2 className="font-display text-lg font-bold tracking-tight">Projects</h2>
                    <Badge variant="secondary">{projects.length}</Badge>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    {projects.map((a) => (
                      <AchievementCard key={a.id} achievement={a} showAuthor={false} />
                    ))}
                  </div>
                </section>
              ) : null}

              <section>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award className="size-4 text-primary" />
                    <h2 className="font-display text-lg font-bold tracking-tight">Verified achievements</h2>
                    <Badge variant="secondary">{view.approvedCount}</Badge>
                  </div>
                  <p className="text-xs text-faint">Only human-approved, public achievements are shown.</p>
                </div>

                {others.length === 0 && projects.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-card px-6 py-12 text-center">
                    <Award className="mb-3 size-5 text-faint" />
                    <h3 className="font-display text-base font-semibold">No verified achievements yet</h3>
                    <p className="mt-1.5 max-w-sm text-sm text-muted">
                      {isSelf
                        ? "Submit your first achievement and a human reviewer will verify it. Your record starts at Level 1 with 0 XP."
                        : `${profile.displayName} hasn't had an achievement approved yet. Verified XP only comes from human review.`}
                    </p>
                    {isSelf ? (
                      <Button asChild className="mt-4">
                        <Link href="/achievements/new">Submit an achievement</Link>
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {others.map((a) => (
                      <AchievementCard key={a.id} achievement={a} showAuthor={false} />
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        {/* Sidebar */}
        <aside className="flex flex-col gap-5">
          {canViewContent ? (
            <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">Level progress</p>
              <div className="mt-3 flex items-center gap-3">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary-soft font-display text-lg font-bold text-primary">
                  {profile.level}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-bold">{levelTitle(profile.level)}</p>
                  <p className="text-xs text-muted">Level {profile.level} of 100</p>
                </div>
              </div>
              <XpBar totalXp={profile.totalXp} thresholds={thresholds} className="mt-4" />
              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-4 text-center">
                <div className="rounded-xl bg-elevated/60 px-2 py-2">
                  <p className="font-display text-base font-bold tabular-nums">{view.approvedCount}</p>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-faint">Approved</p>
                </div>
                <div className="rounded-xl bg-elevated/60 px-2 py-2">
                  <p className="font-display text-base font-bold tabular-nums">{view.isProjectCount}</p>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-faint">Projects</p>
                </div>
              </div>
            </div>
          ) : null}

          {showSkills ? (
            <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-primary">Skills</p>
              <ul className="flex flex-col gap-3.5">
                {view.skills.slice(0, 7).map((us) => {
                  const sp = skillProgress(us.xp);
                  return (
                    <li key={us.skillId}>
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-[13px]">
                        <span className="flex min-w-0 items-center gap-2 font-medium">
                          <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: us.skill.color }} />
                          <span className="truncate">{us.skill.name}</span>
                        </span>
                        <span className="shrink-0 text-xs text-muted">
                          Lv {us.level}
                          {us.xp > 0 ? ` · ${formatNumber(us.xp)} XP` : ""}
                        </span>
                      </div>
                      <Progress value={sp.percent} className="h-1.5" barClassName="bg-[linear-gradient(90deg,var(--primary),#c084fc)]" />
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          {canViewContent && view.categoryXp.some((c) => c.xp > 0) ? (
            <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-primary">Category strengths</p>
              <ul className="flex flex-col gap-3">
                {view.categoryXp
                  .filter((c) => c.xp > 0)
                  .slice(0, 6)
                  .map((c) => (
                    <li key={c.category.id}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-[13px]">
                        <span className="flex items-center gap-1.5 font-medium">
                          <CategoryIcon icon={c.category.icon} className="size-3.5" style={{ color: c.category.color }} />
                          {c.category.name}
                        </span>
                        <span className="tabular-nums text-muted">{formatNumber(c.xp)} XP</span>
                      </div>
                      <Progress value={(c.xp / categoryMax) * 100} className="h-1.5" barClassName="bg-[linear-gradient(90deg,var(--primary),#c084fc)]" style={{ background: c.category.color }} />
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}

          {viewerIsStaff && !isSelf ? (
            <div className="rounded-2xl border border-warning/25 bg-warning/10 p-4 text-xs leading-relaxed text-muted">
              <p className="mb-1 flex items-center gap-1.5 font-semibold text-foreground">
                <Flag className="size-3.5 text-warning" /> Staff view
              </p>
              You are viewing this profile as staff. Private-profile and follower-only restrictions are bypassed for moderation purposes.
            </div>
          ) : null}

          {isSelf && canViewContent ? (
            <div className="rounded-2xl border border-primary/25 bg-primary-soft p-4 text-xs leading-relaxed text-muted">
              <p className="font-semibold text-foreground">This is your public profile.</p>
              <p className="mt-1">
                Share <span className="font-semibold text-primary">/@{profile.username}</span> with the world. Manage what&apos;s visible in settings.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button asChild size="sm" variant="secondary">
                  <Link href="/settings">Privacy settings</Link>
                </Button>
                <Button asChild size="sm" variant="secondary">
                  <Link href="/achievements/new">Submit achievement</Link>
                </Button>
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function ProfileStat({ icon, label, value, hint, tone }: { icon: React.ReactNode; label: string; value: string; hint: string; tone: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-card">
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tone)}>{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-[11px] font-bold uppercase tracking-wider text-faint">{label}</span>
        <span className="block truncate font-display text-xl font-bold tabular-nums">{value}</span>
        <span className="block truncate text-[11px] text-faint">{hint}</span>
      </span>
    </div>
  );
}
