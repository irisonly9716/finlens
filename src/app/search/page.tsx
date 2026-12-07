import { redirect } from "next/navigation";
import type { JSX, ReactNode } from "react";
import { SearchForm } from "@/components/SearchForm";
import { SearchResults, companyHref } from "@/components/SearchResults";
import { SecUnavailable } from "@/components/SecUnavailable";
import { searchCompanies, type CompanyEntry } from "@/lib/domain/company-search";
import { getCompanyIndex } from "@/lib/sources/company-index";
import { parseSearchQuery } from "./search-params";

export const metadata = { title: "Search · FinLens" };

// PRD §6: search must work without JavaScript. The page reads searchParams here and has
// no <Suspense> boundary (and no loading.tsx), so the server sends the results in the
// first response instead of streaming them behind a fallback that only JavaScript can
// replace. Removing Suspense is what fixes no-JS search; `instant = false` is what lets
// Cache Components accept this route blocking on runtime data (searchParams).
export const instant = false;

function Shell({ children }: { children: ReactNode }): JSX.Element {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-12">
      <h1 className="mb-6 text-2xl font-semibold">Search companies</h1>
      {children}
    </main>
  );
}

export default async function SearchPage({
  searchParams,
}: PageProps<"/search">): Promise<JSX.Element> {
  const query = parseSearchQuery(await searchParams);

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

  const result = searchCompanies(index, query);
  // F1-1: an exact ticker hit goes straight to the company page.
  if (result.kind === "exact") redirect(companyHref(result.company));

  return (
    <Shell>
      <SearchForm defaultValue={query} />
      <div className="mt-6">
        <SearchResults query={query} result={result} />
      </div>
    </Shell>
  );
}
