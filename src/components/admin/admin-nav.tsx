"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, BookOpenCheck, Flag, Gauge, Landmark, ScrollText, Users, Wallet } from "lucide-react";
import type { UserRole } from "@/lib/types";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/admin", label: "Overview", icon: Gauge, exact: true, roles: ["admin"] },
  { href: "/admin/users", label: "Users", icon: Users, roles: ["admin"] },
  { href: "/admin/economy", label: "XP economy", icon: Wallet, roles: ["admin"] },
  { href: "/admin/taxonomy", label: "Taxonomy", icon: BookOpenCheck, roles: ["admin"] },
  { href: "/admin/figures", label: "Figures & claims", icon: Landmark, roles: ["admin"] },
  { href: "/admin/moderation", label: "Moderation", icon: Flag, roles: ["moderator", "admin"] },
  { href: "/admin/audit", label: "Audit log", icon: ScrollText, roles: ["admin"] },
] as const;

export function AdminNav({ role }: { role: UserRole }) {
  const pathname = usePathname();
  const tabs = TABS.filter((t) => (t.roles as readonly string[]).includes(role));
  return (
    <nav aria-label="Staff sections" className="scrollbar-none -mx-1 flex gap-1 overflow-x-auto pb-1">
      {tabs.map((tab) => {
        const exact = "exact" in tab && tab.exact;
        const active = exact ? pathname === tab.href : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-semibold transition-colors",
              active
                ? "border-primary/50 bg-primary-soft text-foreground"
                : "border-transparent text-muted hover:border-border hover:bg-elevated/60 hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-warning">
      <Activity className="size-3" /> Staff only
    </span>
  );
}
