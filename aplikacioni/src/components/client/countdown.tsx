"use client";

import { useEffect, useState } from "react";
import { cn } from "@/components/ui";

function split(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

/**
 * Countdown to a server-provided end time. `serverOffsetMs` corrects the local clock
 * (server time − client time) so all bidders see the same remaining time.
 */
export function Countdown({
  to,
  serverOffsetMs = 0,
  endedLabel,
  className,
  compact,
  onEnd,
}: {
  to: string;
  serverOffsetMs?: number;
  endedLabel: string;
  className?: string;
  compact?: boolean;
  onEnd?: () => void;
}) {
  const target = new Date(to).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now() + serverOffsetMs);
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [serverOffsetMs]);
  const remaining = now === null ? null : target - now;
  useEffect(() => {
    if (remaining !== null && remaining <= 0) onEnd?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining !== null && remaining <= 0]);
  if (remaining === null) return <span className={cn("num", className)}>—</span>;
  if (remaining <= 0) return <span className={cn("num", className)}>{endedLabel}</span>;
  const { d, h, m, s } = split(remaining);
  const urgent = remaining < 60 * 60_000;
  const text = d > 0 ? `${d}d ${h}h ${compact ? "" : `${String(m).padStart(2, "0")}m`}` : `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  return (
    <span className={cn("num", urgent && "text-danger", className)} suppressHydrationWarning>
      {text.trim()}
    </span>
  );
}
