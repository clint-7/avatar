import Link from "next/link";
import { ArrowLeft, Compass, SearchX } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-background px-4 py-16 text-foreground">
      <div className="pointer-events-none absolute -top-24 left-1/2 size-96 -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" />
      <div className="relative flex w-full max-w-md flex-col items-center text-center">
        <Logo href="/" />
        <span className="mt-10 grid size-14 place-items-center rounded-2xl border border-border bg-elevated text-[#c4b5fd]">
          <SearchX className="size-6" />
        </span>
        <p className="mt-6 font-display text-6xl font-bold tracking-tight text-gradient">404</p>
        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight">This page isn&apos;t on the ladder</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          The link may be broken, the member may have changed their username, or the page never existed. No XP was lost.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Button asChild>
            <Link href="/">
              <ArrowLeft /> Back to home
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/people">
              <Compass /> Browse benchmark profiles
            </Link>
          </Button>
        </div>
        <p className="mt-6 text-xs text-faint">
          Looking for a member? Public profiles live at <span className="font-mono text-muted">/@username</span>.
        </p>
      </div>
    </div>
  );
}
