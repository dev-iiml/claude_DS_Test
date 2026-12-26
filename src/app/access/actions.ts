"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { getDb } from "@/db";
import { logger, describeError } from "@/lib/logger";
import { formError, readCheckbox, readText, type FormState } from "@/lib/forms";
import {
  AccessError,
  cancelAccessRequest,
  replyToRequest,
  requestAccess,
  saveOpportunity,
  unsaveOpportunity,
} from "@/modules/access";
import { requestNoteSchema, requestReplySchema } from "@/modules/access/schemas";
import { requireCreator } from "@/modules/identity";

import { RATE_LIMITED_MESSAGE, rateLimit } from "../_lib/rate-limit";

const idSchema = z.uuid();

/** Request an opportunity (Stage 14). Agreeing to the brand opportunities consent happens on the same screen. */
export async function requestAccessAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireCreator();
  const opportunityId = idSchema.safeParse(readText(form, "opportunityId"));
  if (!opportunityId.success) return formError("Please reload and try again.");
  const note = requestNoteSchema.safeParse(readText(form, "note") ?? "");
  const values = { note: readText(form, "note") ?? "" };
  if (!note.success)
    return formError("Check your note.", { fieldErrors: { note: [note.error.issues[0]!.message] }, values });
  const definition = readText(form, "consentDefinitionId");
  let consentDefinitionId: string | null = null;
  if (definition) {
    const parsed = idSchema.safeParse(definition);
    if (!parsed.success) return formError("Please reload and try again.");
    if (!readCheckbox(form, "agree"))
      return formError("Agree to the brand opportunities consent to request access.", {
        fieldErrors: { agree: ["Tick the box to continue."] },
        values,
      });
    consentDefinitionId = parsed.data;
  }
  if (!(await rateLimit("access.request", user.userId)).ok) return formError(RATE_LIMITED_MESSAGE, { values });
  try {
    await requestAccess(getDb(), {
      userId: user.userId,
      opportunityId: opportunityId.data,
      note: note.data,
      consentDefinitionId,
      source: "settings",
    });
  } catch (error) {
    if (error instanceof AccessError)
      return formError(error.message !== error.code ? error.message : "This can't be requested right now.", { values });
    logger.error("access.request_failed", describeError(error));
    return formError("We couldn't send your request. Please try again.", { values });
  }
  redirect(`/access/${opportunityId.data}?notice=requested`);
}

export async function cancelAccessRequestAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireCreator();
  const requestId = idSchema.safeParse(readText(form, "requestId"));
  const opportunityId = idSchema.safeParse(readText(form, "opportunityId"));
  if (!requestId.success || !opportunityId.success) return formError("Please reload and try again.");
  try {
    await cancelAccessRequest(getDb(), { userId: user.userId, requestId: requestId.data });
  } catch (error) {
    if (error instanceof AccessError)
      return formError(error.message !== error.code ? error.message : "This request can't be cancelled now.");
    logger.error("access.cancel_failed", describeError(error));
    return formError("We couldn't cancel your request. Please try again.");
  }
  redirect(`/access/${opportunityId.data}?notice=cancelled`);
}

/** Answer the partnerships team's question on a pending request (D3). The request goes back into review. */
export async function replyToRequestAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireCreator();
  const requestId = idSchema.safeParse(readText(form, "requestId"));
  const opportunityId = idSchema.safeParse(readText(form, "opportunityId"));
  if (!requestId.success || !opportunityId.success) return formError("Please reload and try again.");
  const values = { reply: readText(form, "reply") ?? "" };
  const reply = requestReplySchema.safeParse(values.reply);
  if (!reply.success)
    return formError("Check your reply.", { fieldErrors: { reply: [reply.error.issues[0]!.message] }, values });
  if (!(await rateLimit("access.reply", user.userId)).ok) return formError(RATE_LIMITED_MESSAGE, { values });
  try {
    await replyToRequest(getDb(), { userId: user.userId, requestId: requestId.data, reply: reply.data });
  } catch (error) {
    if (error instanceof AccessError)
      return formError(error.message !== error.code ? error.message : "This request isn't waiting for a reply.", {
        fieldErrors: error.code === "invalid" ? { reply: [error.message] } : undefined,
        values,
      });
    logger.error("access.reply_failed", describeError(error));
    return formError("We couldn't send your reply. Please try again.", { values });
  }
  redirect(`/access/${opportunityId.data}?notice=replied`);
}

/** Save or un-save an opportunity on the creator's private list (D3). Works without JavaScript. */
export async function toggleSavedAction(form: FormData): Promise<void> {
  const user = await requireCreator();
  const opportunityId = idSchema.safeParse(readText(form, "opportunityId"));
  if (!opportunityId.success) redirect("/access");
  const save = readText(form, "save") === "1";
  const back = readText(form, "back") === "saved" ? "/access/saved" : `/access/${opportunityId.data}`;
  if (!(await rateLimit("access.save", user.userId)).ok) redirect(`${back}?notice=rate_limited`);
  try {
    if (save) await saveOpportunity(getDb(), { userId: user.userId, opportunityId: opportunityId.data });
    else await unsaveOpportunity(getDb(), { userId: user.userId, opportunityId: opportunityId.data });
  } catch (error) {
    if (!(error instanceof AccessError)) logger.error("access.save_failed", describeError(error));
    redirect(`${back}?notice=save_failed`);
  }
  redirect(`${back}?notice=${save ? "saved" : "unsaved"}`);
}
