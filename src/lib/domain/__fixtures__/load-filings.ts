// Test helper: map a submissions fixture (SEC JSON shape) to domain SecFilings, every
// form included (the domain filters forms itself). aapl-submissions.json is an excerpt
// of https://data.sec.gov/submissions/CIK0000320193.json (Apple), downloaded
// 2026-12-13: a few top-level fields and the first 64 entries of every
// filings.recent array (2026-12-10 back to 2026-04-30), SEC values unchanged.
import type { CompanyFilings, SecFiling } from "../sec-filing";

export interface SubmissionsFixture {
  cik: string;
  filings: {
    recent: {
      form: string[];
      filingDate: string[];
      acceptanceDateTime: string[];
      accessionNumber: string[];
      items: string[];
      primaryDocument: string[];
    };
  };
}

export function filingsOf(json: SubmissionsFixture): CompanyFilings {
  const r = json.filings.recent;
  const filings: SecFiling[] = r.form.map((form, i) => ({
    form,
    filingDate: r.filingDate[i],
    acceptanceDateTime: r.acceptanceDateTime[i],
    accessionNumber: r.accessionNumber[i],
    items: r.items[i],
    primaryDocument: r.primaryDocument[i],
  }));
  return { cik: json.cik, filings };
}
