import type { Metadata } from "next";

import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Let’s get you back in." description="Enter your email address to request a link for a new password.">
      <AuthForm kind="forgot-password" />
    </AuthShell>
  );
}
