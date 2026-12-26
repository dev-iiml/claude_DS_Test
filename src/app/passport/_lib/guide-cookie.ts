/** Device-level "I've seen the Passport guide" preference (see `guide-actions.ts`). */
export const PASSPORT_GUIDE_COOKIE = "cc_passport_guide";

/** The cookie value that hides the guide for one account (another account on the same device still sees it). */
export const guideHiddenValue = (userId: string) => `hidden:${userId}`;
