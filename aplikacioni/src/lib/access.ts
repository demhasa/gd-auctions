import "server-only";
import type { Session } from "@/lib/auth/session";
import { getSettings } from "@/lib/services/settings";

/**
 * Who may browse listings, according to the administrator's platform settings.
 * Returns null when allowed, otherwise the reason.
 */
export async function browseBlock(session: Session | null): Promise<null | "LOGIN" | "VERIFY"> {
  const s = await getSettings();
  if (!session) return s.publicCatalog ? null : "LOGIN";
  if (session.user.platformRole === "ADMIN") return null;
  if (session.company?.verificationStatus === "VERIFIED") return null;
  return s.allowUnverifiedBrowse ? null : "VERIFY";
}
