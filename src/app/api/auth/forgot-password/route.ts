import { handleAuthPost } from "@/lib/auth/operations";

export async function POST(request: Request): Promise<Response> {
  return handleAuthPost(request, "forgot-password");
}
