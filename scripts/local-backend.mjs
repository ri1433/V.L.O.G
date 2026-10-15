#!/usr/bin/env node
// Run only the local Supabase development stack. No hosted-project operations.
import { spawn } from "node:child_process";
import { writeSync } from "node:fs";
import { chmod, mkdir, open, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cache = resolve(root, ".cache/supabase");
const dockerConfig = resolve(cache, "docker");
const envFile = resolve(root, ".env.local");
const command = process.argv[2] ?? "status";
const excluded = "realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor";
const cliEnv = {
  ...process.env,
  SUPABASE_HOME: cache,
  // These containers communicate locally. Inherited Docker web-proxy settings
  // break the slim Auth image's BusyBox loopback health check (no_proxy ignored).
  // Keep the user's Docker configuration untouched; public images need no login.
  DOCKER_CONFIG: dockerConfig,
  SUPABASE_TELEMETRY_DISABLED: "1",
  // Official digest-pinned images fit constrained cloud development disks.
  SUPABASE_USE_SLIM_IMAGES: "true",
  // The CLI's official Docker Hub mirror works in this cloud environment.
  SUPABASE_INTERNAL_IMAGE_REGISTRY: process.env.SUPABASE_INTERNAL_IMAGE_REGISTRY ?? "docker.io",
};

await mkdir(cache, { recursive: true, mode: 0o700 });
await chmod(cache, 0o700);
await mkdir(dockerConfig, { recursive: true, mode: 0o700 });
try {
  await writeFile(resolve(dockerConfig, "config.json"), "{}\n", { mode: 0o600, flag: "wx" });
} catch (error) {
  if (error.code !== "EEXIST") throw error;
}

async function cli(args, label) {
  const logPath = resolve(cache, `${label}.log`);
  const log = await open(logPath, "w", 0o600);
  await log.chmod(0o600);
  let output = "";
  const child = spawn("npx", ["--yes", "supabase@2.120.0", ...args], {
    cwd: root,
    env: cliEnv,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (data) => { output += data; writeSync(log.fd, data); });
  child.stderr.on("data", (data) => { writeSync(log.fd, data); });
  const onSignal = () => child.kill("SIGTERM");
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  try {
    const code = await new Promise((resolveExit, reject) => {
      child.once("error", reject);
      child.once("close", resolveExit);
    });
    if (code !== 0) throw new Error(`${label} failed. Inspect ${logPath} locally; logs can contain local credentials and must not be shared.`);
    return output;
  } finally {
    process.removeListener("SIGINT", onSignal);
    process.removeListener("SIGTERM", onSignal);
    await log.close();
  }
}

function localUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && !url.username && !url.password;
  } catch { return false; }
}

async function status() {
  const values = JSON.parse(await cli(["status", "--output", "json"], "status"));
  if (!localUrl(values.API_URL) || !values.PUBLISHABLE_KEY?.startsWith("sb_publishable_")) {
    throw new Error("The running stack did not provide a loopback API URL and modern publishable key.");
  }
  if (!localUrl(values.MAILPIT_URL)) {
    throw new Error("The running stack did not provide a loopback captured-email URL.");
  }
  const apiHeaders = { apikey: values.PUBLISHABLE_KEY };
  await Promise.all([
    probe("Auth", new URL("auth/v1/health", `${values.API_URL}/`), apiHeaders),
    probe("PostgREST", new URL("rest/v1/", `${values.API_URL}/`), apiHeaders),
    probe("Captured email", new URL("api/v1/messages", `${values.MAILPIT_URL}/`)),
  ]);
  return values;
}

async function probe(name, url, headers = {}) {
  let response;
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(5000), redirect: "error" });
  } catch {
    throw new Error(`${name} did not respond to its local readiness request.`);
  }
  await response.body?.cancel();
  if (response.status !== 200) throw new Error(`${name} readiness returned HTTP ${response.status}.`);
}

async function configure(values) {
  let original = "";
  try { original = await readFile(envFile, "utf8"); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const existing = parseEnv(original);
  const updates = {
    NEXT_PUBLIC_SUPABASE_URL: values.API_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: values.PUBLISHABLE_KEY,
  };
  for (const [name, value] of Object.entries(updates)) {
    if (existing[name] && existing[name] !== value) {
      throw new Error(`${name} already has a different value in .env.local. Preserved that file. Select the intended backend explicitly before configuring local integration.`);
    }
  }
  if (!existing.APP_ORIGIN) updates.APP_ORIGIN = "http://localhost:3000";
  let updated = original;
  for (const [name, value] of Object.entries(updates)) {
    const pattern = new RegExp(`^(?:export\\s+)?${name}\\s*=.*$`, "m");
    if (pattern.test(updated)) updated = updated.replace(pattern, `${name}=${value}`);
    else updated += `${updated && !updated.endsWith("\n") ? "\n" : ""}${name}=${value}\n`;
  }
  if (updated !== original) {
    const temporary = `${envFile}.${process.pid}.tmp`;
    await writeFile(temporary, updated, { mode: 0o600, flag: "wx" });
    await rename(temporary, envFile);
  }
  console.log("Local public URL/key and APP_ORIGIN are present in ignored .env.local; existing unrelated settings were preserved.");
}

try {
  if (command === "start") {
    console.log("Starting local Postgres, Auth, gateway, PostgREST, and captured email. First startup downloads verified container images.");
    await cli(["start", "--exclude", excluded], "start");
    await cli(["migration", "up", "--local"], "migrate");
    const values = await status();
    await configure(values);
    console.log("Local backend ready. API: http://127.0.0.1:54321; captured email: http://127.0.0.1:54324. Restart Next.js after configuration changes.");
  } else if (command === "stop") {
    await cli(["stop"], "stop");
    console.log("Local backend stopped; Docker volumes retain local development data.");
  } else if (command === "migrate") {
    await cli(["migration", "up", "--local"], "migrate");
    console.log("Pending local migrations applied without resetting data.");
  } else if (command === "configure") {
    await configure(await status());
  } else if (command === "status") {
    await status();
    console.log("Local backend is running and has a modern publishable key. API: http://127.0.0.1:54321; captured email: http://127.0.0.1:54324.");
  } else {
    throw new Error("Usage: node scripts/local-backend.mjs [start|stop|status|configure|migrate]");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Local backend operation failed.");
  process.exitCode = 1;
}
