"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/format";
import { cn } from "@/components/ui";

export type GalleryImage = { id: string; url: string; caption: string | null; credit: string | null };

/** Listing photo gallery with thumbnails, keyboard navigation, swipe and a fullscreen view. */
export function Gallery({ images, title }: { images: GalleryImage[]; title: string }) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const [full, setFull] = useState(false);
  const [touchX, setTouchX] = useState<number | null>(null);
  const count = images.length;
  const go = useCallback((d: number) => setIndex((i) => (i + d + count) % count), [count]);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [full, go]);

  if (count === 0) return <div className="aspect-[4/3] rounded-[var(--radius-card)] bg-ink-100" />;
  const current = images[index];

  const stage = (isFull: boolean) => (
    <div
      className={cn("relative overflow-hidden bg-ink-950", isFull ? "h-full w-full" : "aspect-[4/3] rounded-[var(--radius-card)]")}
      onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX === null) return;
        const dx = e.changedTouches[0].clientX - touchX;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        setTouchX(null);
      }}
    >
      <Image
        key={current.id}
        src={current.url}
        alt={current.caption ?? title}
        fill
        priority={index === 0}
        sizes={isFull ? "100vw" : "(min-width: 1024px) 60vw, 100vw"}
        className={cn("animate-[fade-up_0.3s_ease-out]", isFull ? "object-contain" : "object-cover")}
      />
      {count > 1 && (
        <>
          <button type="button" onClick={() => go(-1)} aria-label={t.common.previous} className="absolute top-1/2 left-3 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink-950 shadow transition hover:bg-white">
            <ChevronLeft className="size-5" />
          </button>
          <button type="button" onClick={() => go(1)} aria-label={t.common.next} className="absolute top-1/2 right-3 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink-950 shadow transition hover:bg-white">
            <ChevronRight className="size-5" />
          </button>
        </>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-ink-950/80 to-transparent px-4 pt-10 pb-3 text-white">
        <div className="min-w-0 text-[12.5px]">
          {current.caption && <p className="truncate font-medium">{current.caption}</p>}
          {current.credit && <p className="truncate text-[11px] text-ink-300">{t.machine.photosBy}: {current.credit}</p>}
        </div>
        <span className="num shrink-0 rounded-md bg-ink-950/60 px-2 py-1 text-[11.5px]">
          {fmt(t.machine.gallery, { index: index + 1, count })}
        </span>
      </div>
      {!isFull && (
        <button type="button" onClick={() => setFull(true)} aria-label="Fullscreen" className="absolute top-3 right-3 grid size-9 place-items-center rounded-lg bg-white/90 text-ink-900 shadow hover:bg-white">
          <Expand className="size-4" />
        </button>
      )}
    </div>
  );

  return (
    <div>
      {stage(false)}
      {count > 1 && (
        <div className="scrollbar-none mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={fmt(t.machine.gallery, { index: i + 1, count })}
              aria-current={i === index}
              className={cn(
                "relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-lg ring-2 transition",
                i === index ? "ring-brand" : "opacity-70 ring-transparent hover:opacity-100",
              )}
            >
              <Image src={img.url} alt="" fill sizes="96px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
      {full && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[80] bg-ink-950">
          {stage(true)}
          <button type="button" onClick={() => setFull(false)} aria-label={t.common.close} className="absolute top-4 right-4 grid size-11 place-items-center rounded-full bg-white text-ink-950 shadow">
            <X className="size-5" />
          </button>
        </div>
      )}
    </div>
  );
}
