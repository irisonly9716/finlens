import { NextResponse, type NextRequest } from "next/server";
import { normalizeTickerSegment } from "@/lib/domain/ticker-path";

// F1-1 / PRD §6 (#33): /company/aapl → /company/AAPL with a real 307, before any page
// renders. With Cache Components a page's own redirect() can't change the status
// (the prerendered shell already started the response with 200), so it only worked
// with JavaScript. Pure string work: no SEC fetch here (Proxy can't use "use cache",
// and the docs say to keep Proxy checks fast).
export const config = {
  matcher: "/company/:path*",
};

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function proxy(request: NextRequest): NextResponse {
  // ["", "company", ticker, ...rest]
  const segments = request.nextUrl.pathname.split("/");
  const raw = segments[2];
  if (raw === undefined || raw === "") return NextResponse.next();

  const ticker = normalizeTickerSegment(raw);
  if (ticker === safeDecode(raw)) return NextResponse.next();

  const url = request.nextUrl.clone();
  segments[2] = encodeURIComponent(ticker);
  url.pathname = segments.join("/");
  return NextResponse.redirect(url, 307);
}
