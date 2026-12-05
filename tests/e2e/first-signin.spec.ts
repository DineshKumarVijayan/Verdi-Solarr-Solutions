import { expect, test } from "@playwright/test";

// First sign-in with a temporary password: a pasted space around it is ignored, and a wrong temporary
// password on the "choose your own" screen says plainly that the new password was NOT saved.

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const H = { Origin: BASE, "Content-Type": "application/json" };
const MOBILE = `7${String(Date.now()).slice(-9)}`;

test.afterAll(async ({ request }) => {
  const users = (await (await request.get("/api/admin/users")).json()).users as { id: number; mobile: string; displayName: string; role: string }[];
  const u = users.find((x) => x.mobile?.endsWith(MOBILE));
  if (u) await request.put(`/api/admin/users/${u.id}`, { headers: H, data: { email: "", mobile: MOBILE, displayName: u.displayName, role: u.role, isActive: false } });
});

test("temporary password: spaces around it are ignored; a wrong one says the new password was not saved", async ({ request, browser }) => {
  expect((await request.post("/api/admin/users", { headers: H, data: { email: "", mobile: MOBILE, password: "Temp4827Solar", displayName: "First Sign-in", role: "viewer", isActive: true } })).status()).toBe(201);
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await page.goto("/admin");
  await page.getByLabel("Mobile number").fill(MOBILE);
  await page.getByLabel("Password", { exact: true }).fill("  Temp4827Solar "); // pasted with spaces
  await page.getByTestId("admin-login-submit").click();
  await expect(page.getByTestId("admin-change-password-form")).toBeVisible();

  // a wrong temporary password on the change screen: clear message, nothing saved
  await page.getByLabel("Current or temporary password").fill("Temp4827Solarr");
  await page.getByTestId("cp-new").fill("MyOwn#Pass2026");
  await page.getByTestId("cp-confirm").fill("MyOwn#Pass2026");
  await page.getByTestId("cp-submit").click();
  await expect(page.getByRole("alert")).toContainText("NOT saved");

  // the right one works
  await page.getByLabel("Current or temporary password").fill("Temp4827Solar ");
  await page.getByTestId("cp-submit").click();
  await expect(page.getByTestId("admin-sign-out")).toBeVisible();
  expect((await ctx.request.post("/api/admin/login", { headers: H, data: { login: MOBILE, password: "MyOwn#Pass2026" } })).status()).toBe(200);
  await ctx.close();
});
