import type { Metadata } from "next";

import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell } from "@/components/auth/auth-shell";
import { requireAuthenticatedUserForPage } from "@/lib/auth/require-authenticated-user";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage() {
  await requireAuthenticatedUserForPage();

  return (
    <AuthShell title="Choose a new password." description="Use a password that you don’t use for another account.">
      <AuthForm kind="reset-password" />
    </AuthShell>
  );
}
