"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { FileUp, ImagePlus, Loader2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/format";
import { Alert, Input, Select, buttonClass } from "@/components/ui";

type Progress = { name: string; progress: number; error?: string };

/** Resizes large photos in the browser (max 2000 px, JPEG) so uploads stay fast and under 4 MB. */
async function prepareImage(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  if (scale === 1 && file.size < 2.5 * 1024 * 1024 && file.type === "image/jpeg") {
    return { blob: file, width, height };
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", 0.85),
  );
  return { blob, width, height };
}

function upload(url: string, body: FormData, onProgress: (p: number) => void): Promise<{ status: number; data: { ok: boolean; code?: string } }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let data = { ok: false } as { ok: boolean; code?: string };
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* ignore */
      }
      resolve({ status: xhr.status, data });
    };
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(body);
  });
}

export function ImageUploader({ listingId, remaining }: { listingId: string; remaining: number }) {
  const { t } = useI18n();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Progress[]>([]);
  const [busy, setBusy] = useState(false);

  async function handle(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, Math.max(0, remaining));
    setBusy(true);
    setItems(list.map((f) => ({ name: f.name, progress: 0 })));
    for (const [i, file] of list.entries()) {
      const set = (patch: Partial<Progress>) => setItems((prev) => prev.map((p, j) => (j === i ? { ...p, ...patch } : p)));
      try {
        const { blob, width, height } = await prepareImage(file);
        const fd = new FormData();
        fd.append("file", blob, file.name.replace(/\.\w+$/, ".jpg"));
        fd.append("width", String(width));
        fd.append("height", String(height));
        const res = await upload(`/api/listings/${listingId}/images`, fd, (p) => set({ progress: p }));
        if (!res.data.ok) set({ error: (t.listingForm.errors as Record<string, string>)[res.data.code ?? ""] ?? t.listingForm.errors.INVALID_FILE });
        else set({ progress: 100 });
      } catch {
        set({ error: t.listingForm.errors.INVALID_FILE });
      }
    }
    setBusy(false);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div>
      <label
        className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-ink-200 bg-ink-50/60 px-6 py-8 text-center transition hover:border-ink-400 ${remaining <= 0 ? "pointer-events-none opacity-50" : ""}`}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void handle(e.dataTransfer.files);
        }}
      >
        {busy ? <Loader2 className="size-7 animate-spin text-ink-400" /> : <ImagePlus className="size-7 text-ink-400" />}
        <span className="text-sm font-semibold text-ink-900">{t.listingForm.uploadPhotos}</span>
        <span className="text-[12.5px] text-ink-500">JPEG · PNG · WebP</span>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          disabled={busy || remaining <= 0}
          onChange={(e) => void handle(e.target.files)}
        />
      </label>
      {items.length > 0 && (
        <ul className="mt-3 space-y-2">
          {items.map((p, i) => (
            <li key={i} className="text-[13px]">
              <div className="flex justify-between gap-2">
                <span className="truncate text-ink-700">{fmt(t.listingForm.uploading, { name: p.name, progress: p.progress })}</span>
                {p.error && <span className="shrink-0 text-danger">{p.error}</span>}
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-100">
                <div className={`h-full rounded-full transition-all ${p.error ? "bg-danger" : "bg-brand"}`} style={{ width: `${p.error ? 100 : p.progress}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function DocumentUploader({ listingId }: { listingId: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="grid gap-3 rounded-xl border border-ink-150 bg-ink-50/60 p-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        const file = fd.get("file") as File | null;
        if (!file || file.size === 0 || file.size > 4 * 1024 * 1024) {
          setError(t.listingForm.errors.INVALID_FILE);
          return;
        }
        setError(null);
        setProgress(0);
        try {
          const res = await upload(`/api/listings/${listingId}/documents`, fd, setProgress);
          if (!res.data.ok) setError(t.listingForm.errors.INVALID_FILE);
          else {
            form.reset();
            router.refresh();
          }
        } catch {
          setError(t.common.errorGeneric);
        } finally {
          setProgress(null);
        }
      }}
    >
      <div className="sm:col-span-2">
        <label className="mb-1.5 block text-[13px] font-semibold text-ink-800" htmlFor="doc-title">
          {t.listingForm.docTitle}
        </label>
        <Input id="doc-title" name="title" required minLength={2} maxLength={120} />
      </div>
      <div>
        <label className="mb-1.5 block text-[13px] font-semibold text-ink-800" htmlFor="doc-type">
          {t.listingForm.docType}
        </label>
        <Select id="doc-type" name="docType" defaultValue="SERVICE_HISTORY">
          {Object.entries(t.docTypes).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <label className="mb-1.5 block text-[13px] font-semibold text-ink-800" htmlFor="doc-visibility">
          {t.listingForm.visibility}
        </label>
        <Select id="doc-visibility" name="visibility" defaultValue="VERIFIED_COMPANIES">
          {Object.entries(t.docVisibility).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>
      <div className="sm:col-span-2">
        <input
          name="file"
          type="file"
          required
          accept="application/pdf,image/jpeg,image/png"
          className="block w-full text-sm text-ink-600 file:mr-3 file:rounded-md file:border-0 file:bg-ink-950 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
        />
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button type="submit" disabled={progress !== null} className={buttonClass("primary")}>
          {progress !== null ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}
          {progress !== null ? `${progress} %` : t.listingForm.uploadDocument}
        </button>
        <span className="text-[12.5px] text-ink-500">{t.listingForm.documentsHelp}</span>
      </div>
      {error && (
        <Alert tone="danger" className="sm:col-span-2">
          {error}
        </Alert>
      )}
    </form>
  );
}
