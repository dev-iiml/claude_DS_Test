import Link from "next/link";
import type { Metadata } from "next";

import { ListGroup, ListRow } from "@/components/creatorco";

import { requireMember } from "../../_lib/member";
import { OnboardingFrame } from "../_lib/frame";
import { HOME_GOALS } from "../../dashboard/_lib/queue";

export const metadata: Metadata = { title: "Choose a goal" };

/**
 * Sign-up step 3 — the first screen as a member. The choice only shapes Home's
 * next step on this first visit (passed in the link); nothing is stored.
 */
export default async function GoalStep() {
  await requireMember();
  return (
    <OnboardingFrame
      step="goal"
      title="What would you like to do first?"
      description="Your Creator Professional Profile is ready. Pick one to start with — you can do the others any time."
    >
      <div className="flex flex-col gap-6">
        <ListGroup label="Start with">
          {HOME_GOALS.map((g) => (
            <ListRow key={g.key} href={`/dashboard?welcome=1&goal=${g.key}`} label={g.choice} detail={g.choiceDetail} />
          ))}
        </ListGroup>
        <Link
          href="/dashboard?welcome=1"
          className="flex min-h-touch items-center self-start text-subhead text-gold underline-offset-2 hover:underline"
        >
          Skip for now
        </Link>
      </div>
    </OnboardingFrame>
  );
}
