import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/auth/auth-shell";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { requireAuthenticatedUserForPage } from "@/lib/auth/require-authenticated-user";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  await requireAuthenticatedUserForPage();

  return (
    <AuthShell title="Your account." description="You’re signed in to VLOG.">
      <section aria-labelledby="recording-heading" className="rounded-xl border border-neutral-800 p-6">
        <h2 id="recording-heading" className="text-xl font-medium">Your story starts here.</h2>
        <p className="mt-3 text-base leading-relaxed text-neutral-300">Try recording and reviewing a test story on this device. Secure saving to your archive is coming next.</p>
        <Link href="/account/record" className="mt-5 inline-flex min-h-12 items-center rounded-lg bg-record px-6 py-3 font-medium text-white">Try the recorder</Link>
      </section>
      <div className="mt-8 space-y-6">
        <Link href="/reset-password" className="inline-flex min-h-12 items-center text-base underline underline-offset-4">Change your password</Link>
        <SignOutButton />
      </div>
    </AuthShell>
  );
}
