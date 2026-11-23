import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { platformSettings } from "@/lib/db/schema";

import { DEFAULT_SETTINGS, type PlatformConfig } from "./settings-defaults";

export { DEFAULT_SETTINGS, type PlatformConfig };

let cached: { at: number; value: PlatformConfig } | null = null;

export async function getSettings(): Promise<PlatformConfig> {
  if (cached && Date.now() - cached.at < 10_000) return cached.value;
  const rows = await db.select().from(platformSettings);
  const value = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    if (row.key in value) (value as Record<string, unknown>)[row.key] = row.value;
  }
  cached = { at: Date.now(), value };
  return value;
}

export async function updateSettings(patch: Partial<PlatformConfig>, userId: string): Promise<void> {
  for (const [key, value] of Object.entries(patch)) {
    if (!(key in DEFAULT_SETTINGS)) continue;
    await db
      .insert(platformSettings)
      .values({ key, value: value as never, updatedBy: userId })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: sql`excluded.value`, updatedBy: userId },
      });
  }
  cached = null;
}

export async function resetSettingsCache() {
  cached = null;
}
