import { sql } from "drizzle-orm";

import { graphResearchStats } from "@/db/schema";
import type { DbExecutor } from "@/db/types";

import { getLatestProfessionalGraph } from "./graph-service";
import { RESEARCH_BANDS_VERSION, researchBand, researchPeriod } from "./research-bands";

/**
 * Anonymised research statistics (Dec 2026, Aman: "keep anonymised statistics for research"). Called when a creator
 * withdraws Professional analytics (or Social account connection), before their signals go out of use: the latest
 * signals are folded into counts by quarter, engine and coarse band. Nothing identifies the creator — no id, no exact
 * value, no date finer than a quarter — and the counts can't be traced back to the run. Counsel to confirm before
 * production; readers apply small-cell suppression.
 */
export async function foldIntoResearchStats(
  tx: DbExecutor,
  input: { creatorId: string; now: Date },
): Promise<{ folded: number }> {
  const graph = await getLatestProfessionalGraph(tx, input.creatorId);
  if (!graph) return { folded: 0 };
  const period = researchPeriod(input.now);
  const engineVersion = `${graph.engineVersion}/${RESEARCH_BANDS_VERSION}`.slice(0, 64);
  for (const f of graph.features) {
    await tx
      .insert(graphResearchStats)
      .values({ period, engineVersion, featureKey: f.key, band: researchBand(f.value), n: 1 })
      .onConflictDoUpdate({
        target: [
          graphResearchStats.period,
          graphResearchStats.engineVersion,
          graphResearchStats.featureKey,
          graphResearchStats.band,
        ],
        set: { n: sql`${graphResearchStats.n} + 1`, updatedAt: sql`now()` },
      });
  }
  return { folded: graph.features.length };
}
