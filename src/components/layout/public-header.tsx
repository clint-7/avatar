"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";

const LINKS = [
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/people", label: "Famous people" },
  { href: "/discover", label: "Discover" },
  { href: "/search", label: "Search" },
];

export function PublicHeader({
  user,
}: {
  user: { username: string; displayName: string; avatarUrl: string } | null;
}) {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Logo href="/" />
        <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Public navigation">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-elevated hover:text-foreground"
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
                className="flex items-center gap-2 rounded-xl px-2 py-1 text-sm font-semibold transition-colors hover:bg-elevated"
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
                <Link href="/register">Start climbing — it&apos;s free</Link>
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
                    Start climbing — it&apos;s free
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
    <footer className="border-t border-border bg-background-soft">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo href="/" size="sm" />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">
            Turn real-world accomplishments into verified XP, levels and a living achievement portfolio.
          </p>
          <p className="mt-3 text-xs leading-relaxed text-faint">
            XP is only awarded after human review. AI pre-assessment supports reviewers and never approves submissions.
          </p>
        </div>
        <FooterCol
          title="Explore"
          links={[
            { href: "/leaderboard", label: "Global leaderboard" },
            { href: "/leaderboard/category", label: "Category leaderboard" },
            { href: "/people", label: "Famous people" },
            { href: "/discover", label: "Discover people" },
          ]}
        />
        <FooterCol
          title="Members"
          links={[
            { href: "/register", label: "Create account" },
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
            { href: "/people", label: "Public figure disclaimers" },
          ]}
        />
      </div>
      <div className="border-t border-border px-4 py-5 text-center text-xs text-faint">
        © {new Date().getFullYear()} AVATAR. Built for people who document what they actually do.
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
