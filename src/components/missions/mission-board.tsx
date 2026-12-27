"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, CalendarRange, CheckCircle2, Clock, Flame, Link2, Loader2, Target, Trophy } from "lucide-react";
import { toast } from "sonner";
import type { UserMission } from "@/lib/types";
import type { MissionBoard } from "@/server/services/missions";
import { celebrateLevelUp, apiRequest, errorMessage } from "@/lib/client";
import { levelTitle } from "@/lib/levels";
import { cn, formatNumber } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { FieldHint, Input, Label, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

export function MissionBoardView({ initialBoard }: { initialBoard: MissionBoard }) {
  const router = useRouter();
  const [board] = useState(initialBoard);
  const [justCompleted, setJustCompleted] = useState<Record<string, { xp: number; capped: boolean; message: string }>>({});
  const [target, setTarget] = useState<UserMission | null>(null);
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dailyPct = board.dailyCap > 0 ? (board.dailyEarned / board.dailyCap) * 100 : 0;
  const weeklyPct = board.weeklyCap > 0 ? (board.weeklyEarned / board.weeklyCap) * 100 : 0;

  function openMission(m: UserMission) {
    if (m.status === "completed") return;
    if (justCompleted[m.id]) return;
    setTarget(m);
    setNote("");
    setLink("");
    setError(null);
  }

  async function completeMission() {
    if (!target || busy) return;
    if (target.mission.requiresProof && note.trim().length < 5) {
      setError("This mission needs a short proof note (at least 5 characters) describing what you did.");
      return;
    }
    if (link.trim() && !/^https?:\/\//i.test(link.trim())) {
      setError("Proof link must start with http:// or https://");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await apiRequest<{
        userMissionId: string;
        xpAwarded: number;
        missionReward: number;
        capped: boolean;
        leveledUp: boolean;
        newLevel: number;
        message: string;
      }>("/api/missions/complete", {
        body: { userMissionId: target.id, proofNote: note.trim(), proofLink: link.trim() },
      });
      setJustCompleted((prev) => ({
        ...prev,
        [target.id]: { xp: result.xpAwarded, capped: result.capped, message: result.message },
      }));
      toast.success(result.message, { description: result.xpAwarded > 0 ? `+${result.xpAwarded} XP` : undefined });
      if (result.leveledUp && result.newLevel > 1) {
        celebrateLevelUp({ level: result.newLevel, title: levelTitle(result.newLevel) });
      }
      setTarget(null);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 md:grid-cols-2">
        <CapCard
          icon={<Flame className="size-4 text-warning" />}
          title="Daily missions"
          subtitle={`Resets at 00:00 UTC · ${board.periods.day}`}
          earned={board.dailyEarned}
          cap={board.dailyCap}
          remaining={board.dailyRemaining}
          percent={dailyPct}
          count={board.daily.filter((m) => m.status === "completed" || justCompleted[m.id]).length}
          total={board.daily.length}
        />
        <CapCard
          icon={<CalendarRange className="size-4 text-accent" />}
          title="Weekly missions"
          subtitle={`Resets Monday 00:00 UTC · ${board.periods.week}`}
          earned={board.weeklyEarned}
          cap={board.weeklyCap}
          remaining={board.weeklyRemaining}
          percent={weeklyPct}
          count={board.weekly.filter((m) => m.status === "completed" || justCompleted[m.id]).length}
          total={board.weekly.length}
        />
      </div>

      <MissionSection
        title="Today's missions"
        description="Three missions picked for you each day. Complete them honestly — proof notes are kept for review and abuse checks."
        missions={board.daily}
        justCompleted={justCompleted}
        onPick={openMission}
        emptyText="No daily missions are available for your level right now."
      />
      <MissionSection
        title="This week's missions"
        description="Two bigger weekly challenges. Their XP counts toward the weekly cap separately from daily missions."
        missions={board.weekly}
        justCompleted={justCompleted}
        onPick={openMission}
        emptyText="No weekly missions are available for your level right now."
      />

      <Alert tone="info" title="Mission XP is separate from verified XP">
        Completing missions adds to your total XP and overall level, but it never counts as verified XP from approved achievements. Verified XP only
        comes from human-reviewed achievements, so leaderboards can separate the two.
      </Alert>

      <Dialog open={Boolean(target)} onOpenChange={(open) => !open && !busy && setTarget(null)}>
        {target ? (
          <DialogContent
            title={target.mission.title}
            description={`${target.mission.description} · Reward: ${target.mission.xpReward} XP (daily cap applies)`}
          >
            <div className="flex flex-col gap-4">
              {target.mission.requiresProof ? (
                <Alert tone="warning">This mission requires a proof note before it can be marked complete.</Alert>
              ) : null}
              {error ? <Alert tone="danger">{error}</Alert> : null}
              <div>
                <Label htmlFor="mission-note">
                  Proof note {target.mission.requiresProof ? <span className="text-danger">*</span> : <span className="font-normal text-faint">(optional)</span>}
                </Label>
                <Textarea
                  id="mission-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={target.mission.proofHint || "What did you do? Be specific and honest."}
                  maxLength={1000}
                  className="min-h-24"
                />
                <FieldHint>{target.mission.proofHint}</FieldHint>
              </div>
              <div>
                <Label htmlFor="mission-link">Proof link (optional)</Label>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
                  <Input
                    id="mission-link"
                    type="url"
                    value={link}
                    onChange={(e) => setLink(e.target.value)}
                    placeholder="https://…"
                    maxLength={600}
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-elevated/50 px-3 py-2.5 text-sm">
                <span className="text-muted">XP you&apos;ll receive now</span>
                <span className="font-bold text-[#c4b5fd]">
                  +{Math.min(target.mission.xpReward, target.periodKey.length === 10 ? board.dailyRemaining : board.weeklyRemaining)} XP
                </span>
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setTarget(null)} disabled={busy}>
                  Cancel
                </Button>
                <Button type="button" onClick={completeMission} disabled={busy}>
                  {busy ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Mark complete
                </Button>
              </DialogFooter>
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

function CapCard({
  icon,
  title,
  subtitle,
  earned,
  cap,
  remaining,
  percent,
  count,
  total,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  earned: number;
  cap: number;
  remaining: number;
  percent: number;
  count: number;
  total: number;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-elevated">{icon}</span>
          <div>
            <p className="font-display text-base font-semibold">{title}</p>
            <p className="text-xs text-faint">{subtitle}</p>
          </div>
        </div>
        <Badge variant={remaining === 0 ? "success" : "secondary"}>
          {count}/{total} done
        </Badge>
      </div>
      <div className="mt-4">
        <div className="mb-1.5 flex items-baseline justify-between text-sm">
          <span className="font-semibold">
            {formatNumber(earned)} <span className="font-normal text-muted">/ {formatNumber(cap)} XP</span>
          </span>
          <span className={cn("text-xs font-medium", remaining === 0 ? "text-success" : "text-muted")}>
            {remaining === 0 ? "Cap reached" : `${formatNumber(remaining)} XP remaining`}
          </span>
        </div>
        <Progress value={percent} className="h-2" />
      </div>
    </Card>
  );
}

function MissionSection({
  title,
  description,
  missions,
  justCompleted,
  onPick,
  emptyText,
}: {
  title: string;
  description: string;
  missions: UserMission[];
  justCompleted: Record<string, { xp: number; capped: boolean; message: string }>;
  onPick: (m: UserMission) => void;
  emptyText: string;
}) {
  return (
    <section>
      <div className="mb-3">
        <h2 className="font-display text-lg font-bold tracking-tight">{title}</h2>
        <p className="mt-0.5 text-sm text-muted">{description}</p>
      </div>
      {missions.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">{emptyText}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {missions.map((m) => {
            const done = m.status === "completed" || Boolean(justCompleted[m.id]);
            const result = justCompleted[m.id];
            return (
              <Card key={m.id} className={cn("flex flex-col p-5 transition-colors", done ? "border-success/25" : "hover:border-line-strong")}>
                <div className="flex items-start justify-between gap-2">
                  <Badge variant="secondary" className="capitalize">
                    <Target className="size-3" /> {m.mission.category}
                  </Badge>
                  <span className={cn("inline-flex items-center gap-1 text-xs font-bold", done ? "text-success" : "text-[#c4b5fd]")}>
                    {done ? <CheckCircle2 className="size-3.5" /> : <Trophy className="size-3.5" />}
                    {done ? `+${result?.xp ?? m.xpAwarded} XP` : `+${m.mission.xpReward} XP`}
                  </span>
                </div>
                <h3 className="mt-3 font-display text-[16px] font-semibold leading-snug">{m.mission.title}</h3>
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">{m.mission.description}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-faint">
                  {m.mission.requiresProof ? <Badge variant="warning">Proof note required</Badge> : <Badge variant="secondary">Honor system</Badge>}
                  <span>Min level {m.mission.minLevel}</span>
                </div>
                {done ? (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-success/20 bg-success/10 px-3 py-2 text-xs font-medium text-success">
                    <CalendarCheck className="size-3.5" /> {result?.capped ? "Completed — daily/weekly cap reached, so no XP was added." : result?.message ?? "Completed. Nice work."}
                  </div>
                ) : (
                  <Button type="button" className="mt-4 w-full" variant="secondary" onClick={() => onPick(m)}>
                    <Clock className="size-4" /> Mark complete
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
