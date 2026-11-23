import "server-only";
import { createHash } from "node:crypto";
import { del, put } from "@vercel/blob";
import { db } from "@/lib/db";
import { storedFiles } from "@/lib/db/schema";
import { sniffMime } from "./file-types";

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;

type Kind = "image" | "document";
const ALLOWED: Record<Kind, string[]> = {
  image: ["image/jpeg", "image/png", "image/webp"],
  document: ["application/pdf", "image/jpeg", "image/png"],
};

export type ValidatedFile = { buffer: Buffer; mime: string; name: string; size: number; sha256: string };

/** Validates size and the real file type (magic bytes). The browser-supplied MIME type is never trusted. */
export async function validateUpload(
  file: File | null | string,
  kind: Kind,
): Promise<ValidatedFile | { error: "INVALID_FILE" }> {
  if (!file || typeof file === "string" || file.size === 0) return { error: "INVALID_FILE" };
  const max = kind === "image" ? MAX_IMAGE_BYTES : MAX_DOCUMENT_BYTES;
  if (file.size > max) return { error: "INVALID_FILE" };
  const buffer = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(buffer);
  if (!mime || !ALLOWED[kind].includes(mime)) return { error: "INVALID_FILE" };
  const name = (file.name || "upload").replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120);
  return { buffer, mime, name, size: buffer.length, sha256: createHash("sha256").update(buffer).digest("hex") };
}

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/**
 * Public listing photos go to Vercel Blob (CDN) when configured; otherwise they are stored in
 * Postgres and served by /api/files/[id]. Returns the stored-file id and its public URL.
 */
export async function storePublicImage(
  file: ValidatedFile,
  meta: { companyId: string; userId: string; purpose: "LISTING_IMAGE" | "COMPANY_LOGO" },
): Promise<{ id: string; url: string }> {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`listings/${meta.companyId}/${file.sha256.slice(0, 16)}.${EXT[file.mime]}`, file.buffer, {
      access: "public",
      contentType: file.mime,
      addRandomSuffix: true,
      cacheControlMaxAge: 60 * 60 * 24 * 365,
    });
    const [row] = await db
      .insert(storedFiles)
      .values({
        ownerCompanyId: meta.companyId,
        uploadedBy: meta.userId,
        purpose: meta.purpose,
        storage: "BLOB",
        url: blob.url,
        mimeType: file.mime,
        sizeBytes: file.size,
        originalName: file.name,
        sha256: file.sha256,
      })
      .returning({ id: storedFiles.id });
    return { id: row.id, url: blob.url };
  }
  const [row] = await db
    .insert(storedFiles)
    .values({
      ownerCompanyId: meta.companyId,
      uploadedBy: meta.userId,
      purpose: meta.purpose,
      storage: "DATABASE",
      data: file.buffer,
      mimeType: file.mime,
      sizeBytes: file.size,
      originalName: file.name,
      sha256: file.sha256,
    })
    .returning({ id: storedFiles.id });
  return { id: row.id, url: `/api/files/${row.id}` };
}

/** Private documents never get a public URL; they are served only by the authorised /api/files route. */
export async function storePrivateDocument(
  file: ValidatedFile,
  meta: {
    companyId: string;
    userId: string;
    purpose: "LISTING_DOCUMENT" | "INSPECTION_PDF" | "VERIFICATION_DOCUMENT";
  },
): Promise<{ id: string }> {
  const [row] = await db
    .insert(storedFiles)
    .values({
      ownerCompanyId: meta.companyId,
      uploadedBy: meta.userId,
      purpose: meta.purpose,
      storage: "DATABASE",
      data: file.buffer,
      mimeType: file.mime,
      sizeBytes: file.size,
      originalName: file.name,
      sha256: file.sha256,
    })
    .returning({ id: storedFiles.id });
  return { id: row.id };
}

export async function deleteBlobIfAny(url: string | null): Promise<void> {
  if (url && process.env.BLOB_READ_WRITE_TOKEN && url.includes(".blob.vercel-storage.com")) {
    await del(url).catch(() => undefined);
  }
}
