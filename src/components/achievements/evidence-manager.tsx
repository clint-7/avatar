"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Link2, Loader2, Lock, RotateCcw, Send, Sparkles, Undo2 } from "lucide-react";
import { toast } from "sonner";
import type { AchievementEvidence, AchievementStatus } from "@/lib/types";
import {
  ALLOWED_EVIDENCE_EXTENSIONS,
  ALLOWED_EVIDENCE_MIME,
  EVIDENCE_MAX_BYTES,
  EVIDENCE_MAX_FILES,
  EVIDENCE_MAX_LINKS,
} from "@/lib/constants";
import { apiRequest, errorMessage } from "@/lib/client";
import { formatBytes } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { EvidenceViewer } from "./evidence-viewer";

const EDITABLE: AchievementStatus[] = ["submitted", "more_evidence_requested"];
const WITHDRAWABLE: AchievementStatus[] = ["submitted", "under_review", "more_evidence_requested"];

export function EvidenceManager({
  achievementId,
  status,
  evidence,
  isProject,
  isOwner,
}: {
  achievementId: string;
  status: AchievementStatus;
  evidence: AchievementEvidence[];
  isProject: boolean;
  isOwner: boolean;
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  if (!isOwner) return null;

  const editable = EDITABLE.includes(status);
  const withdrawable = WITHDRAWABLE.includes(status);
  const fileCount = evidence.filter((e) => e.kind === "file").length;
  const linkCount = evidence.filter((e) => e.kind === "link").length;
  const remainingFiles = Math.max(0, EVIDENCE_MAX_FILES - fileCount);
  const remainingLinks = Math.max(0, EVIDENCE_MAX_LINKS - linkCount);

  async function handleFiles(list: FileList | null) {
    if (!list || list.length === 0 || uploading) return;
    const files = Array.from(list);
    const accepted = files.slice(0, remainingFiles);
    if (files.length > remainingFiles) {
      toast.info(`Only ${remainingFiles} more file${remainingFiles === 1 ? "" : "s"} can be attached (max ${EVIDENCE_MAX_FILES}).`);
    }
    let uploaded = 0;
    for (let i = 0; i < accepted.length; i++) {
      const file = accepted[i];
      const ext = `.${(file.name.split(".").pop() ?? "").toLowerCase()}`;
      if (!ALLOWED_EVIDENCE_EXTENSIONS.includes(ext) || !ALLOWED_EVIDENCE_MIME[file.type || ""]) {
        if (!ALLOWED_EVIDENCE_EXTENSIONS.includes(ext)) {
          toast.error(`${file.name}: only PDF, JPG, PNG or WebP files are accepted.`);
          continue;
        }
      }
      if (file.size > EVIDENCE_MAX_BYTES) {
        toast.error(`${file.name} is ${formatBytes(file.size)} — the limit is 10 MB.`);
        continue;
      }
      if (file.size === 0) {
        toast.error(`${file.name} is empty.`);
        continue;
      }
      setUploading(accepted.length > 1 ? `Uploading ${i + 1} of ${accepted.length}: ${file.name}` : `Uploading ${file.name}…`);
      try {
        const form = new FormData();
        form.append("file", file);
        await apiRequest(`/api/achievements/${achievementId}/evidence`, { formData: form });
        uploaded += 1;
      } catch (error) {
        toast.error(`${file.name}: ${errorMessage(error)}`);
      }
    }
    setUploading(null);
    if (fileInput.current) fileInput.current.value = "";
    if (uploaded > 0) {
      toast.success(`${uploaded} evidence file${uploaded === 1 ? "" : "s"} attached. AI pre-assessment refreshed.`);
      router.refresh();
    }
  }

  async function addLink(event: React.FormEvent) {
    event.preventDefault();
    if (linkBusy) return;
    setLinkBusy(true);
    try {
      await apiRequest(`/api/achievements/${achievementId}/links`, { body: { url: linkUrl, label: linkLabel } });
      setLinkUrl("");
      setLinkLabel("");
      toast.success("Evidence link added.");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLinkBusy(false);
    }
  }

  async function removeEvidence(item: AchievementEvidence) {
    if (removingId) return;
    setRemovingId(item.id);
    try {
      await apiRequest(`/api/achievements/${achievementId}/evidence/${item.id}`, { method: "DELETE" });
      toast.success("Evidence removed.");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRemovingId(null);
    }
  }

  async function runAction(action: "withdraw" | "resubmit" | "toggle_project") {
    if (action === "withdraw") {
      const ok = window.confirm(
        "Withdraw this submission? It leaves the review queue and no XP is awarded. You can submit a new achievement later.",
      );
      if (!ok) return;
    }
    setActionBusy(action);
    try {
      if (action === "toggle_project") {
        const result = await apiRequest<{ isProject: boolean }>(`/api/achievements/${achievementId}/action`, { body: { action } });
        toast.success(result.isProject ? "Marked as a Project." : "Removed from Projects.");
      } else if (action === "withdraw") {
        await apiRequest(`/api/achievements/${achievementId}/action`, { body: { action } });
        toast.success("Submission withdrawn.");
      } else {
        await apiRequest(`/api/achievements/${achievementId}/action`, { body: { action } });
        toast.success("Resubmitted for review. A reviewer will take another look.");
      }
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setActionBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {editable ? (
        <>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold">Attached evidence</h3>
              <span className="text-xs text-faint">
                {fileCount}/{EVIDENCE_MAX_FILES} files · {linkCount}/{EVIDENCE_MAX_LINKS} links
              </span>
            </div>
            <EvidenceViewer
              achievementId={achievementId}
              evidence={evidence}
              emptyHint="Attach at least one file or link so a reviewer can verify this achievement."
              onRemove={removeEvidence}
              removingId={removingId}
            />
          </div>

          <div className="rounded-2xl border border-border bg-elevated/40 p-4">
            <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <FileUp className="size-4 text-[#c4b5fd]" /> Add evidence files
            </p>
            <input
              ref={fileInput}
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => void handleFiles(e.target.files)}
            />
            <Button type="button" variant="secondary" onClick={() => fileInput.current?.click()} disabled={Boolean(uploading) || remainingFiles === 0}>
              {uploading ? <Loader2 className="animate-spin" /> : <FileUp />}
              {uploading ?? (remainingFiles === 0 ? "File limit reached" : "Choose files")}
            </Button>
            <p className="mt-2 text-xs leading-relaxed text-faint">
              PDF, JPG, PNG or WebP · up to 10 MB each · max {EVIDENCE_MAX_FILES} files. Files are stored privately and only shared with reviewers
              through short-lived signed links. Files are checked by content, not just by extension.
            </p>
          </div>

          {remainingLinks > 0 ? (
            <form onSubmit={addLink} className="rounded-2xl border border-border bg-elevated/40 p-4">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <Link2 className="size-4 text-[#c4b5fd]" /> Add an evidence link
              </p>
              <div className="grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end">
                <div>
                  <Label htmlFor="evidence-url">URL</Label>
                  <Input
                    id="evidence-url"
                    type="url"
                    placeholder="https://…"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    required
                    maxLength={600}
                  />
                </div>
                <div>
                  <Label htmlFor="evidence-label">Label (optional)</Label>
                  <Input
                    id="evidence-label"
                    placeholder="Portfolio, certificate…"
                    value={linkLabel}
                    onChange={(e) => setLinkLabel(e.target.value)}
                    maxLength={80}
                  />
                </div>
                <Button type="submit" variant="secondary" disabled={linkBusy || !linkUrl.trim()}>
                  {linkBusy ? <Loader2 className="animate-spin" /> : <Link2 />} Add link
                </Button>
              </div>
            </form>
          ) : null}

          {status === "more_evidence_requested" ? (
            <Alert tone="warning" title="A reviewer wants more evidence">
              Add the requested proof above, then resubmit. You need at least one attached file or link to resubmit.
              <div className="mt-3">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => runAction("resubmit")}
                  disabled={actionBusy === "resubmit" || evidence.length === 0}
                  title={evidence.length === 0 ? "Attach at least one piece of evidence first" : undefined}
                >
                  {actionBusy === "resubmit" ? <Loader2 className="animate-spin" /> : <Send />} Resubmit for review
                </Button>
              </div>
            </Alert>
          ) : null}
        </>
      ) : null}

      {!editable ? (
        <div>
          <h3 className="mb-2 font-display text-sm font-semibold">Attached evidence</h3>
          <EvidenceViewer achievementId={achievementId} evidence={evidence} emptyHint="No evidence is attached to this submission." />
        </div>
      ) : null}

      {status === "under_review" ? (
        <Alert tone="info" title="Evidence is locked while under review">
          A reviewer is assessing this submission, so files and links cannot be changed. You can still withdraw it if you need to make corrections.
        </Alert>
      ) : null}
      {status === "approved" ? (
        <Alert tone="success" title="Verified and locked">
          This achievement was approved by a human reviewer and awarded XP. Its evidence is kept private as an audit record.
        </Alert>
      ) : null}
      {(status === "rejected" || status === "withdrawn") ? (
        <Alert tone="info" title={status === "rejected" ? "This submission was not approved" : "This submission was withdrawn"}>
          {status === "rejected"
            ? "Review the reviewer's feedback, strengthen your evidence, and submit a new achievement when you're ready. No XP was awarded."
            : "Withdrawn submissions do not appear in the review queue and cannot be resubmitted. You can submit a fresh achievement instead."}
        </Alert>
      ) : null}

      {withdrawable || status === "approved" ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          {status === "approved" ? (
            <Button type="button" variant="secondary" size="sm" onClick={() => runAction("toggle_project")} disabled={Boolean(actionBusy)}>
              {actionBusy === "toggle_project" ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {isProject ? "Remove from Projects" : "Feature as a Project"}
            </Button>
          ) : null}
          {withdrawable ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => runAction("withdraw")}
              disabled={Boolean(actionBusy)}
              className="text-danger hover:bg-danger/10 hover:text-danger"
            >
              {actionBusy === "withdraw" ? <Loader2 className="animate-spin" /> : <Undo2 />}
              Withdraw submission
            </Button>
          ) : null}
        </div>
      ) : null}

      {!editable && status === "submitted" ? (
        <p className="flex items-center gap-2 text-xs text-faint">
          <Lock className="size-3.5" /> Submitted — you can edit or withdraw until a reviewer starts.
        </p>
      ) : null}
      {status === "submitted" && editable ? (
        <p className="flex items-center gap-2 text-xs text-faint">
          <RotateCcw className="size-3.5" /> You can keep editing while the status is “Submitted”. Once a reviewer starts, evidence locks.
        </p>
      ) : null}
    </div>
  );
}
