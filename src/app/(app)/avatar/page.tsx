import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { getSessionUser } from "@/server/auth/session";
import { getAvatarState } from "@/server/avatars";
import { AvatarStudio } from "@/components/avatar/avatar-studio";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Avatar studio",
  description: "Shape your AVATAR identity: illustrated looks, a private profile photo, and cosmetics earned through verified progress.",
};

export default async function AvatarPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const state = await getAvatarState(user.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#c4b5fd]">Identity studio</p>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Shape your <span className="text-gradient">avatar</span>
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">
            This is how the community sees you on profiles, leaderboards, achievements and comments. Start from an illustrated portrait or
            upload a real profile photo — then layer on frames, backdrops and effects earned through verified progress.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button asChild variant="secondary" size="sm">
            <Link href={`/@${user.username}`}>
              <ExternalLink /> View public profile
            </Link>
          </Button>
        </div>
      </div>

      <AvatarStudio initial={state} displayName={user.displayName} />

      <div className="flex items-start gap-2.5 rounded-2xl border border-white/8 bg-black/20 px-4 py-3 text-xs leading-relaxed text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#7dd3fc]" aria-hidden="true" />
        <p>
          Cosmetics are never sold. Frames, backdrops and effects unlock automatically when you reach a level or verify achievements — the
          server checks every unlock rule each time you save. Uploaded photos are magic-byte validated (JPG, PNG or WebP, up to 4 MB) and
          stored privately; they are only served to people allowed to see your profile.
        </p>
      </div>
    </div>
  );
}
