/**
 * Coarse bands for anonymised research statistics (Dec 2026). Pure. A value is never stored, only its band:
 * booleans → yes/no; numbers → 1-2-5 decade steps ("0.02–0.05", "10–20", "20K–50K" …), "0", "<0.001";
 * missing → "missing". Changing the bands bumps `RESEARCH_BANDS_VERSION` (it is part of every stored row's engine
 * label, so old and new counts never mix).
 */
export const RESEARCH_BANDS_VERSION = "rb-0.1.0";

export function researchBand(value: number | boolean | null): string {
  if (value === null || (typeof value === "number" && !Number.isFinite(value))) return "missing";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (value < 0) return "negative";
  if (value === 0) return "0";
  if (value < 0.001) return "<0.001";
  const exponent = Math.floor(Math.log10(value));
  const decade = 10 ** exponent;
  const mantissa = value / decade;
  const [lo, hi] = mantissa < 2 ? [1, 2] : mantissa < 5 ? [2, 5] : [5, 10];
  return `${fmt(lo * decade)}–${fmt(hi * decade)}`;
}

function fmt(n: number): string {
  const clean = Number(n.toPrecision(3));
  if (clean >= 1e7) return `${clean / 1e7}Cr`;
  if (clean >= 1e5) return `${clean / 1e5}L`;
  if (clean >= 1e3) return `${clean / 1e3}K`;
  return String(clean);
}

/** "2026-Q4" (India time) — the only time detail kept. */
export function researchPeriod(at: Date): string {
  const ist = new Date(at.getTime() + 330 * 60_000);
  return `${ist.getUTCFullYear()}-Q${Math.floor(ist.getUTCMonth() / 3) + 1}`;
}
