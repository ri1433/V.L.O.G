import { describe, expect, it } from "vitest";

import {
  ConfigurationError,
  parseSupabaseConfig,
  requireSupabaseConfig,
} from "@/lib/config/supabase";

const publishableKey = "sb_publishable_test_key_not_a_real_credential";
const valid = { url: "https://example.supabase.co", publishableKey };

describe("Supabase public configuration", () => {
  it("allows the public shell to run without backend configuration", () => {
    expect(parseSupabaseConfig({ url: undefined, publishableKey: undefined })).toBeNull();
    expect(parseSupabaseConfig({ url: " ", publishableKey: "" })).toBeNull();
    expect(() =>
      requireSupabaseConfig({ url: undefined, publishableKey: undefined }),
    ).toThrow(ConfigurationError);
  });

  it.each([
    { url: valid.url, publishableKey: undefined },
    { url: undefined, publishableKey },
    { ...valid, url: "not a URL" },
    { ...valid, url: "http://example.supabase.co" },
    { ...valid, url: "https://user:password@example.supabase.co" },
    { ...valid, url: "https://example.supabase.co?token=private" },
    { ...valid, url: "https://example.supabase.co#private" },
    { ...valid, url: "https://example.supabase.co/auth/v1" },
    { ...valid, publishableKey: "sb_secret_not_a_real_credential" },
    { ...valid, publishableKey: "eyJhbGciOiJIUzI1NiJ9.unverified.signature" },
    { ...valid, publishableKey: "sb_publishable_short" },
  ])("rejects incomplete or unsafe configuration case %#", (input) => {
    expect(() => parseSupabaseConfig(input)).toThrow(ConfigurationError);
  });

  it.each([
    "https://example.supabase.co",
    "https://auth.example.com/",
    "http://localhost:54321",
    "http://127.0.0.1:54321",
    "http://[::1]:54321",
  ])("accepts supported service origin %s", (url) => {
    expect(requireSupabaseConfig({ url, publishableKey })).toEqual({
      url,
      publishableKey,
    });
  });

  it("does not expose invalid input in its error", () => {
    const misplacedSecret = "sb_secret_never_print_this_value";
    try {
      requireSupabaseConfig({ ...valid, publishableKey: misplacedSecret });
      expect.fail("Expected invalid configuration to be rejected");
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(ConfigurationError);
      expect(String(error)).not.toContain(misplacedSecret);
    }
  });
});
