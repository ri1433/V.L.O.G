import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { parseSupabaseConfig } from "@/lib/config/supabase";
import type { Database } from "@/lib/db/database.types";
import { sessionCookieOptions } from "@/lib/supabase/cookie-options";

/** Refresh cookies before protected Server Components run; they authorize again. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const cacheHeaders = new Headers({
    "Cache-Control": "private, no-store, max-age=0",
    Pragma: "no-cache",
    Expires: "0",
  });
  try {
    const config = parseSupabaseConfig({
      url: process.env.NEXT_PUBLIC_SUPABASE_URL,
      publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    });
    if (config) {
      const client = createServerClient<Database>(config.url, config.publishableKey, {
        cookieOptions: sessionCookieOptions(),
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll(cookiesToSet, headers) {
            for (const [name, value] of Object.entries(headers)) cacheHeaders.set(name, value);
            for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
            // Carry every Set-Cookie, including removals from earlier SDK writes.
            const priorCookies = response.cookies.getAll();
            response = NextResponse.next({ request });
            for (const cookie of priorCookies) response.cookies.set(cookie);
            for (const { name, value, options } of cookiesToSet) {
              response.cookies.set(name, value, options);
            }
          },
        },
      });
      await client.auth.getUser();
    }
  } catch {
    // Protected pages independently fail closed with a safe availability screen.
    // Raw SDK exceptions can contain credentials; never log them here.
  }
  for (const [name, value] of cacheHeaders) response.headers.set(name, value);
  response.headers.set("Vary", "Cookie");
  return response;
}

export const config = { matcher: ["/account/:path*", "/reset-password/:path*"] };
