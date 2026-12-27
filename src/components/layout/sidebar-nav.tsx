"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { UserRole } from "@/lib/types";
import { cn } from "@/lib/utils";
import { visibleSections } from "./nav";
import { NavIcon } from "./nav-icon";

export function SidebarNav({
  role,
  unread,
  onNavigate,
}: {
  role: UserRole;
  unread: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const sections = visibleSections(role);

  return (
    <nav className="flex flex-col gap-6" aria-label="Main navigation">
      {sections.map((section) => (
        <div key={section.title}>
          <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-faint">{section.title}</p>
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all",
                      active
                        ? "bg-primary-soft text-foreground shadow-[inset_0_0_0_1px_rgba(139,92,246,0.28)]"
                        : "text-muted hover:bg-elevated hover:text-foreground",
                    )}
                  >
                    <NavIcon
                      name={item.icon}
                      className={cn("size-[18px] shrink-0 transition-colors", active ? "text-[#c4b5fd]" : "text-faint group-hover:text-muted")}
                    />
                    <span className="truncate">{item.label}</span>
                    {item.badge === "unread" && unread > 0 ? (
                      <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                        {unread > 99 ? "99+" : unread}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
