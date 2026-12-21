import { createHash, timingSafeEqual } from "node:crypto";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Whether two secrets are the same, without giving away how much of a wrong one matched. */
export const sameSecret = (given: string, want: string) => Boolean(given && want) && timingSafeEqual(digest(given), digest(want));
