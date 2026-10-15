"use client";

import { useRef, useState } from "react";

import { submitAuth } from "@/components/auth/request";

export function SignOutButton() {
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  const submissionPending = useRef(false);

  async function signOut() {
    if (submissionPending.current) return;
    submissionPending.current = true;
    setPending(true);
    setFailure("");
    const result = await submitAuth("sign-out", {});
    if (result.ok && "redirectTo" in result) {
      window.location.replace(result.redirectTo);
      return;
    }
    setFailure(result.ok ? "We couldn’t confirm sign out. Please try again." : result.message);
    setPending(false);
    submissionPending.current = false;
  }

  return (
    <div>
      <button type="button" onClick={signOut} disabled={pending} className="min-h-12 rounded-lg border border-neutral-600 px-5 py-3 text-base font-medium hover:bg-neutral-900 disabled:cursor-wait disabled:opacity-60">
        {pending ? "Signing out…" : "Sign out"}
      </button>
      <p role="status" aria-live="polite" className="mt-3 text-base text-neutral-300">{pending ? "Signing out of your account." : ""}</p>
      {failure && <p role="alert" className="mt-3 text-base leading-relaxed">{failure}</p>}
    </div>
  );
}
