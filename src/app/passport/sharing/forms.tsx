"use client";

import { useActionState, useState } from "react";

import {
  CheckboxRow,
  ChoiceFieldset,
  ConsentText,
  FieldError,
  FormField,
  FormFooter,
  FormMessage,
  RadioRow,
  SegmentedControl,
  SwitchRow,
} from "@/components/creatorco";
import { SubmitButton } from "@/components/creatorco/submit-button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input, fieldClasses } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { initialFormState, type FormState } from "@/lib/forms";
import {
  BIO_MAX,
  FIELD_RULES,
  PASSPORT_FIELDS,
  type FieldTier,
  type FieldTiers,
  type UnlockAudience,
} from "@/modules/public-passport/domain";
import { composePreview, type PublicPassportView } from "@/modules/public-passport/view";

import { PassportRender } from "../../p/_components/passport-render";
import { audienceAction, changeSlugAction, contentAction, indexingAction, publishAction } from "./actions";

type Definition = { id: string; title: string; purpose: string; body: string; version: number };

const TIER_LABELS: Record<FieldTier, string> = { public: "Everyone", unlocked: "Unlockers", hidden: "Hidden" };

function ConsentCard({
  id,
  definition,
  label,
  error,
}: {
  id: string;
  definition: Definition;
  label: string;
  error?: string[];
}) {
  return (
    <Card>
      <CardContent>
        <ConsentText id={`${id}-text`} definition={definition} />
      </CardContent>
      <CardFooter className="flex-col items-stretch gap-3">
        <input type="hidden" name="consentDefinitionId" value={definition.id} />
        <CheckboxRow
          name="agree"
          label={label}
          aria-describedby={[`${id}-text`, error ? `${id}-error` : null].filter(Boolean).join(" ")}
          aria-invalid={error ? true : undefined}
        />
        <FieldError id={`${id}-error`} errors={error} />
      </CardFooter>
    </Card>
  );
}

function SlugInput({ state, defaultValue }: { state: FormState; defaultValue: string }) {
  return (
    <FormField
      id="slug"
      label="Your link"
      required
      description="3–30 lower-case letters, numbers and hyphens. If you change it later, the old link forwards for 30 days."
      errors={state.status === "error" && !state.fieldErrors?.agree ? [state.message ?? ""] : undefined}
    >
      {(a11y) => (
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-subhead text-ink-muted">/p/</span>
          <Input
            {...a11y}
            name="slug"
            defaultValue={typeof state.values?.slug === "string" ? state.values.slug : defaultValue}
            autoComplete="off"
            spellCheck={false}
            maxLength={30}
          />
        </div>
      )}
    </FormField>
  );
}

export function PublishForm({ suggestedSlug, definition }: { suggestedSlug: string; definition: Definition | null }) {
  const [state, action] = useActionState(publishAction, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <SlugInput state={state} defaultValue={suggestedSlug} />
      {definition ? (
        <ConsentCard
          id="public-passport-consent"
          definition={definition}
          label="I agree to publishing my public Passport"
          error={state.fieldErrors?.agree}
        />
      ) : null}
      <FormFooter>
        <SubmitButton size="lg" pendingLabel="Publishing…">
          Publish my Passport
        </SubmitButton>
      </FormFooter>
    </form>
  );
}

export function SlugForm({ slug }: { slug: string }) {
  const [state, action] = useActionState(changeSlugAction, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <SlugInput state={state} defaultValue={slug} />
      <FormFooter>
        <SubmitButton size="lg" pendingLabel="Saving…">
          Change link
        </SubmitButton>
      </FormFooter>
    </form>
  );
}

/** Public view / Unlocked view of a page, recomposed in the browser from a view the server built (bands only). */
function PreviewFrame({
  open,
  tiers,
  as,
  photoSrc,
}: {
  open: PublicPassportView;
  tiers: FieldTiers;
  as: "locked" | "unlocked";
  photoSrc: string | null;
}) {
  return (
    <div className="rounded-lg bg-paper p-5 ring-1 ring-line ring-inset" aria-live="polite">
      <PassportRender view={composePreview(open, tiers, as)} photoSrc={photoSrc} logoBase={null} />
    </div>
  );
}

const PREVIEW_AS = [
  { value: "locked", label: "Public view" },
  { value: "unlocked", label: "Unlocked view" },
];

