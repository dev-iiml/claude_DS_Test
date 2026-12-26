import { ListGroup, ListRow } from "@/components/creatorco";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { FieldTiers } from "@/modules/public-passport/domain";

import { removePhotoAction } from "./actions";
import { countLabel, ERRORS, NOTICES, whoSeesWhat } from "./_lib";

/** Success / error banners from `?notice=` and `?error=` codes (fixed text only). */
export function SharingNotices({ notice, error }: { notice?: string; error?: string }) {
  const n = NOTICES[notice ?? ""];
  const e = ERRORS[error ?? ""];
  return (
    <>
      {n ? (
        <Alert tone="success" className="mb-6">
          {n}
        </Alert>
      ) : null}
      {e ? (
        <Alert tone="danger" className="mb-6">
          {e}
        </Alert>
      ) : null}
    </>
  );
}

/** Who sees what, in three rows. */
export function AudienceSummary({ tiers, label = "Who sees what" }: { tiers: FieldTiers; label?: string }) {
  const s = whoSeesWhat(tiers);
  return (
    <ListGroup label={label}>
      <ListRow label="Everyone with your link" value={countLabel(s.everyone.length)} detail={s.everyone.join(" · ")} />
      <ListRow
        label="Also people who unlock"
        value={countLabel(s.unlockers.length)}
        detail={s.unlockers.join(" · ") || "Nothing extra"}
      />
      <ListRow label="Hidden from everyone" value={countLabel(s.hidden.length)} detail={s.hidden.join(" · ") || "—"} />
    </ListGroup>
  );
}

/**
 * How people reach the page (Dec 2026): opening the link, unlocking more, and Brand Discover — reflecting the actual
 * settings. Discover is off for everyone unless the `/ops` switch is on.
 */
export function SharingExplainer({
  audience,
  discoverable,
  discoveryOn,
}: {
  audience: "code_holders_only" | "code_holders_and_verified_brands";
  discoverable: boolean;
  discoveryOn: boolean;
}) {
  return (
    <ListGroup id="how-people-see" label="How people see your Passport">
      <ListRow
        label="Someone opens your link"
        detail="They see what's set to Everyone. You choose who gets the link."
      />
      <ListRow
        label="Someone unlocks more"
        detail={
          audience === "code_holders_and_verified_brands"
            ? "They also see what's set to Unlocked — code holders and verified brands."
            : "They also see what's set to Unlocked — only people you give a code to."
        }
      />
      <ListRow
        label="A brand searches in Brand Discover"
        detail={
          !discoveryOn
            ? "Off during the pilot — brands can't search for creators."
            : discoverable
              ? "You're listed — verified brands can find your public view."
              : "You're not listed. Opt in under Who can unlock."
        }
      />
    </ListGroup>
  );
}

/** The photo upload is its own small multipart form (no client script); removing it is a server action. */
export function PhotoForm({ hasPhoto, live }: { hasPhoto: boolean; live: boolean }) {
  return (
    <form
      id="photo"
      action="/passport/sharing/photo"
      method="post"
      encType="multipart/form-data"
      className="flex scroll-mt-24 flex-col gap-3"
    >
      <label htmlFor="photo-file" className="text-subhead font-medium">
        Photo <span className="font-normal text-ink-subtle">Optional · JPEG or PNG, up to 3 MB</span>
      </label>
      <input
        id="photo-file"
        name="file"
        type="file"
        accept="image/jpeg,image/png"
        className="min-h-touch text-subhead text-ink-muted file:mr-3 file:h-touch file:cursor-pointer file:rounded-full file:border-0 file:bg-elevated file:px-4 file:text-subhead file:font-medium file:text-ink file:ring-1 file:ring-line file:ring-inset"
        required
      />
      {live ? (
        <p className="text-footnote text-ink-muted">
          A new photo waits in your changes until you publish. Removing it applies straight away.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="secondary" className="h-touch">
          Upload photo
        </Button>
        {hasPhoto ? (
          <Button type="submit" variant="ghost" className="h-touch" formAction={removePhotoAction} formNoValidate>
            Remove photo
          </Button>
        ) : null}
      </div>
    </form>
  );
}
