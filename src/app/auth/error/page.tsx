import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/auth/auth-shell";

export const metadata: Metadata = { title: "Account access" };

export default async function AuthErrorPage({ searchParams }: Readonly<{
  searchParams: Promise<{ reason?: string | string[] }>;
}>) {
  const unavailable = (await searchParams).reason === "unavailable";

  return (
    <AuthShell
      title={unavailable ? "Please try again later." : "Let’s try another link."}
      description={unavailable
        ? "Account access is unavailable right now. Please come back in a little while."
        : "This link may have expired or already been used. You can request a new password reset link, or sign in."}
    >
      <div className="flex flex-col items-start gap-3">
        {!unavailable && <Link href="/forgot-password" className="inline-flex min-h-12 items-center rounded-lg bg-white px-5 py-3 text-base font-semibold text-neutral-950 hover:bg-neutral-200">Request a new reset link</Link>}
        <Link href="/sign-in" className="inline-flex min-h-12 items-center text-base underline underline-offset-4">Back to sign in</Link>
        <Link href="/" className="inline-flex min-h-12 items-center text-base underline underline-offset-4">Back to VLOG</Link>
      </div>
    </AuthShell>
  );
}
