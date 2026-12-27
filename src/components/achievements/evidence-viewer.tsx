"use client";

import { useState } from "react";
import { FileImage, FileText, ExternalLink, Eye, Link2, Loader2, Lock, Paperclip, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { AchievementEvidence } from "@/lib/types";
import { apiRequest, errorMessage } from "@/lib/client";
import { formatBytes } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";

function isImage(mime: string | null) {
  return Boolean(mime && mime.startsWith("image/"));
}

/**
 * Private evidence list for owners and reviewers. Files are never exposed by
 * public URL: each open fetches a fresh, short-lived signed URL from the API.
 */
export function EvidenceViewer({
  achievementId,
  evidence,
  emptyHint = "No evidence has been attached.",
  onRemove,
  removingId,
}: {
  achievementId: string;
  evidence: AchievementEvidence[];
  emptyHint?: string;
  onRemove?: (item: AchievementEvidence) => void;
  removingId?: string | null;
}) {
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; item: AchievementEvidence } | null>(null);

  async function open(item: AchievementEvidence) {
    setLoadingId(item.id);
    try {
      const result = await apiRequest<{ url: string }>(`/api/achievements/${achievementId}/evidence/${item.id}/url`);
      if (isImage(item.mimeType)) {
        setPreview({ url: result.url, item });
      } else {
        // Open the signed link in a new tab; if popups are blocked, show it inline instead.
        const win = window.open(result.url, "_blank", "noopener,noreferrer");
        if (!win) setPreview({ url: result.url, item });
      }
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoadingId(null);
    }
  }

  if (evidence.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">
        <Lock className="mx-auto mb-2 size-4 text-faint" />
        {emptyHint}
      </div>
    );
  }

  return (
    <>
      <ul className="flex flex-col gap-2">
        {evidence.map((item) => (
          <li key={item.id} className="flex items-center gap-3 rounded-xl border border-border bg-elevated/50 px-3 py-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-background-soft text-muted">
              {item.kind === "link" ? <Link2 className="size-4" /> : isImage(item.mimeType) ? <FileImage className="size-4" /> : <FileText className="size-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{item.label || item.fileName || "Evidence link"}</p>
              <p className="truncate text-xs text-faint">
                {item.kind === "file" ? `${item.fileName ?? "file"} · ${formatBytes(item.sizeBytes)}` : item.linkUrl}
              </p>
            </div>
            {item.kind === "file" ? (
              <Button type="button" size="sm" variant="secondary" onClick={() => open(item)} disabled={loadingId === item.id}>
                {loadingId === item.id ? <Loader2 className="animate-spin" /> : <Eye />}
                View
              </Button>
            ) : item.linkUrl ? (
              <Button asChild size="sm" variant="secondary">
                <a href={item.linkUrl} target="_blank" rel="noopener noreferrer nofollow">
                  <ExternalLink /> Open
                </a>
              </Button>
            ) : null}
            {onRemove ? (
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                onClick={() => onRemove(item)}
                disabled={removingId === item.id}
                aria-label={`Remove ${item.label || item.fileName || "evidence"}`}
                className="text-faint hover:text-danger"
              >
                {removingId === item.id ? <Loader2 className="animate-spin" /> : <Trash2 />}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      <Dialog open={Boolean(preview)} onOpenChange={(open) => !open && setPreview(null)}>
        {preview ? (
          <DialogContent
            title={preview.item.label || preview.item.fileName || "Evidence preview"}
            description="Private evidence — the link expires in 2 minutes and only works for authorised viewers."
            className="max-w-3xl"
          >
            <div className="overflow-hidden rounded-xl border border-border bg-black">
              {isImage(preview.item.mimeType) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview.url} alt={preview.item.label || "Evidence image"} className="max-h-[65dvh] w-full object-contain" />
              ) : (
                <iframe src={preview.url} title={preview.item.fileName ?? "Evidence document"} className="h-[65dvh] w-full bg-white" />
              )}
            </div>
            <div className="flex items-center justify-between gap-3">
              <Badge variant="secondary" className="gap-1">
                <Paperclip className="size-3" /> {formatBytes(preview.item.sizeBytes)}
              </Badge>
              <Button asChild variant="secondary" size="sm">
                <a href={preview.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink /> Open in new tab
                </a>
              </Button>
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
