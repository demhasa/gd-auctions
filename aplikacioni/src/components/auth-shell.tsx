import Image from "next/image";
import type { ReactNode } from "react";
import { GdSymbol } from "./brand";

/** Split-screen layout for sign-in, registration and demo pages. */
export function AuthShell({ children, quote, wide }: { children: ReactNode; quote: string; wide?: boolean }) {
  return (
    <div className="grid min-h-[calc(100dvh-4rem)] lg:grid-cols-[1fr_minmax(0,0.9fr)]">
      <div className="flex items-start justify-center px-4 py-10 sm:px-8 sm:py-14 lg:items-center">
        <div className={wide ? "w-full max-w-2xl" : "w-full max-w-md"}>{children}</div>
      </div>
      <div className="relative hidden overflow-hidden bg-ink-950 lg:block">
        <Image src="/images/machines/liebherr-r936-2.jpg" alt="" fill sizes="45vw" className="object-cover opacity-60" priority />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <GdSymbol className="h-10 w-auto text-brand" />
          <p className="mt-6 max-w-md font-display text-[26px] leading-snug font-bold">{quote}</p>
        </div>
      </div>
    </div>
  );
}
