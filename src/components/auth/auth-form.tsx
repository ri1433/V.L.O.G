"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { z } from "zod";

import { submitAuth } from "@/components/auth/request";
import { newPasswordError } from "@/lib/auth/password-policy";

type FormKind = "sign-in" | "sign-up" | "forgot-password" | "reset-password";
type Field = "email" | "password" | "confirmPassword";
type FieldErrors = Partial<Record<Field, string>>;

const labels: Record<FormKind, string> = {
  "sign-in": "Sign in",
  "sign-up": "Create account",
  "forgot-password": "Send reset link",
  "reset-password": "Save new password",
};

const inputClass = "min-h-12 w-full rounded-lg border border-neutral-600 bg-neutral-950 px-4 py-3 text-base text-white aria-invalid:border-red-400 disabled:opacity-60";

export function AuthForm({ kind }: Readonly<{ kind: FormKind }>) {
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");
  const submissionPending = useRef(false);
  const includesEmail = kind !== "reset-password";
  const includesPassword = kind !== "forgot-password";
  const newPassword = kind === "sign-up" || kind === "reset-password";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submissionPending.current) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const fields: Record<string, string> = {};
    const nextErrors: FieldErrors = {};
    setFailure("");
    setMessage("");

    if (includesEmail) {
      fields.email = String(data.get("email") ?? "").trim();
      if (!z.email().max(254).safeParse(fields.email).success) nextErrors.email = "Enter a valid email address.";
    }
    if (includesPassword) {
      fields.password = String(data.get("password") ?? "");
      if (!fields.password.length) nextErrors.password = "Enter your password.";
      else if (newPassword) nextErrors.password = newPasswordError(fields.password);
      else if (fields.password.length > 128) nextErrors.password = "Use no more than 128 characters for your password.";
    }
    if (newPassword) {
      fields.confirmPassword = String(data.get("confirmPassword") ?? "");
      if (fields.confirmPassword !== fields.password || !fields.confirmPassword.length) {
        nextErrors.confirmPassword = "Enter the same password again.";
      }
    }

    // An optional validation result must not leave a spurious invalid field key.
    const invalidFields = (Object.keys(nextErrors) as Field[]).filter((field) => nextErrors[field]);
    setErrors(Object.fromEntries(invalidFields.map((field) => [field, nextErrors[field]])));
    const firstInvalid = invalidFields[0];
    if (firstInvalid) {
      (form.elements.namedItem(firstInvalid) as HTMLInputElement | null)?.focus();
      return;
    }

    submissionPending.current = true;
    setPending(true);
    const result = await submitAuth(kind, fields);
    if (!result.ok) {
      setFailure(result.message);
      setPending(false);
      submissionPending.current = false;
      return;
    }

    form.reset();
    if ("redirectTo" in result) {
      // A full navigation discards prefetched pages from the previous session.
      window.location.replace(result.redirectTo);
      return;
    }
    setMessage(result.message);
    setPending(false);
    submissionPending.current = false;
  }

  return (
    <>
      <form action={`/api/auth/${kind}`} method="post" onSubmit={handleSubmit} noValidate aria-label={labels[kind]} aria-busy={pending}>
        {Object.keys(errors).length > 0 && <p role="alert" className="mb-6 text-base">Please check the fields below.</p>}
        <fieldset disabled={pending} className="space-y-6">
          <legend className="sr-only">{labels[kind]} details</legend>
          {includesEmail && (
            <div>
              <label htmlFor="email" className="mb-2 block text-base font-medium">Email address</label>
              <input id="email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required maxLength={254} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "email-error" : undefined} className={inputClass} />
              {errors.email && <p id="email-error" className="mt-2 text-sm text-red-300">{errors.email}</p>}
            </div>
          )}
          {includesPassword && (
            <div>
              <label htmlFor="password" className="mb-2 block text-base font-medium">{kind === "reset-password" ? "New password" : "Password"}</label>
              {newPassword && <p id="password-hint" className="mb-3 text-base leading-relaxed text-neutral-400">Use at least 12 characters. A few memorable words can help.</p>}
              <input id="password" name="password" type="password" autoComplete={newPassword ? "new-password" : "current-password"} required minLength={newPassword ? 12 : 1} maxLength={newPassword ? 72 : 128} aria-invalid={Boolean(errors.password)} aria-describedby={[newPassword ? "password-hint" : "", errors.password ? "password-error" : ""].filter(Boolean).join(" ") || undefined} className={inputClass} />
              {errors.password && <p id="password-error" className="mt-2 text-sm text-red-300">{errors.password}</p>}
            </div>
          )}
          {newPassword && (
            <div>
              <label htmlFor="confirm-password" className="mb-2 block text-base font-medium">Confirm password</label>
              <input id="confirm-password" name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={72} aria-invalid={Boolean(errors.confirmPassword)} aria-describedby={errors.confirmPassword ? "confirm-password-error" : undefined} className={inputClass} />
              {errors.confirmPassword && <p id="confirm-password-error" className="mt-2 text-sm text-red-300">{errors.confirmPassword}</p>}
            </div>
          )}
          <button type="submit" className="min-h-12 w-full rounded-lg bg-white px-5 py-3 text-base font-semibold text-neutral-950 hover:bg-neutral-200 disabled:cursor-wait disabled:opacity-60">
            {pending ? "Please wait…" : labels[kind]}
          </button>
        </fieldset>
        <div role="status" aria-live="polite" aria-atomic="true" className="mt-4 text-base leading-relaxed text-neutral-300">
          {pending ? "Please wait while we complete your request." : message}
        </div>
        {failure && <p role="alert" className="mt-4 rounded-lg border border-neutral-700 p-4 text-base leading-relaxed">{failure}</p>}
        <noscript><p className="mt-4 text-base">Turn on JavaScript in your browser to use account access.</p></noscript>
      </form>
      <div className="mt-8 flex flex-col items-start gap-2 border-t border-neutral-800 pt-6 text-base">
        {kind === "sign-in" && <>
          <Link href="/forgot-password" className="inline-flex min-h-12 items-center underline underline-offset-4">Forgot your password?</Link>
          <Link href="/sign-up" className="inline-flex min-h-12 items-center underline underline-offset-4">Create an account</Link>
        </>}
        {(kind === "sign-up" || kind === "forgot-password") && <Link href="/sign-in" className="inline-flex min-h-12 items-center underline underline-offset-4">Back to sign in</Link>}
        {kind === "reset-password" && <Link href="/account" className="inline-flex min-h-12 items-center underline underline-offset-4">Back to your account</Link>}
      </div>
    </>
  );
}
