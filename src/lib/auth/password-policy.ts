/** GoTrue currently hashes passwords with bcrypt, which accepts at most 72 bytes. */
export const MAX_PASSWORD_BYTES = 72;
export const MIN_PASSWORD_CHARACTERS = 12;

/** Shared by browser and server; never trim or normalize a password. */
export function newPasswordError(password: string): string | undefined {
  if ([...password].length < MIN_PASSWORD_CHARACTERS) {
    return "Use at least 12 characters for your password.";
  }
  if (new TextEncoder().encode(password).byteLength > MAX_PASSWORD_BYTES) {
    return "This password is too long. Use fewer characters, especially symbols.";
  }
}
