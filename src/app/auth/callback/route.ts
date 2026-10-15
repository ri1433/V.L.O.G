import { handleAuthCallback } from "@/lib/auth/callback";

export async function GET(request: Request): Promise<Response> {
  return handleAuthCallback(request);
}
