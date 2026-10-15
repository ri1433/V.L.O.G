import "server-only";

import { z } from "zod";
import { redirect } from "next/navigation";

import { ConfigurationError } from "@/lib/config/supabase";
import { ApiError } from "@/lib/http/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const userIdSchema = z.uuid();

export type AuthenticatedUser = Readonly<{ id: string }>;

/** Only the identity verified by the authentication provider crosses this boundary. */
async function verifiedUser(readOnly: boolean): Promise<AuthenticatedUser> {
  try {
    const client = await createSupabaseServerClient({ readOnly });
    // getSession() or a client-supplied user ID is not an authorization check.
    const { data, error } = await client.auth.getUser();

    if (error) {
      const invalidCredentials = [400, 401, 403].includes(error.status ?? 0);
      throw new ApiError(invalidCredentials ? "UNAUTHENTICATED" : "SERVICE_UNAVAILABLE");
    }

    if (!data.user) throw new ApiError("UNAUTHENTICATED");

    const id = userIdSchema.safeParse(data.user.id);
    if (!id.success) throw new ApiError("SERVICE_UNAVAILABLE");
    if (!data.user.email_confirmed_at) throw new ApiError("UNAUTHENTICATED");

    return { id: id.data };
  } catch (error: unknown) {
    if (error instanceof ApiError) throw error;
    if (error instanceof ConfigurationError) {
      throw new ApiError("SERVICE_UNAVAILABLE");
    }
    // Provider/network exceptions may contain tokens, URLs, or response bodies.
    throw new ApiError("SERVICE_UNAVAILABLE");
  }
}

export function requireAuthenticatedUser(): Promise<AuthenticatedUser> {
  return verifiedUser(false);
}

/** Pages still verify at the data boundary; a Proxy redirect is not authorization. */
export async function requireAuthenticatedUserForPage(): Promise<AuthenticatedUser> {
  try {
    return await verifiedUser(true);
  } catch (error: unknown) {
    if (error instanceof ApiError && error.code === "UNAUTHENTICATED") {
      redirect("/sign-in");
    }
    redirect("/auth/error?reason=unavailable");
  }
}
