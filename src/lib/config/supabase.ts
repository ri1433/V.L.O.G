import { z } from "zod";

const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

const configSchema = z.object({
  url: z.url().max(2048).refine((value) => {
    // Zod can run refinements after another URL check fails. Do not let a URL
    // constructor exception expose the original configuration value.
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return false;
    }
    const secure = url.protocol === "https:";
    const local = url.protocol === "http:" && localHosts.has(url.hostname);

    return (
      (secure || local) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname === "/"
    );
  }),
  publishableKey: z.string().regex(/^sb_publishable_[A-Za-z0-9_-]{16,}$/),
});

export type SupabaseConfig = z.infer<typeof configSchema>;

export class ConfigurationError extends Error {
  constructor() {
    // Never include validation inputs: these may contain a misplaced secret.
    super("Supabase configuration is missing or invalid.");
    this.name = "ConfigurationError";
  }
}

export function parseSupabaseConfig(input: {
  url: string | undefined;
  publishableKey: string | undefined;
}): SupabaseConfig | null {
  const url = input.url?.trim() || undefined;
  const publishableKey = input.publishableKey?.trim() || undefined;

  if (!url && !publishableKey) return null;

  const result = configSchema.safeParse({ url, publishableKey });
  if (!result.success) throw new ConfigurationError();

  return result.data;
}

export function requireSupabaseConfig(input: {
  url: string | undefined;
  publishableKey: string | undefined;
}): SupabaseConfig {
  const config = parseSupabaseConfig(input);
  if (!config) throw new ConfigurationError();
  return config;
}
