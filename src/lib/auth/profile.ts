import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "@/lib/db/database.types";
import { ApiError } from "@/lib/http/errors";

export type AccountClient = SupabaseClient<Database>;

/** A server/provider boundary: errors can contain credentials, so discard them. */
export async function callProvider<T>(operation: () => PromiseLike<T>): Promise<T> {
  try {
    return await operation();
  } catch {
    throw new ApiError("SERVICE_UNAVAILABLE");
  }
}

export async function verifiedAccountId(client: AccountClient): Promise<string> {
  const { data, error } = await callProvider(() => client.auth.getUser());
  if (error) {
    if (error.status === 429) throw new ApiError("RATE_LIMITED");
    throw new ApiError([400, 401, 403].includes(error.status ?? 0) ? "UNAUTHENTICATED" : "SERVICE_UNAVAILABLE");
  }
  if (!data.user || !data.user.email_confirmed_at) throw new ApiError("UNAUTHENTICATED");
  const id = z.uuid().safeParse(data.user.id);
  if (!id.success) throw new ApiError("SERVICE_UNAVAILABLE");
  return id.data;
}

/** Derive identity here, never from the body or user-editable metadata. */
export async function ensureOwnProfile(client: AccountClient): Promise<void> {
  const userId = await verifiedAccountId(client);
  const { error } = await callProvider(() => client.from("profiles").upsert(
    { user_id: userId },
    { onConflict: "user_id", ignoreDuplicates: true },
  ));
  if (error) throw new ApiError("SERVICE_UNAVAILABLE");
}
