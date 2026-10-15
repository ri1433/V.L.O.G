import { expect, test } from "@playwright/test";

import { appOrigin } from "./config";
import {
  anonymousDatabaseClient, assertAnonymous, assertPrivateCookies, authenticatedDatabaseClient,
  authPost, check, consumeEmail, originalPassword, rejectedPassword, replacementPassword,
  sessionId, signin, signout, signup, stage, syntheticEmail,
} from "./helpers";

test("real account verification, login, recovery, password change and logout", async ({ page, browser }) => {
  const email = syntheticEmail();
  let firstCallback = "";
  await stage("registration accepts the provider's 72-byte password boundary without signing in", async () => {
    await signup(page, email);
    await signin(page, email, originalPassword, false);
  });
  await stage("captured verification mail completes PKCE in the requesting browser", async () => {
    firstCallback = await consumeEmail(page, email, "signup");
    await sessionId(page.context());
    await assertPrivateCookies(page.context(), page);
  });
  await stage("cross-site password changes are rejected before changing the account", async () => {
    const response = await authPost(page.context().request, "reset-password", {
      password: rejectedPassword, confirmPassword: rejectedPassword,
    }, "https://foreign.example.test");
    check(response.status() === 403, "cross-site mutation is denied");
    await signout(page);
    await page.goto("/account");
    await expect(page).toHaveURL(`${appOrigin}/sign-in`);
    await signin(page, email, originalPassword, true);
    await signout(page);
  });
  await stage("recovery retries stay generic and preserve the first pending email link", async () => {
    const first = await authPost(page.context().request, "forgot-password", { email });
    check(first.status() === 200, "recovery request accepted");
    const firstBody: unknown = await first.json();
    const retry = await authPost(page.context().request, "forgot-password", { email });
    check(retry.status() === 200, "per-address throttle is enumeration-resistant");
    check(JSON.stringify(await retry.json()) === JSON.stringify(firstBody), "retry response does not reveal account state");
    await consumeEmail(page, email, "recovery");
    await assertPrivateCookies(page.context(), page);
  });
  await stage("the recovered session updates only its own password", async () => {
    await page.getByLabel("New password", { exact: true }).fill(replacementPassword);
    await page.getByLabel("Confirm password", { exact: true }).fill(replacementPassword);
    await page.getByRole("button", { name: "Save new password", exact: true }).click();
    await expect(page).toHaveURL(`${appOrigin}/account`);
    await signout(page);
    await signin(page, email, originalPassword, false);
    await signin(page, email, replacementPassword, true);
    await signout(page);
  });
  await stage("replayed callbacks cannot restore a signed-out session", async () => {
    await page.goto(firstCallback);
    await expect(page).toHaveURL(`${appOrigin}/auth/error`);
    await assertAnonymous(page.context());
  });
  await stage("recovery responses for missing accounts match throttled existing accounts", async () => {
    const context = await browser.newContext();
    try {
      const missingEmail = syntheticEmail();
      const replies: Array<{ status: number; body: unknown }> = [];
      for (const address of [email, email, missingEmail, missingEmail]) {
        const response = await authPost(context.request, "forgot-password", { email: address });
        replies.push({ status: response.status(), body: await response.json() });
      }
      check(replies.every((reply) => reply.status === 200), "existing/missing recovery status is identical");
      check(replies.every((reply) => JSON.stringify(reply.body) === JSON.stringify(replies[0].body)), "existing/missing recovery body is identical");
    } finally {
      await context.close();
    }
  });
});

test("real authenticated PostgreSQL policies isolate two accounts", async ({ browser }) => {
  const aliceEmail = syntheticEmail();
  const bobEmail = syntheticEmail();
  const unicodePassword = "世".repeat(24); // 24 characters, exactly 72 UTF-8 bytes.
  const aliceContext = await browser.newContext();
  const bobContext = await browser.newContext();
  let alice: Awaited<ReturnType<typeof authenticatedDatabaseClient>> | undefined;
  let bob: Awaited<ReturnType<typeof authenticatedDatabaseClient>> | undefined;
  try {
    await stage("separate real accounts verify email, including the Unicode byte boundary", async () => {
      const alicePage = await aliceContext.newPage();
      const bobPage = await bobContext.newPage();
      await signup(alicePage, aliceEmail);
      await consumeEmail(alicePage, aliceEmail, "signup");
      await signup(bobPage, bobEmail, unicodePassword);
      await consumeEmail(bobPage, bobEmail, "signup");
      check((await sessionId(aliceContext)) !== (await sessionId(bobContext)), "browser sessions have different identities");
      alice = await authenticatedDatabaseClient(aliceEmail, originalPassword);
      bob = await authenticatedDatabaseClient(bobEmail, unicodePassword);
    });
    check(alice && bob, "database test identities are ready");
    const accountA = alice;
    const accountB = bob;
    await stage("profile initialization is durable and repeatable without overwriting names", async () => {
      const own = await accountA.client.from("profiles").select("user_id");
      check(!own.error && own.data.length === 1 && own.data[0].user_id === accountA.userId, "owner sees exactly their profile");
      const changed = await accountA.client.from("profiles").update({ display_name: "Synthetic test display name" }).eq("user_id", accountA.userId);
      check(!changed.error, "owner can update their display name");
      const login = await authPost(aliceContext.request, "sign-in", { email: aliceEmail, password: originalPassword });
      check(login.status() === 200, "a repeated login succeeds");
      const preserved = await accountA.client.from("profiles").select("display_name").single();
      check(!preserved.error && preserved.data.display_name === "Synthetic test display name", "profile initialization preserves existing fields");
    });
    await stage("cross-user reads, updates and deletes have no effect", async () => {
      const read = await accountA.client.from("profiles").select("user_id").eq("user_id", accountB.userId);
      check(!read.error && read.data.length === 0, "another user's profile is hidden");
      const update = await accountA.client.from("profiles").update({ display_name: "Forbidden change" }).eq("user_id", accountB.userId).select("user_id");
      check(!update.error && update.data.length === 0, "cross-user update changes no rows");
      const remove = await accountA.client.from("profiles").delete().eq("user_id", accountB.userId).select("user_id");
      check(!remove.error && remove.data.length === 0, "cross-user deletion changes no rows");
      const remaining = await accountB.client.from("profiles").select("user_id,display_name").single();
      check(!remaining.error && remaining.data.user_id === accountB.userId && remaining.data.display_name === null, "other owner's profile survives unchanged");
    });
    await stage("anonymous reads and forged ownership insertion are denied", async () => {
      const anonymous = anonymousDatabaseClient();
      const read = await anonymous.from("profiles").select("user_id");
      check(Boolean(read.error), "anonymous profile access is denied");
      const forged = await accountA.client.from("profiles").insert({ user_id: accountB.userId });
      check(forged.error?.code === "42501", "forged ownership fails RLS");
      const prompts = await accountA.client.from("prompts").select("id");
      check(!prompts.error && prompts.data.length > 0, "authenticated curated prompts are available");
    });
  } finally {
    await alice?.client.auth.signOut({ scope: "local" });
    await bob?.client.auth.signOut({ scope: "local" });
    await aliceContext.close();
    await bobContext.close();
  }
});
