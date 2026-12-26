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
        label="Also people you unlock"
        value={countLabel(s.unlockers.length)}
        detail={s.unlockers.join(" · ") || "Nothing extra"}
      />
      <ListRow label="Hidden from everyone" value={countLabel(s.hidden.length)} detail={s.hidden.join(" · ") || "—"} />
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
        Upload a photo <span className="font-normal text-ink-subtle">JPEG or PNG, up to 3 MB</span>
      </label>
      <input
        id="photo-file"
        name="file"
        type="file"
        accept="image/jpeg,image/png"
        className="min-h-touch text-subhead"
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
