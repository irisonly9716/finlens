import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

// Vercel Cron sends `Authorization: Bearer <CRON_SECRET>` (Vercel docs, "Securing
// cron jobs"). Both sides are hashed to the same length first, so timingSafeEqual
// compares in constant time and the secret's length doesn't leak either.

/** Whether the Authorization header is exactly `Bearer <secret>`. */
export function isAuthorizedCron(header: string | null, secret: string): boolean {
  if (header === null || secret === "") return false;
  const given = createHash("sha256").update(header).digest();
  const expected = createHash("sha256").update(`Bearer ${secret}`).digest();
  return timingSafeEqual(given, expected);
}
