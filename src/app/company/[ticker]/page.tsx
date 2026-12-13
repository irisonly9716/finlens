import { redirect } from "next/navigation";
import type { JSX, ReactNode } from "react";
import { companyHref } from "@/components/SearchResults";
import { SecUnavailable } from "@/components/SecUnavailable";
import { searchCompanies, type CompanyEntry } from "@/lib/domain/company-search";
import { getCompanyIndex } from "@/lib/sources/company-index";

// PRD §6: the company page must work without JavaScript. Like /search (0e2afac), the
// page awaits params and its data itself, with no <Suspense> boundary (and no
// loading.tsx), so the server sends the content in the first response instead of
// streaming it into a hidden <div> that only JavaScript reveals. A non-canonical URL
// then redirects with a real 307. `instant = false` lets Cache Components accept this
// route blocking on runtime data (params).
export const instant = false;

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment; // malformed %-escape: search for it as typed
  }
}

function Shell({ children }: { children: ReactNode }): JSX.Element {
  return <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-12">{children}</main>;
}

export default async function CompanyPage({
  params,
}: PageProps<"/company/[ticker]">): Promise<JSX.Element> {
  const ticker = safeDecode((await params).ticker);

  let index: CompanyEntry[];
  try {
    index = await getCompanyIndex();
  } catch (error) {
    console.error("Failed to load SEC ticker file", error);
    return (
      <Shell>
        <SecUnavailable />
      </Shell>
    );
  }

  const result = searchCompanies(index, ticker);
  // Unknown ticker → the F1-3 empty state with suggestions, not a 404.
  if (result.kind !== "exact") redirect(`/search?q=${encodeURIComponent(ticker)}`);
  const company = result.company;
  // Canonical URL uses the SEC spelling: /company/aapl → /company/AAPL, BRK.B → BRK-B.
  if (company.ticker !== ticker) redirect(companyHref(company));

  return (
    <Shell>
      <h1 className="text-2xl font-semibold">
        {company.name} <span className="font-mono text-zinc-500">({company.ticker})</span>
      </h1>
      <p className="mt-2 text-sm text-zinc-500">CIK {company.cik}</p>
      <p className="mt-6">Key metrics are coming soon.</p>
    </Shell>
  );
}
