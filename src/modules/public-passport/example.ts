import { DEFAULT_FIELD_TIERS } from "./domain";
import type { PassportSource } from "./view";

/**
 * A clearly fictional example Passport (Dec 2026), shown to creators before they set theirs up ("See an example").
 * Invented name, handles and brands — no real person or company; brand names end in "(example)". Rendered through the
 * same view model and redaction as a real page, with the default visibility settings, so it shows exactly what a
 * public visitor and an unlocker would see. Pure.
 */
export const EXAMPLE_PASSPORT_SOURCE: PassportSource = {
  asOfMonth: "2026-12",
  profile: {
    displayName: "Meher Example",
    bio: "Travel and food stories from small towns across India. Example profile — not a real creator.",
    hasPhoto: false,
  },
  handles: [
    { platform: "instagram", platformLabel: "Instagram", handle: "meher.example" },
    { platform: "youtube", platformLabel: "YouTube", handle: "meher.example" },
  ],
  followers: [
    { platform: "instagram", platformLabel: "Instagram", count: 84_000 },
    { platform: "youtube", platformLabel: "YouTube", count: 31_000 },
  ],
  categories: ["Travel", "Food"],
  languages: ["English", "Hindi"],
  city: "Indore",
  longevityYears: 4,
  badges: { identityVerified: true, accountsConnected: true, brandWorkVerified: true, paymentConfirmed: true },
  industries: ["Travel & hospitality", "Food & beverage"],
  creatorStatus: "Onyx",
  brands: [
    {
      directoryId: "00000000-0000-4000-8000-0000000e0001",
      name: "Hillside Stays (example)",
      industry: "Travel & hospitality",
      collaborations: 3,
      lastMonth: "2026-11",
      hasLogo: false,
    },
    {
      directoryId: "00000000-0000-4000-8000-0000000e0002",
      name: "Chai Corner (example)",
      industry: "Food & beverage",
      collaborations: 1,
      lastMonth: "2026-08",
      hasLogo: false,
    },
  ],
  brandNumbers: {
    verifiedBrands: 2,
    collaborations12m: 4,
    repeatBrands: 1,
    recurrenceRate: 0.5,
    tenureMonths: 14,
    agencyShare: 0.25,
    paymentConfirmationRate: 0.75,
  },
  audience: { engagementRate: 0.041, growthStability: 0.72, authenticity: "pass" },
  deals: null,
  signalsAvailable: true,
};

/** The example uses the default visibility a new Passport starts with. */
export const EXAMPLE_PASSPORT_TIERS = DEFAULT_FIELD_TIERS;
