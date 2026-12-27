"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronDown, LogOut, Settings, User, Shield, ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import type { SessionUser } from "@/lib/types";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function UserMenu({ user }: { user: SessionUser }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!res.ok) throw new Error("Logout failed");
      toast.success("Signed out. See you soon.");
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Could not sign out. Please try again.");
      setBusy(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-card py-1 pl-1 pr-2 transition-colors hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          aria-label="Account menu"
        >
          <Avatar name={user.displayName} avatarUrl={user.avatarUrl} size="sm" />
          <span className="hidden max-w-28 truncate text-[13px] font-semibold sm:block">{user.displayName}</span>
          <ChevronDown className="size-3.5 text-faint" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        <DropdownMenuLabel className="normal-case tracking-normal">
          <span className="block truncate text-sm font-semibold text-foreground">{user.displayName}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-xs font-normal text-muted">
            @{user.username} · Lv {user.level} {user.isDemo ? <DemoBadge /> : null}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/@${user.username}`}>
            <User /> Public profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings /> Settings
          </Link>
        </DropdownMenuItem>
        {(user.role === "reviewer" || user.role === "admin") && (
          <DropdownMenuItem asChild>
            <Link href="/reviews">
              <ClipboardCheck /> Review queue
            </Link>
          </DropdownMenuItem>
        )}
        {user.role === "admin" && (
          <DropdownMenuItem asChild>
            <Link href="/admin">
              <Shield /> Admin console
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={(e) => { e.preventDefault(); if (!busy) void logout(); }} className="text-danger data-[highlighted]:bg-danger/10 [&_svg]:text-danger">
          <LogOut /> {busy ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
