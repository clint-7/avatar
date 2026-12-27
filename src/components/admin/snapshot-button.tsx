"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, errorMessage } from "@/lib/client";
import { Button } from "@/components/ui/button";

/** Generates the periodic leaderboard snapshot set (global + category boards). */
export function SnapshotButton({ size = "sm", variant = "secondary" }: { size?: "sm" | "md"; variant?: "secondary" | "outline" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await apiRequest<{ snapshots: number }>("/api/admin/snapshots", { method: "POST" });
      toast.success(`Saved ${result.snapshots} leaderboard snapshot${result.snapshots === 1 ? "" : "s"}.`);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" size={size} variant={variant} onClick={run} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" /> : <Camera />} Generate snapshots
    </Button>
  );
}
