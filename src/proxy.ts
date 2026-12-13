import { NextResponse, type NextRequest } from "next/server";
import { normalizeTickerSegment } from "@/lib/domain/ticker-path";
import { supabaseConfig } from "@/lib/sources/supabase-env";
import { hasAuthCookie, updateSession } from "@/lib/sources/supabase-proxy";

// Runs before these routes render:
// 1. F1-1 / PRD §6 (#33): /company/aapl → /company/AAPL with a real 307. With Cache
//    Components a page's own redirect() can't change the status (the prerendered
//    shell already started the response with 200), so it only worked with
//    JavaScript. Pure string work: no SEC fetch here (Proxy can't use "use cache",
//    and the docs say to keep Proxy checks fast).
// 2. F6-1 (#16): refresh the Supabase session on the pages that read it (the company
//    page's watchlist control, /watchlist, /sign-in, /sign-up; Server Action POSTs go
//    to the same URLs). Only when an auth cookie is present, so anonymous visitors
//    never wait on Supabase.
export const config = {
  matcher: ["/company/:path*", "/watchlist", "/sign-in", "/sign-up"],
};

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** The 307 to the SEC ticker spelling, or null when the path needs no redirect. */
function tickerRedirect(request: NextRequest): NextResponse | null {
  // ["", "company", ticker, ...rest]
  const segments = request.nextUrl.pathname.split("/");
  if (segments[1] !== "company") return null;
  const raw = segments[2];
  if (raw === undefined || raw === "") return null;

  const ticker = normalizeTickerSegment(raw);
  if (ticker === safeDecode(raw)) return null;

  const url = request.nextUrl.clone();
  segments[2] = encodeURIComponent(ticker);
  url.pathname = segments.join("/");
  return NextResponse.redirect(url, 307);
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const redirect = tickerRedirect(request);
  if (redirect !== null) return redirect; // the next request refreshes the session

  const supabase = hasAuthCookie(request) ? supabaseConfig() : null;
  if (supabase === null) return NextResponse.next();
  return updateSession(request, supabase);
}
