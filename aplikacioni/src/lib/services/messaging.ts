import "server-only";
import { and, desc, eq, isNull, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/lib/db";
import { companies, conversations, machinery, messages } from "@/lib/db/schema";
import type { Actor } from "@/lib/auctions/engine";
import { audit } from "./audit";
import { notifyCompany } from "./notifications";
import { rateLimit } from "./rate-limit";

export type MessageError = "FORBIDDEN" | "NOT_FOUND" | "RATE_LIMITED" | "INVALID";
type R<T = object> = ({ ok: true } & T) | { ok: false; code: MessageError };

const TOPICS = ["GENERAL", "CONDITION", "DOCUMENTS", "VIEWING", "TRANSPORT", "PRICE"] as const;

const preview = (body: string) => (body.length > 90 ? `${body.slice(0, 87)}…` : body);

/** A buyer asks the seller a structured question about a specific machine. */
export async function askSeller(
  machineryId: string,
  topic: string,
  body: string,
  actor: Actor,
): Promise<R<{ conversationId: string }>> {
  const limit = await rateLimit(`msg:${actor.userId}`, 20, 600);
  if (!limit.ok) return { ok: false, code: "RATE_LIMITED" };
  const [m] = await db.select().from(machinery).where(eq(machinery.id, machineryId));
  if (!m || ["DRAFT", "REMOVED"].includes(m.status)) return { ok: false, code: "NOT_FOUND" };
  if (m.sellerCompanyId === actor.companyId) return { ok: false, code: "FORBIDDEN" };
  const t = (TOPICS as readonly string[]).includes(topic) ? topic : "GENERAL";
  const conversationId = await db.transaction(async (tx) => {
    const [conv] = await tx
      .insert(conversations)
      .values({ machineryId, buyerCompanyId: actor.companyId, sellerCompanyId: m.sellerCompanyId })
      .onConflictDoUpdate({
        target: [conversations.machineryId, conversations.buyerCompanyId],
        set: { lastMessageAt: new Date() },
      })
      .returning({ id: conversations.id });
    const [msg] = await tx
      .insert(messages)
      .values({
        conversationId: conv.id,
        machineryId,
        senderCompanyId: actor.companyId,
        senderUserId: actor.userId,
        recipientCompanyId: m.sellerCompanyId,
        kind: "QUESTION",
        topic: t,
        body,
      })
      .returning({ id: messages.id });
    const [sender] = await tx.select({ name: companies.legalName }).from(companies).where(eq(companies.id, actor.companyId));
    await notifyCompany(
      m.sellerCompanyId,
      {
        type: "NEW_MESSAGE",
        params: { company: sender.name, machine: m.title, preview: preview(body) },
        link: `/messages/${conv.id}`,
        dedupeKey: `msg:${msg.id}`,
      },
      tx,
    );
    return conv.id;
  });
  return { ok: true, conversationId };
}

async function participant(conversationId: string, companyId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return null;
  const [c] = await db.select().from(conversations).where(eq(conversations.id, conversationId));
  if (!c || (c.buyerCompanyId !== companyId && c.sellerCompanyId !== companyId)) return null;
  return c;
}

export async function sendMessage(conversationId: string, body: string, actor: Actor): Promise<R> {
  const limit = await rateLimit(`msg:${actor.userId}`, 20, 600);
  if (!limit.ok) return { ok: false, code: "RATE_LIMITED" };
  const c = await participant(conversationId, actor.companyId);
  if (!c) return { ok: false, code: "FORBIDDEN" };
  const recipient = c.buyerCompanyId === actor.companyId ? c.sellerCompanyId : c.buyerCompanyId;
  await db.transaction(async (tx) => {
    const [msg] = await tx
      .insert(messages)
      .values({
        conversationId,
        machineryId: c.machineryId,
        senderCompanyId: actor.companyId,
        senderUserId: actor.userId,
        recipientCompanyId: recipient,
        body,
      })
      .returning({ id: messages.id });
    await tx.update(conversations).set({ lastMessageAt: new Date() }).where(eq(conversations.id, conversationId));
    const [sender] = await tx.select({ name: companies.legalName }).from(companies).where(eq(companies.id, actor.companyId));
    const [m] = await tx.select({ title: machinery.title }).from(machinery).where(eq(machinery.id, c.machineryId));
    await notifyCompany(
      recipient,
      {
        type: "NEW_MESSAGE",
        params: { company: sender.name, machine: m.title, preview: preview(body) },
        link: `/messages/${conversationId}`,
        dedupeKey: `msg:${msg.id}`,
      },
      tx,
    );
  });
  return { ok: true };
}

export async function markConversationRead(conversationId: string, companyId: string): Promise<void> {
  const c = await participant(conversationId, companyId);
  if (!c) return;
  await db
    .update(messages)
    .set({ readAt: new Date() })
    .where(and(eq(messages.conversationId, conversationId), eq(messages.recipientCompanyId, companyId), isNull(messages.readAt)));
}

/** The seller voluntarily reveals direct contact details to one buyer. */
export async function shareContact(conversationId: string, actor: Actor): Promise<R> {
  const c = await participant(conversationId, actor.companyId);
  if (!c || c.sellerCompanyId !== actor.companyId) return { ok: false, code: "FORBIDDEN" };
  if (c.contactSharedAt) return { ok: true };
  await db.transaction(async (tx) => {
    await tx.update(conversations).set({ contactSharedAt: new Date(), lastMessageAt: new Date() }).where(eq(conversations.id, conversationId));
    await tx.insert(messages).values({
      conversationId,
      machineryId: c.machineryId,
      recipientCompanyId: c.buyerCompanyId,
      kind: "SYSTEM",
      body: "CONTACT_SHARED",
    });
    const [seller] = await tx.select({ name: companies.legalName }).from(companies).where(eq(companies.id, actor.companyId));
    const [m] = await tx.select({ title: machinery.title }).from(machinery).where(eq(machinery.id, c.machineryId));
    await notifyCompany(
      c.buyerCompanyId,
      {
        type: "CONTACT_SHARED",
        params: { company: seller.name, machine: m.title },
        link: `/messages/${conversationId}`,
        dedupeKey: `contact:${conversationId}`,
      },
      tx,
    );
  });
  await audit({
    actorUserId: actor.userId,
    actorCompanyId: actor.companyId,
    action: "contact.shared",
    entityType: "conversation",
    entityId: conversationId,
    ip: actor.ip,
  });
  return { ok: true };
}

const buyerCo = alias(companies, "buyer_co");
const sellerCo = alias(companies, "seller_co");

export async function listConversations(companyId: string) {
  return db
    .select({
      id: conversations.id,
      machineryId: conversations.machineryId,
      machineTitle: machinery.title,
      buyerCompanyId: conversations.buyerCompanyId,
      buyerName: buyerCo.legalName,
      sellerCompanyId: conversations.sellerCompanyId,
      sellerName: sellerCo.legalName,
      lastMessageAt: conversations.lastMessageAt,
      contactSharedAt: conversations.contactSharedAt,
      lastBody: sql<string>`(select body from messages x where x.conversation_id = ${conversations.id} order by x.created_at desc limit 1)`,
      lastKind: sql<string>`(select kind from messages x where x.conversation_id = ${conversations.id} order by x.created_at desc limit 1)`,
      unread: sql<number>`(select count(*)::int from messages x where x.conversation_id = ${conversations.id} and x.recipient_company_id = ${companyId} and x.read_at is null)`,
    })
    .from(conversations)
    .innerJoin(machinery, eq(machinery.id, conversations.machineryId))
    .innerJoin(buyerCo, eq(buyerCo.id, conversations.buyerCompanyId))
    .innerJoin(sellerCo, eq(sellerCo.id, conversations.sellerCompanyId))
    .where(or(eq(conversations.buyerCompanyId, companyId), eq(conversations.sellerCompanyId, companyId)))
    .orderBy(desc(conversations.lastMessageAt))
    .limit(100);
}

export async function getConversation(conversationId: string, companyId: string) {
  const c = await participant(conversationId, companyId);
  if (!c) return null;
  const [buyer] = await db.select().from(companies).where(eq(companies.id, c.buyerCompanyId));
  const [seller] = await db.select().from(companies).where(eq(companies.id, c.sellerCompanyId));
  const [m] = await db
    .select({ id: machinery.id, title: machinery.title, status: machinery.status })
    .from(machinery)
    .where(eq(machinery.id, c.machineryId));
  const list = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(messages.createdAt)
    .limit(500);
  const iAmSeller = c.sellerCompanyId === companyId;
  const other = iAmSeller ? buyer : seller;
  // Direct contact details are disclosed only after the seller shared them (explicitly, or automatically
  // when a sale is accepted), or when the seller chose to show them to all verified companies.
  const contactVisible =
    !!c.contactSharedAt || (!iAmSeller && seller.contactVisibility === "VERIFIED_COMPANIES");
  const contact = contactVisible ? { name: other.contactPerson, email: other.businessEmail, phone: other.phone } : null;
  return { conversation: c, buyer, seller, machine: m, messages: list, iAmSeller, contact };
}

export async function unreadMessageCount(companyId: string): Promise<number> {
  const r = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(messages)
    .where(and(eq(messages.recipientCompanyId, companyId), isNull(messages.readAt), ne(messages.kind, "SYSTEM")));
  return r[0]?.n ?? 0;
}
