import { createHash } from "node:crypto";

export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024; // 4 MB (fits within Vercel serverless body limits)

export type AllowedDocumentMime =
  "application/pdf" | "image/jpeg" | "image/png" | "image/webp";

const EXT_FOR_MIME: Record<AllowedDocumentMime, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const ALLOWED_CLAIM_MIMES = new Set<string>([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/octet-stream",
  "",
]);

export class FileValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FileValidationError";
  }
}

export function sniffAllowedDocumentMime(
  bytes: Uint8Array,
): AllowedDocumentMime | null {
  if (bytes.byteLength < 12) {
    // Minimal header checks need up to 12 bytes (RIFF....WEBP); PDFs/PNGs/JPEGs also exceed 12 bytes in practice
    if (
      bytes.byteLength >= 5 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d
    ) {
      return "application/pdf";
    }
    return null;
  }

  // %PDF-
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "application/pdf";
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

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
    return "image/png";
  }

  // WEBP: RIFF....WEBP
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
    return "image/webp";
  }

  return null;
}

export function sanitizeDocumentFilename(
  rawName: string,
  mimeType: AllowedDocumentMime,
): string {
  const baseOnly = rawName.split(/[/\\]/).pop() ?? "document";
  const dotIdx = baseOnly.lastIndexOf(".");
  const rawStem = dotIdx > 0 ? baseOnly.slice(0, dotIdx) : baseOnly;
  const cleanStem =
    rawStem
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "document";
  return `${cleanStem}.${EXT_FOR_MIME[mimeType]}`;
}

export function validateResidentDocumentBuffer(params: {
  bytes: Uint8Array;
  originalName: string;
  claimedMimeType?: string | null;
}) {
  if (params.bytes.byteLength === 0) {
    throw new FileValidationError("Uploaded file is empty.");
  }
  if (params.bytes.byteLength > MAX_DOCUMENT_BYTES) {
    throw new FileValidationError(
      "File exceeds the maximum allowed size of 4 MB.",
    );
  }

  const claimed = (params.claimedMimeType ?? "").trim().toLowerCase();
  if (!ALLOWED_CLAIM_MIMES.has(claimed)) {
    throw new FileValidationError(
      "Unsupported file type. Only PDF, JPG, PNG, and WEBP files are allowed.",
    );
  }

  const detectedMime = sniffAllowedDocumentMime(params.bytes);
  if (!detectedMime) {
    throw new FileValidationError(
      "File content failed signature verification. Upload a valid PDF, JPG, PNG, or WEBP file.",
    );
  }

  const normalizedClaimed = claimed === "image/jpg" ? "image/jpeg" : claimed;
  if (
    normalizedClaimed &&
    normalizedClaimed !== "application/octet-stream" &&
    normalizedClaimed !== detectedMime
  ) {
    throw new FileValidationError(
      "Declared file type does not match the file's actual contents.",
    );
  }

  const sha256 = createHash("sha256").update(params.bytes).digest("hex");
  const fileName = sanitizeDocumentFilename(params.originalName, detectedMime);

  return {
    mimeType: detectedMime,
    fileName,
    byteSize: params.bytes.byteLength,
    sha256,
  };
}
