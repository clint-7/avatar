"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { ApiClientError, apiRequest, errorMessage } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/input";

/**
 * Claim request form for a curated public-figure profile. Submitting creates a
 * pending claim that an admin must review and approve by hand.
 */
export function ClaimForm({
  slug,
  figureName,
  defaultEmail,
}: {
  slug: string;
  figureName: string;
  defaultEmail: string;
}) {
  const router = useRouter();
  const [relationship, setRelationship] = useState<"self" | "authorized_representative">("self");
  const [statement, setStatement] = useState("");
  const [contactEmail, setContactEmail] = useState(defaultEmail);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setErrors({});
    setFormError(null);
    if (statement.trim().length < 20) {
      setErrors({ statement: ["Tell us briefly how you can verify this claim (at least 20 characters)."] });
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/api/claims/${slug}`, {
        body: { relationship, statement: statement.trim(), contactEmail: contactEmail.trim() },
      });
      toast.success("Claim submitted", {
        description: "An admin will review your verification details. You'll get a notification when a decision is made.",
      });
      setStatement("");
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) setErrors(error.fieldErrors);
      setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div>
        <Label htmlFor="claim-relationship">Your relationship to {figureName}</Label>
        <Select
          id="claim-relationship"
          value={relationship}
          onChange={(e) => setRelationship(e.target.value as "self" | "authorized_representative")}
          disabled={busy}
          aria-invalid={Boolean(errors.relationship)}
        >
          <option value="self">I am this person</option>
          <option value="authorized_representative">I am authorised to represent them (agent, family, estate, organisation)</option>
        </Select>
        <FieldError>{errors.relationship?.[0]}</FieldError>
      </div>

      <div>
        <Label htmlFor="claim-email">Contact email</Label>
        <Input
          id="claim-email"
          type="email"
          autoComplete="email"
          value={contactEmail}
          onChange={(e) => setContactEmail(e.target.value)}
          placeholder="you@example.com"
          disabled={busy}
          aria-invalid={Boolean(errors.contactEmail)}
        />
        <FieldError>{errors.contactEmail?.[0]}</FieldError>
        <FieldHint>Used only by admins to verify this claim. It is never shown on your profile.</FieldHint>
      </div>

      <div>
        <Label htmlFor="claim-statement">How can we verify this?</Label>
        <Textarea
          id="claim-statement"
          value={statement}
          onChange={(e) => setStatement(e.target.value)}
          placeholder="Link to an official website, verified social account, or explain what documentation you can provide…"
          maxLength={1000}
          disabled={busy}
          aria-invalid={Boolean(errors.statement)}
          className="min-h-28"
        />
        <div className="flex justify-between gap-2">
          <FieldError>{errors.statement?.[0]}</FieldError>
          <span className="ml-auto shrink-0 text-[11px] text-faint">{statement.length}/1000</span>
        </div>
      </div>

      {formError ? (
        <p className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{formError}</p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="flex items-start gap-1.5 text-xs leading-relaxed text-faint">
          <BadgeCheck className="mt-0.5 size-3.5 shrink-0" /> Claims are reviewed manually. Submitting a claim does not change the profile until approved.
        </p>
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Send />} Submit claim for review
        </Button>
      </div>
    </form>
  );
}
