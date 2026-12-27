"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import type { UserRole } from "@/lib/types";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Logo } from "@/components/logo";
import { SidebarNav } from "./sidebar-nav";

export function MobileMenu({ role, unread }: { role: UserRole; unread: number }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="grid size-9 cursor-pointer place-items-center rounded-xl border border-border bg-card text-muted transition-colors hover:text-foreground lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="size-4" />
        </button>
      </DialogTrigger>
      <DialogContent title="Navigate" className="left-3 top-3 h-[calc(100dvh-1.5rem)] w-[min(20rem,calc(100vw-1.5rem))] max-w-none translate-x-0 translate-y-0 content-start overflow-y-auto">
        <div className="-mt-2">
          <Logo size="sm" href="/dashboard" />
        </div>
        <SidebarNav role={role} unread={unread} onNavigate={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
