import { EVIDENCE_MAX_BYTES } from "@/lib/constants";
import { sha256Hex } from "./crypto";

export type EvidenceFileType = "pdf" | "jpg" | "png" | "webp";

export interface ValidatedEvidenceFile {
  ext: EvidenceFileType;
  mime: string;
  size: number;
  sha256: string;
  safeName: string;
}

export type EvidenceValidation = { ok: true; file: ValidatedEvidenceFile } | { ok: false; error: string };

const MIME_BY_TYPE: Record<EvidenceFileType, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

const EXTENSIONS_BY_TYPE: Record<EvidenceFileType, string[]> = {
  pdf: [".pdf"],
  jpg: [".jpg", ".jpeg"],
  png: [".png"],
  webp: [".webp"],
};

/** Inspect magic bytes — never trust the client-supplied MIME type or extension. */
export function detectEvidenceType(bytes: Uint8Array): EvidenceFileType | null {
  if (bytes.length < 12) return null;
  // PDF: %PDF-
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) {
    return "pdf";
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }
  return null;
}

function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "evidence";
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_").trim();
  return (cleaned || "evidence").slice(0, 120);
}

/**
 * Validate a single evidence upload: size, extension, declared MIME and magic bytes.
 * Returns the canonical extension, MIME type and SHA-256 fingerprint.
 */
export function validateEvidenceFile(input: {
  name?: string | null;
  declaredType?: string | null;
  bytes: Uint8Array;
}): EvidenceValidation {
  const bytes = input.bytes;
  if (!bytes || bytes.length === 0) return { ok: false, error: "The file is empty." };
  if (bytes.length > EVIDENCE_MAX_BYTES) {
    return { ok: false, error: `Files must be ${Math.round(EVIDENCE_MAX_BYTES / (1024 * 1024))} MB or smaller.` };
  }

  const name = sanitizeFileName(input.name ?? "evidence");
  const dot = name.lastIndexOf(".");
  const extension = dot >= 0 ? name.slice(dot).toLowerCase() : "";
  const detected = detectEvidenceType(bytes);
  if (!detected) {
    return { ok: false, error: "Unsupported file content. Upload a PDF, JPG, PNG or WebP document." };
  }

  const allowedExtensions = EXTENSIONS_BY_TYPE[detected];
  if (!extension || !allowedExtensions.includes(extension)) {
    return {
      ok: false,
      error: `The file extension does not match its content (expected ${allowedExtensions.join(" or ")} for a ${detected.toUpperCase()} file).`,
    };
  }

  const declared = (input.declaredType ?? "").split(";")[0].trim().toLowerCase();
  const expectedMime = MIME_BY_TYPE[detected];
  const generic = declared === "" || declared === "application/octet-stream";
  if (!generic && declared !== expectedMime) {
    return { ok: false, error: "The declared file type does not match the file's actual content." };
  }

  return {
    ok: true,
    file: {
      ext: detected,
      mime: expectedMime,
      size: bytes.length,
      sha256: sha256Hex(bytes),
      safeName: name,
    },
  };
}
