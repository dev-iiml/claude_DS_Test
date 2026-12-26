import { and, asc, eq } from "drizzle-orm";

import type { Database } from "@/db/create-db";
import { accessRequestMessages, accessRequests } from "@/db/schema";
import type { DbExecutor } from "@/db/types";
import { restrictedTextKinds } from "@/lib/restricted-text";
import { recordAuditEvent } from "@/modules/audit";

import type { RequestMessageAuthor } from "./domain";
import { AccessError } from "./errors";

/**
 * Request review states (D3, Dec 2026, Aman). The partnerships desk can start a review (requested → in_review) and ask
 * the creator for more information (in_review → needs_info, with a question); the creator's reply puts it back in
 * review. Points stay held throughout. Deciding (approve/decline) works from any pending state
 * (`decideAccessRequest`). Messages are append-only and are erased with the request. Free text never carries
 * identifiers, contact details or financial numbers (`restrictedTextKinds`); audit rows never carry the text.
 */

export interface RequestMessageView {
  id: string;
  author: RequestMessageAuthor;
  body: string;
  createdAt: Date;
}

function checkText(text: string, message: string) {
  if (restrictedTextKinds(text).length) throw new AccessError("invalid", message);
}

async function lockRequest(tx: DbExecutor, requestId: string) {
  const [r] = await tx.select().from(accessRequests).where(eq(accessRequests.id, requestId)).for("update");
  if (!r) throw new AccessError("not_found");
  return r;
}

async function startReviewIn(
  tx: DbExecutor,
  r: { id: string; userId: string; status: string },
  staffUserId: string,
  now: Date,
) {
  if (r.userId === staffUserId) throw new AccessError("wrong_state", "You can't review your own request.");
  await tx
    .update(accessRequests)
    .set({ status: "in_review", reviewStartedAt: now, reviewStartedBy: staffUserId })
    .where(and(eq(accessRequests.id, r.id), eq(accessRequests.status, "requested")));
  await recordAuditEvent(tx, {
    actorType: "user",
    actorId: staffUserId,
    eventType: "access.review_started",
    entityType: "access_request",
    entityId: r.id,
  });
}

/** The desk starts reviewing a new request. Idempotent once in review. */
export async function startRequestReview(db: Database, input: { staffUserId: string; requestId: string; now?: Date }) {
  const now = input.now ?? new Date();
  await db.transaction(async (tx) => {
    const r = await lockRequest(tx, input.requestId);
    if (r.status === "in_review" || r.status === "needs_info") return;
    if (r.status !== "requested") throw new AccessError("wrong_state", "This request has already been closed.");
    await startReviewIn(tx, r, input.staffUserId, now);
  });
}

/** The desk asks the creator a question. Starts the review first if needed. */
export async function askForInformation(
  db: Database,
  input: { staffUserId: string; requestId: string; question: string; now?: Date },
) {
  const now = input.now ?? new Date();
  checkText(input.question, "Leave out IDs, contact details and account numbers — ask without them.");
  await db.transaction(async (tx) => {
    const r = await lockRequest(tx, input.requestId);
    if (r.userId === input.staffUserId) throw new AccessError("wrong_state", "You can't review your own request.");
    if (r.status === "needs_info")
      throw new AccessError("wrong_state", "You've already asked — wait for the creator's reply.");
    if (r.status === "requested") await startReviewIn(tx, r, input.staffUserId, now);
    else if (r.status !== "in_review") throw new AccessError("wrong_state", "This request has already been closed.");
    await tx
      .update(accessRequests)
      .set({ status: "needs_info" })
      .where(and(eq(accessRequests.id, r.id), eq(accessRequests.status, "in_review")));
    await tx.insert(accessRequestMessages).values({
      requestId: r.id,
      author: "desk",
      authorId: input.staffUserId,
      body: input.question,
      createdAt: now,
    });
    await recordAuditEvent(tx, {
      actorType: "user",
      actorId: input.staffUserId,
      eventType: "access.info_requested",
      entityType: "access_request",
      entityId: r.id,
    });
  });
}

/** The creator answers the desk's question; the request goes back into review. */
export async function replyToRequest(
  db: Database,
  input: { userId: string; requestId: string; reply: string; now?: Date },
) {
  const now = input.now ?? new Date();
  checkText(input.reply, "Leave out IDs, phone numbers, emails and account numbers.");
  await db.transaction(async (tx) => {
    const r = await lockRequest(tx, input.requestId);
    if (r.userId !== input.userId) throw new AccessError("not_found");
    if (r.status !== "needs_info") throw new AccessError("wrong_state", "This request isn't waiting for a reply.");
    await tx
      .update(accessRequests)
      .set({ status: "in_review" })
      .where(and(eq(accessRequests.id, r.id), eq(accessRequests.status, "needs_info")));
    await tx.insert(accessRequestMessages).values({
      requestId: r.id,
      author: "creator",
      authorId: input.userId,
      body: input.reply,
      createdAt: now,
    });
    await recordAuditEvent(tx, {
      actorType: "user",
      actorId: input.userId,
      eventType: "access.info_replied",
      entityType: "access_request",
      entityId: r.id,
    });
  });
}

/** Questions and replies on a request, oldest first. The caller has already authorised access to the request. */
export async function listRequestMessages(db: DbExecutor, requestId: string): Promise<RequestMessageView[]> {
  return db
    .select({
      id: accessRequestMessages.id,
      author: accessRequestMessages.author,
      body: accessRequestMessages.body,
      createdAt: accessRequestMessages.createdAt,
    })
    .from(accessRequestMessages)
    .where(eq(accessRequestMessages.requestId, requestId))
    .orderBy(asc(accessRequestMessages.createdAt), asc(accessRequestMessages.id));
}

/** The creator's own request messages (checks ownership). */
export async function listRequestMessagesForCreator(
  db: DbExecutor,
  input: { userId: string; requestId: string },
): Promise<RequestMessageView[]> {
  const [r] = await db
    .select({ id: accessRequests.id })
    .from(accessRequests)
    .where(and(eq(accessRequests.id, input.requestId), eq(accessRequests.userId, input.userId)));
  return r ? listRequestMessages(db, r.id) : [];
}
