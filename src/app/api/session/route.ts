import { requireAuthenticatedUser } from "@/lib/auth/require-authenticated-user";
import { privateJson, sessionErrorResponse } from "@/lib/http/responses";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const user = await requireAuthenticatedUser();
    return privateJson({ user });
  } catch (error: unknown) {
    return sessionErrorResponse(error);
  }
}