/**
 * The Visibility screen: bio, who sees each field and private-work totals, in
 * ONE save. First time it continues to the Preview step; on a live page what
 * shows less applies at once and the rest waits in the draft. On wide screens
 * a live preview sits beside the form.
 */
export function VisibilityForm({
  tiers: saved,
  bio,
  includePrivateInTotals,
  open,
  photoSrc,
  submitLabel,
  live,
}: {
  tiers: FieldTiers;
  bio: string | null;
  includePrivateInTotals: boolean;
  open: PublicPassportView | null;
  photoSrc: string | null;
  submitLabel: string;
  live: boolean;
}) {
  const [state, action] = useActionState(contentAction, initialFormState);
  const [tiers, setTiers] = useState<FieldTiers>(saved);
  const [as, setAs] = useState<"locked" | "unlocked">("locked");

  return (
    <div className="grid grid-cols-1 gap-8 xl:grid-cols-2 xl:items-start">
      <form action={action} className="flex flex-col gap-6" noValidate>
        <FormMessage state={state} />
        <FormField
          id="bio"
          label="Short bio"
          description={`Up to ${BIO_MAX} characters. Leave out phone numbers, email addresses and ID numbers.`}
          errors={state.fieldErrors?.bio}
        >
          {(a11y) => (
            <textarea
              {...a11y}
              name="bio"
              rows={3}
              maxLength={BIO_MAX}
              defaultValue={bio ?? ""}
              className={cn(fieldClasses, "h-auto py-3")}
            />
          )}
        </FormField>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 text-headline font-semibold">Who sees each part</legend>
          <ul className="flex flex-col divide-y divide-line rounded-lg bg-surface ring-1 ring-line ring-inset">
            {PASSPORT_FIELDS.map((field) => {
              const rule = FIELD_RULES[field];
              return (
                <li key={field} className="flex flex-col gap-3 px-4 py-3.5">
                  <div>
                    <p className="text-body font-medium">{rule.label}</p>
                    <p className="text-footnote leading-snug text-ink-muted">{rule.detail}</p>
                  </div>
                  {rule.allowed.length > 1 ? (
                    <SegmentedControl
                      name={`tier.${field}`}
                      legend={`Who sees ${rule.label.toLowerCase()}`}
                      options={rule.allowed.map((t) => ({ value: t, label: TIER_LABELS[t] }))}
                      value={tiers[field]}
                      onChange={(v) => setTiers((prev) => ({ ...prev, [field]: v as FieldTier }))}
                    />
                  ) : (
                    <p className="text-subhead text-ink-subtle">Always shown to everyone</p>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-footnote text-ink-muted">
            Everyone: anyone with your link. Unlockers: people with an access code you gave them, and verified brands if
            you allow them. Amounts only ever appear as bands, never exact figures.
          </p>
        </fieldset>

        <div className="rounded-lg bg-surface px-4 ring-1 ring-line ring-inset">
          <SwitchRow
            name="includePrivateInTotals"
            label="Count private work in totals"
            description="Private collaborations never appear by name. When on, they still count in numbers such as “5 brand collaborations” and in bands, so those numbers can be higher than the brands people see."
            defaultChecked={includePrivateInTotals}
          />
        </div>

        {live ? (
          <p className="text-footnote text-ink-muted">
            Anything you hide or remove applies to your live page straight away. Anything that shows more waits until
            you publish your changes.
          </p>
        ) : null}
        <FormFooter>
          <SubmitButton size="lg" pendingLabel="Saving…">
            {submitLabel}
          </SubmitButton>
        </FormFooter>
      </form>

      {open ? (
        <section aria-labelledby="side-preview-heading" className="hidden flex-col gap-4 xl:sticky xl:top-10 xl:flex">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="side-preview-heading" className="text-headline font-semibold">
              Preview
            </h2>
            <SegmentedControl
              name="side-preview-as"
              legend="Preview as"
              options={PREVIEW_AS}
              value={as}
              onChange={(v) => setAs(v as "locked" | "unlocked")}
            />
          </div>
          <PreviewFrame open={open} tiers={tiers} as={as} photoSrc={photoSrc} />
          <p className="text-footnote text-ink-muted">
            Updates as you choose. Brand logos appear only where the brand&apos;s verified organisation has approved
            one.
          </p>
        </section>
      ) : null}
    </div>
  );
}

/**
 * The Preview step / "Preview changes": Public view or Unlocked view, and —
 * when a live page has a pending draft — your changes or the page as it is now.
 */
export function PreviewPanel({
  draft,
  live,
}: {
  draft: { open: PublicPassportView; tiers: FieldTiers; photoSrc: string | null };
  live?: { open: PublicPassportView; tiers: FieldTiers; photoSrc: string | null };
}) {
  const [as, setAs] = useState<"locked" | "unlocked">("locked");
  const [version, setVersion] = useState<"draft" | "live">("draft");
  const shown = version === "live" && live ? live : draft;
  return (
    <section aria-label="Preview" className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        {live ? (
          <SegmentedControl
            name="preview-version"
            legend="Which version"
            options={[
              { value: "draft", label: "Your changes" },
              { value: "live", label: "Live now" },
            ]}
            value={version}
            onChange={(v) => setVersion(v as "draft" | "live")}
          />
        ) : null}
        <SegmentedControl
          name="preview-as"
          legend="Preview as"
          options={PREVIEW_AS}
          value={as}
          onChange={(v) => setAs(v as "locked" | "unlocked")}
        />
      </div>
      <PreviewFrame open={shown.open} tiers={shown.tiers} as={as} photoSrc={shown.photoSrc} />
      <p className="text-footnote text-ink-muted">
        Public view: anyone with your link. Unlocked view: someone with an access code, or a verified brand if you allow
        them. Brand logos appear only where the brand&apos;s verified organisation has approved one.
      </p>
    </section>
  );
}

export function IndexingForm({ indexable }: { indexable: boolean }) {
  const [state, action] = useActionState(indexingAction, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <div className="flex flex-col divide-y divide-line rounded-lg bg-surface px-4 ring-1 ring-line ring-inset">
        <SwitchRow
          name="indexable"
          label="Let search engines list my Passport"
          description="Off: your page asks search engines not to index it. Only the public tier is ever visible to them. Applies straight away."
          defaultChecked={indexable}
        />
      </div>
      <div>
        <SubmitButton variant="secondary" className="h-touch">
          Save
        </SubmitButton>
      </div>
    </form>
  );
}

export function AudienceForm({
  audience,
  discoverable,
  definition,
  discoveryOn,
}: {
  audience: UnlockAudience;
  discoverable: boolean;
  definition: Definition | null;
  discoveryOn: boolean;
}) {
  const [state, action] = useActionState(audienceAction, initialFormState);
  const [choice, setChoice] = useState<UnlockAudience>(
    (state.values?.audience as UnlockAudience | undefined) ?? audience,
  );
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <FormMessage state={state} />
      <ChoiceFieldset id="audience" legend="Who can unlock" required>
        <RadioRow
          name="audience"
          value="code_holders_only"
          label="Only people with an access code"
          description="You create codes and choose who gets them."
          checked={choice === "code_holders_only"}
          onChange={() => setChoice("code_holders_only")}
        />
        <RadioRow
          name="audience"
          value="code_holders_and_verified_brands"
          label="Code holders and verified brands"
          description="Any brand or agency CreatorCo has verified can also unlock — you don't choose which ones. Every unlock appears in your access log with the organisation's name."
          checked={choice === "code_holders_and_verified_brands"}
          onChange={() => setChoice("code_holders_and_verified_brands")}
        />
      </ChoiceFieldset>
      {discoveryOn ? (
        <div className="rounded-lg bg-surface px-4 ring-1 ring-line ring-inset">
          <SwitchRow
            name="discoverable"
            label="Let verified brands find me"
            description="Verified brands can find your public tier when they search. Needs verified brands above."
            defaultChecked={discoverable}
            disabled={choice !== "code_holders_and_verified_brands"}
          />
        </div>
      ) : null}
      {definition ? (
        <ConsentCard
          id="passport-unlock-consent"
          definition={definition}
          label="I agree to letting the people I choose unlock my Passport"
          error={state.fieldErrors?.agree}
        />
      ) : null}
      <FormFooter>
        <SubmitButton size="lg">Save who can unlock</SubmitButton>
      </FormFooter>
    </form>
  );
}
