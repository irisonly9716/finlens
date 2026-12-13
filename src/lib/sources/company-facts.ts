import "server-only";
import { cacheLife } from "next/cache";
import type { XbrlFact } from "@/lib/domain/xbrl-facts";
import { fetchCompanyFacts } from "./sec";

/**
 * The F2 facts of one company (10-digit CIK), cached for a day (`days` profile). Only the
 * filtered XbrlFact[] is cached, not the raw companyfacts JSON. Errors are not cached;
 * a 404 (no XBRL facts) is, as [].
 */
export async function getCompanyFacts(cik: string): Promise<XbrlFact[]> {
  "use cache";
  cacheLife("days");
  return fetchCompanyFacts(cik);
}
