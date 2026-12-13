import Link from "next/link";
import type { JSX } from "react";

/**
 * F3: the source page for a bad period or metric, or a period with no data (FY1990).
 * Rendered in place by the page with status 200 and noindex, not through notFound()
 * and not-found.tsx: with Cache Components that UI would only reach the page through
 * JavaScript (#33).
 */
export function SourceNotFound(): JSX.Element {
  return (
    <>
      <h1 className="text-2xl font-semibold">Source page not found</h1>
      <p className="mt-4">
        This source page doesn&apos;t exist: the period or metric isn&apos;t valid, or there is no
        data for it.
      </p>
      <p className="mt-4">
        <Link
          href="/"
          className="underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          Search for a company
        </Link>
      </p>
    </>
  );
}
