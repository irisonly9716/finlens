import Link from "next/link";
import type { JSX } from "react";

// not-found.js components receive no props, so this message is general.
export default function SourceNotFound(): JSX.Element {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-12">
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
    </main>
  );
}
