"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";

const LINKS = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#avatars", label: "Avatars" },
  { href: "/people", label: "Benchmarks" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/search", label: "Search" },
];

export function PublicHeader({
  user,
}: {
  user: { username: string; displayName: string; avatarUrl: string } | null;
}) {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-white/8 bg-background/70 backdrop-blur-xl">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-[linear-gradient(90deg,transparent,rgba(139,92,246,0.5),rgba(56,189,248,0.35),transparent)]" />
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Logo href="/" />
        <nav className="ml-4 hidden items-center gap-1 lg:flex" aria-label="Public navigation">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-white/[0.06] hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-2 md:flex">
          {user ? (
            <>
              <Link
                href="/dashboard"
                className="flex items-center gap-2 rounded-xl border border-white/8 bg-white/[0.04] px-2.5 py-1.5 text-sm font-semibold transition-colors hover:bg-white/[0.08]"
              >
                <Avatar name={user.displayName} avatarUrl={user.avatarUrl} size="sm" />
                Dashboard
              </Link>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/register">Create your identity</Link>
              </Button>
            </>
          )}
        </div>
        <button
          type="button"
          className="ml-auto grid size-9 cursor-pointer place-items-center rounded-xl border border-border text-muted md:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
        >
          {open ? <X className="size-4" /> : <Menu className="size-4" />}
        </button>
      </div>
      {open ? (
        <div className="border-t border-border bg-background px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile public navigation">
            {LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-muted hover:bg-elevated hover:text-foreground"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
            {user ? (
              <Button asChild>
                <Link href="/dashboard" onClick={() => setOpen(false)}>
                  Open dashboard
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="secondary">
                  <Link href="/login" onClick={() => setOpen(false)}>
                    Sign in
                  </Link>
                </Button>
                <Button asChild>
                  <Link href="/register" onClick={() => setOpen(false)}>
                    Create your identity
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="relative border-t border-white/8 bg-background-soft/80">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(139,92,246,0.4),transparent)]" />
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo href="/" size="sm" />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">
            Build your identity. Prove your achievements. Level up in real life. Your avatar evolves with what you actually accomplish.
          </p>
          <p className="mt-3 max-w-xs text-xs leading-relaxed text-faint">
            XP is only awarded after human review. AI pre-assessment supports reviewers and never approves submissions. Cosmetics are earned, never sold.
          </p>
        </div>
        <FooterCol
          title="Explore"
          links={[
            { href: "/leaderboard", label: "Global leaderboard" },
            { href: "/leaderboard/category", label: "Category leaderboard" },
            { href: "/people", label: "Benchmark profiles" },
            { href: "/discover", label: "Discover people" },
          ]}
        />
        <FooterCol
          title="Members"
          links={[
            { href: "/register", label: "Create your identity" },
            { href: "/login", label: "Sign in" },
            { href: "/missions", label: "Daily missions" },
            { href: "/skills", label: "Skill tree" },
          ]}
        />
        <FooterCol
          title="Trust"
          links={[
            { href: "/#how-it-works", label: "How verification works" },
            { href: "/#xp-engine", label: "XP engine" },
            { href: "/#avatars", label: "Avatar unlocks" },
            { href: "/people", label: "Benchmark disclaimers" },
          ]}
        />
      </div>
      <div className="border-t border-white/8 px-4 py-5 text-center text-xs text-faint">
        © {new Date().getFullYear()} AVATAR. Your real-life achievements shape your digital identity.
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-faint">{title}</p>
      <ul className="flex flex-col gap-2">
        {links.map((l) => (
          <li key={l.href + l.label}>
            <Link href={l.href} className="text-sm text-muted transition-colors hover:text-foreground">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
