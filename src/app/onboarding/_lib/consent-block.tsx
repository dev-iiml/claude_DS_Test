import { CheckboxRow, ConsentText, FieldError } from "@/components/creatorco";
import { Card, CardContent, CardFooter } from "@/components/ui/card";

export interface ProfileConsentDefinition {
  id: string;
  title: string;
  purpose: string;
  body: string;
  version: number;
  activeFrom: string;
}

/** The versioned Creator Profile consent, with its own tick box — never bundled with any other purpose. */
export function CreatorProfileConsent({
  definition,
  errors,
}: {
  definition: ProfileConsentDefinition;
  errors?: string[];
}) {
  return (
    <section aria-labelledby="consent-heading" className="flex flex-col gap-3">
      <h2 id="consent-heading" className="text-headline font-semibold">
        Your Creator Profile consent
      </h2>
      <p className="text-footnote text-ink-muted">
        We ask for consent separately for each purpose. This one covers your profile only.
      </p>
      <input type="hidden" name="consentDefinitionId" value={definition.id} />
      <Card>
        <CardContent>
          <ConsentText id="consent-body" definition={definition} />
        </CardContent>
        <CardFooter className="flex-col items-stretch">
          <CheckboxRow
            name="agree"
            label="I agree to CreatorCo using my details for my Creator Professional Profile"
            aria-describedby={["consent-body", errors ? "agree-error" : null].filter(Boolean).join(" ")}
            aria-invalid={errors ? true : undefined}
          />
          <FieldError id="agree-error" errors={errors} />
        </CardFooter>
      </Card>
    </section>
  );
}
