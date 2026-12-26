import { SubmitButton } from "@/components/creatorco/submit-button";

import { toggleSavedAction } from "../actions";

/** Save / remove from the creator's private Saved list. A plain form, so it works before JavaScript loads. */
export function SaveToggle({
  opportunityId,
  saved,
  back,
}: {
  opportunityId: string;
  saved: boolean;
  /** Where to land afterwards: the opportunity (default) or the Saved list. */
  back?: "saved";
}) {
  return (
    <form action={toggleSavedAction}>
      <input type="hidden" name="opportunityId" value={opportunityId} />
      <input type="hidden" name="save" value={saved ? "0" : "1"} />
      {back ? <input type="hidden" name="back" value={back} /> : null}
      <SubmitButton variant="link" className="min-h-touch" pendingLabel={saved ? "Removing…" : "Saving…"}>
        {saved ? "Remove from Saved" : "Save for later"}
      </SubmitButton>
    </form>
  );
}
