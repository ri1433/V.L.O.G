// @vitest-environment node
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const alice = "11111111-1111-4111-8111-111111111111";
const bob = "22222222-2222-4222-8222-222222222222";
const missingUser = "33333333-3333-4333-8333-333333333333";
const migrationDirectory = new URL("../../supabase/migrations/", import.meta.url);

describe("PostgreSQL migration privileges and RLS (test auth fixture)", () => {
  let database: PGlite;
  let seed: string;

  async function actAs(role: "anon" | "authenticated", userId = "") {
    await database.exec("reset role");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
    // Role is a fixed union, never a client-supplied SQL identifier.
    await database.exec(`set role ${role}`);
  }

  async function createBothProfiles() {
    await database.query(
      "insert into public.profiles (user_id, display_name) values ($1, 'Alice'), ($2, 'Bob')",
      [alice, bob],
    );
  }

  beforeAll(async () => {
    database = new PGlite();
    await database.waitReady;
    await database.exec(await readFile(new URL("./fixtures/auth.sql", import.meta.url), "utf8"));
    const migrations = (await readdir(migrationDirectory)).filter((file) => file.endsWith(".sql")).sort();
    expect(migrations.length).toBeGreaterThan(0);
    for (const migration of migrations) {
      await database.exec(await readFile(new URL(migration, migrationDirectory), "utf8"));
    }
    seed = await readFile(new URL("../../supabase/seed.sql", import.meta.url), "utf8");
  }, 60_000);

  beforeEach(async () => {
    await database.exec("reset role");
    await database.query("select set_config('request.jwt.claim.sub', '', false)");
    await database.exec("truncate public.profiles, public.prompts, auth.users cascade");
    await database.query("insert into auth.users (id) values ($1), ($2)", [alice, bob]);
    await database.exec(seed);
  });

  afterAll(async () => {
    await database?.close();
  });

  it("allows an authenticated owner to create, read, edit, and delete their profile", async () => {
    await actAs("authenticated", alice);
    await database.query("insert into public.profiles (user_id, display_name) values ($1, 'Alice')", [alice]);
    const initial = await database.query<{ user_id: string; display_name: string; created_at: Date; updated_at: Date }>(
      "select * from public.profiles",
    );
    expect(initial.rows).toHaveLength(1);
    expect(initial.rows[0]).toMatchObject({ user_id: alice, display_name: "Alice" });
    const updated = await database.query<{ display_name: string; created_at: Date; updated_at: Date }>(
      "update public.profiles set display_name = 'Alice A.' returning display_name, created_at, updated_at",
    );
    expect(updated.rows[0].display_name).toBe("Alice A.");
    expect(updated.rows[0].created_at).toEqual(initial.rows[0].created_at);
    expect(new Date(updated.rows[0].updated_at).getTime()).toBeGreaterThanOrEqual(
      new Date(initial.rows[0].updated_at).getTime(),
    );
    expect((await database.query("delete from public.profiles returning user_id")).rows).toEqual([{ user_id: alice }]);
    expect((await database.query("select * from public.profiles")).rows).toEqual([]);
  });

  it("hides other owners and makes cross-user updates and deletes affect zero rows", async () => {
    await createBothProfiles();
    await actAs("authenticated", alice);
    expect((await database.query("select user_id from public.profiles")).rows).toEqual([{ user_id: alice }]);
    expect((await database.query(
      "update public.profiles set display_name = 'Changed' where user_id = $1 returning user_id", [bob],
    )).rows).toEqual([]);
    expect((await database.query("delete from public.profiles where user_id = $1 returning user_id", [bob])).rows).toEqual([]);
    await actAs("authenticated", bob);
    expect((await database.query("select user_id, display_name from public.profiles")).rows).toEqual([
      { user_id: bob, display_name: "Bob" },
    ]);
  });

  it("rejects an insert with another user's identity", async () => {
    await actAs("authenticated", alice);
    await expect(database.query(
      "insert into public.profiles (user_id, display_name) values ($1, 'Impersonation')", [bob],
    )).rejects.toMatchObject({ code: "42501" });
  });

  it.each(["user_id", "created_at", "updated_at"])("prevents a client from changing %s", async (column) => {
    await createBothProfiles();
    await actAs("authenticated", alice);
    const value = column === "user_id" ? bob : "2000-01-01T00:00:00Z";
    await expect(database.query(`update public.profiles set ${column} = $1 where user_id = $2`, [value, alice]))
      .rejects.toMatchObject({ code: "42501" });
  });

  it("prevents a client from setting creation timestamps on insert", async () => {
    await actAs("authenticated", alice);
    await expect(database.query(
      "insert into public.profiles (user_id, created_at) values ($1, '2000-01-01')", [alice],
    )).rejects.toMatchObject({ code: "42501" });
  });

  it("advances the database-managed update timestamp without changing creation time", async () => {
    const originalTime = "2000-01-01T00:00:00.000Z";
    await database.query(
      "insert into public.profiles (user_id, display_name, created_at, updated_at) values ($1, 'Alice', $2, $2)",
      [alice, originalTime],
    );
    await actAs("authenticated", alice);
    const result = await database.query<{ created_at: Date; updated_at: Date }>(
      "update public.profiles set display_name = 'Alice A.' returning created_at, updated_at",
    );
    expect(result.rows[0].created_at.toISOString()).toBe(originalTime);
    expect(result.rows[0].updated_at.getTime()).toBeGreaterThan(new Date(originalTime).getTime());
  });

  it("fails closed for an authenticated database role without a subject", async () => {
    await createBothProfiles();
    await actAs("authenticated");
    expect((await database.query("select * from public.profiles")).rows).toEqual([]);
    expect((await database.query("select * from public.prompts")).rows).toEqual([]);
    await expect(database.query("insert into public.profiles (user_id) values ($1)", [alice]))
      .rejects.toMatchObject({ code: "42501" });
  });

  it.each(["profiles", "prompts"])("denies anonymous reads of %s even with a forged subject", async (table) => {
    await createBothProfiles();
    await actAs("anon", alice);
    await expect(database.query(`select * from public.${table}`)).rejects.toMatchObject({ code: "42501" });
  });

  it("denies anonymous profile mutation", async () => {
    await createBothProfiles();
    await actAs("anon", alice);
    await expect(database.query("insert into public.profiles (user_id) values ($1)", [missingUser]))
      .rejects.toMatchObject({ code: "42501" });
    await expect(database.query("update public.profiles set display_name = 'Changed'"))
      .rejects.toMatchObject({ code: "42501" });
    await expect(database.query("delete from public.profiles"))
      .rejects.toMatchObject({ code: "42501" });
  });

  it.each(["", "   ", " Alice", "Alice\n", "a".repeat(81)])("rejects invalid profile display names (%j)", async (name) => {
    await actAs("authenticated", alice);
    await expect(database.query("insert into public.profiles (user_id, display_name) values ($1, $2)", [alice, name]))
      .rejects.toMatchObject({ code: "23514" });
  });

  it("requires an existing Auth user and cascades profile removal when that user is removed", async () => {
    await expect(database.query("insert into public.profiles (user_id) values ($1)", [missingUser]))
      .rejects.toMatchObject({ code: "23503" });
    await createBothProfiles();
    await database.query("delete from auth.users where id = $1", [alice]);
    expect((await database.query("select user_id from public.profiles")).rows).toEqual([{ user_id: bob }]);
  });

  it("returns only active curated prompts to an authenticated user", async () => {
    await database.query(
      "insert into public.prompts (slug, category, prompt_text, is_active) values ('inactive', 'Family', 'Not yet published?', false)",
    );
    await actAs("authenticated", alice);
    const prompts = await database.query<{ slug: string; is_active: boolean }>("select slug, is_active from public.prompts");
    expect(prompts.rows).toHaveLength(6);
    expect(prompts.rows.every((prompt) => prompt.is_active && prompt.slug !== "inactive")).toBe(true);
  });

  it.each([
    "insert into public.prompts (slug, category, prompt_text) values ('injected', 'Family', 'Injected?')",
    "update public.prompts set prompt_text = 'Injected?'",
    "delete from public.prompts",
  ])("denies prompt curation by a signed-in client: %s", async (query) => {
    await actAs("authenticated", alice);
    await expect(database.query(query)).rejects.toMatchObject({ code: "42501" });
  });

  it.each([
    "insert into public.prompts (slug, category, prompt_text) values ('injected', 'Family', 'Injected?')",
    "update public.prompts set prompt_text = 'Injected?'",
    "delete from public.prompts",
  ])("denies anonymous prompt mutation: %s", async (query) => {
    await actAs("anon", alice);
    await expect(database.query(query)).rejects.toMatchObject({ code: "42501" });
  });

  it("keeps the prompt seed repeatable without creating user data or overwriting curation", async () => {
    const original = await database.query("select id, slug from public.prompts order by slug");
    await database.query("update public.prompts set prompt_text = 'Locally edited question?' where slug = 'childhood-home'");
    await database.exec(seed);
    expect((await database.query("select id, slug from public.prompts order by slug")).rows).toEqual(original.rows);
    expect((await database.query("select prompt_text from public.prompts where slug = 'childhood-home'")).rows)
      .toEqual([{ prompt_text: "Locally edited question?" }]);
    expect((await database.query("select * from public.profiles")).rows).toEqual([]);
    expect((await database.query("select count(*)::integer as count from auth.users")).rows).toEqual([{ count: 2 }]);
  });
});
