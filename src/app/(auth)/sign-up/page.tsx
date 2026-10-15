import type { Metadata } from "next";

import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata: Metadata = { title: "Create an account" };

export default function SignUpPage() {
  return (
    <AuthShell title="A place for your story." description="Create your account. We’ll send you an email to confirm your address.">
      <AuthForm kind="sign-up" />
      <p className="mt-6 text-sm leading-relaxed text-neutral-400">VLOG is still growing. Try a test recording on this device; secure saving to your archive is coming next.</p>
    </AuthShell>
  );
}
