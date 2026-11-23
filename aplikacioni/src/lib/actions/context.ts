import "server-only";
import { AuthError } from "@/lib/auth/guards";
import { clientIp } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n";
import type { ActionState } from "./types";

/** Converts thrown authorization errors into a localised ActionState. */
export async function guarded(fn: () => Promise<ActionState>): Promise<ActionState> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AuthError) {
      const { t } = await getI18n();
      const msg =
        error.code === "UNAUTHENTICATED"
          ? t.common.errorLogin
          : error.code === "NOT_VERIFIED"
            ? t.common.errorNotVerified
            : t.common.errorForbidden;
      return { ok: false, error: msg, at: Date.now() };
    }
    throw error;
  }
}

export async function actor(session: { user: { id: string }; company: { id: string } }) {
  return { userId: session.user.id, companyId: session.company.id, ip: await clientIp() };
}
