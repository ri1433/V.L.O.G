import { describe, expect, it } from "vitest";

import { resetPasswordSchema, signInSchema, signUpSchema } from "@/lib/auth/schemas";
import { requireAppOrigin } from "@/lib/config/app";
import { MAX_AUTH_BODY_BYTES, readAuthJson } from "@/lib/security/request-body";

describe("canonical application origin", () => {
  it.each(["https://vlog.example", "http://localhost:3000", "http://127.0.0.1:3200", "http://[::1]:3000"])(
    "accepts a secure origin or loopback: %s", (origin) => {
      expect(requireAppOrigin(origin)).toBe(origin);
      expect(requireAppOrigin(`${origin}/`)).toBe(origin);
    },
  );

  it.each(["", "null", "http://vlog.example", "https://user:secret@vlog.example", "https://vlog.example/path", "https://vlog.example?secret=value", "https://vlog.example#secret", "ftp://vlog.example"])(
    "fails closed without disclosing unsafe configuration %#", (value) => {
      expect(() => requireAppOrigin(value)).toThrow("Authentication is not available");
    },
  );
});

describe("bounded JSON requests", () => {
  it("checks actual bytes despite a lying Content-Length", async () => {
    const request = new Request("https://vlog.example/api/auth/sign-in", {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": "1" },
      body: JSON.stringify({ data: "x".repeat(MAX_AUTH_BODY_BYTES) }),
    });
    await expect(readAuthJson(request)).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
  });

  it("bounds multibyte text by bytes instead of characters", async () => {
    const request = new Request("https://vlog.example", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "世".repeat(3000) }),
    });
    await expect(readAuthJson(request)).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
  });

  it("accepts JSON with an explicit charset", async () => {
    const request = new Request("https://vlog.example", {
      method: "POST", headers: { "content-type": "application/json; charset=utf-8" },
      body: '{"email":"person@example.test"}',
    });
    await expect(readAuthJson(request)).resolves.toEqual({ email: "person@example.test" });
  });

  it.each(["text/plain", "application/x-www-form-urlencoded", "multipart/form-data"])(
    "rejects simple-form media type %s", async (mediaType) => {
      const request = new Request("https://vlog.example", {
        method: "POST", headers: { "content-type": mediaType }, body: "{}",
      });
      await expect(readAuthJson(request)).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
    },
  );

  it("rejects invalid UTF-8 instead of replacing bytes in credentials", async () => {
    const request = new Request("https://vlog.example", {
      method: "POST", headers: { "content-type": "application/json" }, body: new Uint8Array([0xff]),
    });
    await expect(readAuthJson(request)).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
});

describe("account input policies", () => {
  const password = "  a long password  ";

  it("normalizes email whitespace without trimming passwords", () => {
    expect(signInSchema.parse({ email: " person@example.test ", password })).toEqual({
      email: "person@example.test", password,
    });
  });

  it("allows existing passwords shorter than the new-password policy during sign-in", () => {
    expect(signInSchema.safeParse({ email: "person@example.test", password: "old-short" }).success).toBe(true);
  });

  it.each(["a".repeat(11), "a".repeat(73), "世".repeat(25), "😀".repeat(11)])("rejects a new password outside the character/UTF-8 byte bounds %#", (password) => {
    expect(resetPasswordSchema.safeParse({ password, confirmPassword: password }).success).toBe(false);
  });

  it.each(["a".repeat(72), "世".repeat(24), "😀".repeat(12)])("accepts supported ASCII and Unicode password boundaries %#", (password) => {
    expect(resetPasswordSchema.safeParse({ password, confirmPassword: password }).success).toBe(true);
  });

  it("rejects confirmation mismatch and unexpected identity or role fields", () => {
    expect(resetPasswordSchema.safeParse({ password, confirmPassword: "different password" }).success).toBe(false);
    expect(signUpSchema.safeParse({ email: "person@example.test", password, confirmPassword: password, role: "admin" }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ password, confirmPassword: password, userId: "victim" }).success).toBe(false);
  });
});
