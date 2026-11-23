"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { getSession } from "@/lib/auth/session";
import { LOCALE_COOKIE } from "@/lib/i18n";

export async function setLocale(form: FormData): Promise<void> {
  const locale = form.get("locale") === "de" ? "de" : "en";
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  const session = await getSession();
  if (session) await db.update(users).set({ locale }).where(eq(users.id, session.user.id));
  revalidatePath("/", "layout");
}
