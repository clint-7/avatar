"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, errorMessage } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function FollowButton({
  username,
  initialFollowing,
  followersCount,
  size = "sm",
  className,
  disabled = false,
  disabledReason,
  onChange,
}: {
  username: string;
  initialFollowing: boolean;
  followersCount?: number;
  size?: "sm" | "md" | "lg";
  className?: string;
  disabled?: boolean;
  disabledReason?: string;
  onChange?: (following: boolean) => void;
}) {
  const router = useRouter();
  const [following, setFollowing] = useState(initialFollowing);
  const [count, setCount] = useState(followersCount);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (busy || disabled) return;
    setBusy(true);
    try {
      const result = await apiRequest<{ following: boolean; followersCount: number }>("/api/follow", {
        body: { username },
      });
      setFollowing(result.following);
      setCount(result.followersCount);
      onChange?.(result.following);
      toast.success(result.following ? `You now follow @${username}` : `You unfollowed @${username}`);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const label = following ? "Following" : count !== undefined ? `Follow · ${count}` : "Follow";

  return (
    <Button
      type="button"
      size={size}
      variant={following ? "secondary" : "default"}
      onClick={toggle}
      disabled={busy || disabled}
      title={disabled ? disabledReason : undefined}
      className={cn(className)}
      aria-pressed={following}
    >
      {busy ? <Loader2 className="animate-spin" /> : following ? <UserCheck /> : <UserPlus />}
      {label}
    </Button>
  );
}
