"use client";

import { useEffect, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { useOnline } from "./online";

/**
 * Registers the service worker and handles updates: when a new version is waiting,
 * the user decides when to reload (no unexpected refresh while placing a bid).
 */
export function PwaManager() {
  const { t } = useI18n();
  const online = useOnline();
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    let reloading = false;
    const onController = () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onController);
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const sw = reg.installing;
          sw?.addEventListener("statechange", () => {
            if (sw.state === "installed" && navigator.serviceWorker.controller) setWaiting(sw);
          });
        });
        // Check for updates when the app returns to the foreground.
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") reg.update().catch(() => undefined);
        });
      })
      .catch((error) => console.error("Service worker registration failed", error));
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onController);
  }, []);

  return (
    <>
      {!online && (
        <div role="status" className="fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-2 bg-ink-950 px-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2 text-center text-[13px] font-medium text-white">
          <WifiOff className="size-4 shrink-0 text-brand" aria-hidden />
          {t.common.offlineBanner}
        </div>
      )}
      {waiting && (
        <div className="fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[60] mx-auto flex max-w-md items-center gap-3 rounded-xl bg-ink-950 px-4 py-3 text-sm text-white shadow-[var(--shadow-lift)] md:bottom-6">
          <RefreshCw className="size-4 shrink-0 text-brand" aria-hidden />
          <span className="flex-1">{t.common.updateAvailable}</span>
          <button
            type="button"
            onClick={() => waiting.postMessage({ type: "SKIP_WAITING" })}
            className="rounded-md bg-brand px-3 py-1.5 text-[13px] font-semibold text-ink-950"
          >
            {t.common.reload}
          </button>
        </div>
      )}
    </>
  );
}
