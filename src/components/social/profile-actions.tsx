"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldOff, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, errorMessage } from "@/lib/client";
import { Button } from "@/components/ui/button";

/** Block / unblock a member from a public profile. Blocking works both ways and hides content. */
export function BlockButton({
  username,
  initialBlocked,
  size = "sm",
  variant = "ghost",
  className,
}: {
  username: string;
  initialBlocked: boolean;
  size?: "sm" | "md";
  variant?: "ghost" | "secondary";
  className?: string;
}) {
  const router = useRouter();
  const [blocked, setBlocked] = useState(initialBlocked);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (busy) return;
    if (!blocked) {
      const ok = window.confirm(
        `Block @${username}? You won't see each other's content, and neither of you can follow or interact with the other. You can unblock them anytime from their profile.`,
      );
      if (!ok) return;
    }
    setBusy(true);
    try {
      const action = blocked ? "unblock" : "block";
      const result = await apiRequest<{ blocked: boolean }>("/api/block", { body: { username, action } });
      setBlocked(result.blocked);
      toast.success(result.blocked ? `You blocked @${username}.` : `You unblocked @${username}.`);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" size={size} variant={variant} onClick={toggle} disabled={busy} className={className}>
      {busy ? <Loader2 className="animate-spin" /> : blocked ? <ShieldCheck /> : <ShieldOff />}
      {blocked ? "Unblock" : "Block"}
    </Button>
  );
}
