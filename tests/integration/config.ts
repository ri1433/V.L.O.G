import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";

export const appOrigin = "http://localhost:3200";
export const mailOrigin = "http://127.0.0.1:54324";

/** Refuse hosted projects even when a developer already has credentials set. */
export function localIntegrationConfig() {
  const path = resolve(process.cwd(), ".env.local");
  const local = existsSync(path) ? parseEnv(readFileSync(path, "utf8")) : {};
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? local.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? local.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let url: URL;
  try {
    url = new URL(rawUrl ?? "");
  } catch {
    throw new Error("Start and configure the local backend before running integration tests.");
  }
  if (
    url.protocol !== "http:" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.port !== "54321" || url.pathname !== "/" ||
    url.username || url.password || url.search || url.hash
  ) {
    throw new Error("Integration tests require the loopback Supabase API on port 54321; remote backends are forbidden.");
  }
  if (!publishableKey || !/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(publishableKey)) {
    throw new Error("Configure the local backend's modern publishable key before running integration tests.");
  }
  return { apiOrigin: url.origin, publishableKey };
}
