import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { requireSupabaseConfig } from "@/lib/config/supabase";
import type { Database } from "@/lib/db/database.types";
import { sessionCookieOptions } from "@/lib/supabase/cookie-options";

/** A fresh per-request client. Proxy refreshes cookies before read-only rendering. */
export async function createSupabaseServerClient({ readOnly = false }: { readOnly?: boolean } = {}) {
  const config = requireSupabaseConfig({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  const cookieStore = await cookies();

  return createServerClient<Database>(config.url, config.publishableKey, {
    // Pinned SDK support keeps a failed retry from destroying a prior email link.
    auth: { experimental: { appendPkceFlowIdToRedirects: true } },
    cookieOptions: sessionCookieOptions(),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        if (readOnly && cookiesToSet.length) {
          // Do not silently drop a refresh or attempt unsupported writes in RSC.
          throw new Error("Session cookies require refresh before rendering.");
        }
        for (const { name, value, options } of cookiesToSet) {
          cookieStore.set(name, value, options);
        }
      },
    },
  });
}
