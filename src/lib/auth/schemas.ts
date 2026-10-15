import { z } from "zod";
import { newPasswordError } from "@/lib/auth/password-policy";

const email = z.string().trim().max(254).pipe(z.email());
// Preserve passwords byte-for-byte: whitespace can be intentional.
const password = z.string().superRefine((value, context) => {
  const message = newPasswordError(value);
  if (message) context.addIssue({ code: "custom", message });
});
const confirmedPassword = z.strictObject({ password, confirmPassword: password }).refine(
  (input) => input.password === input.confirmPassword,
  { message: "Passwords must match.", path: ["confirmPassword"] },
);

// Existing provider accounts may predate the current new-password policy.
export const signInSchema = z.strictObject({ email, password: z.string().min(1).max(128) });
export const signUpSchema = z.strictObject({ email, password, confirmPassword: password }).refine(
  (input) => input.password === input.confirmPassword,
  { message: "Passwords must match.", path: ["confirmPassword"] },
);
export const forgotPasswordSchema = z.strictObject({ email });
export const resetPasswordSchema = confirmedPassword;
export const signOutSchema = z.strictObject({});
