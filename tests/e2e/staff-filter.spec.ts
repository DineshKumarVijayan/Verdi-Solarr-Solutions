import { expect, test } from "@playwright/test";

// Owner / admin: the staff dropdown on Enquiries and Quotations shows one person's records.

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const H = { Origin: BASE, "Content-Type": "application/json" };
const RUN = Date.now().toString().slice(-7);
const STAFF = { mobile: `81${RUN}1`, temp: "Temp@12345", password: "Filter@Staff1", name: `Filter Staff ${RUN}` };
const ADMIN = { mobile: `81${RUN}2`, temp: "Temp@12345", password: "Filter@Admin1", name: `Filter Admin ${RUN}` };

test("the staff dropdown filters enquiries and quotations by person, and only owner/admin get it", async ({ page, request, playwright, browser }) => {
  type User = { id: number; mobile: string; displayName: string };
  const signIn = async (who: typeof STAFF, role: string) => {
    const made = await request.post("/api/admin/users", { headers: H, data: { email: "", mobile: who.mobile, password: who.temp, displayName: who.name, role, isActive: true } });
    expect(made.status()).toBe(201);
    const id = ((await made.json()).users as User[]).find((u) => u.displayName === who.name)!.id;
    const anon = await playwright.request.newContext({ baseURL: BASE, storageState: { cookies: [], origins: [] } });
    expect((await anon.post("/api/admin/password", { headers: H, data: { login: who.mobile, currentPassword: who.temp, newPassword: who.password } })).ok()).toBe(true);
    const login = await anon.post("/api/admin/login", { headers: H, data: { login: who.mobile, password: who.password } });
    expect(login.ok()).toBe(true);
    // the request context does not keep the session cookie over plain http: send it explicitly
    const cookies = login.headersArray().filter((h) => h.name.toLowerCase() === "set-cookie").map((h) => h.value.split(";")[0]);
    await anon.dispose();
    const ctx = await playwright.request.newContext({ baseURL: BASE, extraHTTPHeaders: { Cookie: cookies.join("; ") }, storageState: { cookies: [], origins: [] } });
    return { id, ctx, cookies };
  };
  const staff = await signIn(STAFF, "viewer");
  const admin = await signIn(ADMIN, "admin");

  const mineName = `Owner Lead ${RUN}`;
  const staffName = `Staff Lead ${RUN}`;
  for (const [ctx, name] of [[request, mineName], [staff.ctx, staffName]] as const) {
    expect((await ctx.post("/api/admin/enquiries", { headers: H, data: { source: "phone", name, mobile: "9876501234", location: "Chennai" } })).status()).toBe(201);
    const q = await ctx.post("/api/admin/quotations", { headers: H, data: { customerName: `${name} Q`, customerMobile: "9000000003", validDays: 15, items: [{ productId: null, name: "Transport", unit: "per trip", qty: 1, unitPaise: 100000, discountType: "none", discountValue: 0 }] } });
    expect(q.status()).toBe(201);
  }

  // every name is offered, owners and admins included, without contact details
  const list = (await (await request.get("/api/admin/staff")).json()).staff as Record<string, unknown>[];
  expect(list.map((x) => x.name)).toEqual(expect.arrayContaining(["Test Owner", STAFF.name, ADMIN.name]));
  expect(Object.keys(list[0]).sort()).toEqual(["id", "isActive", "name", "role"]);

  // Enquiries
  await page.goto("/admin/enquiries");
  const drop = page.getByTestId("staff-filter");
  await expect(drop.locator("option", { hasText: ADMIN.name })).toHaveCount(1);
  await drop.selectOption(String(staff.id));
  await expect(page).toHaveURL(new RegExp(`owner=${staff.id}`));
  const enquiries = page.getByTestId("admin-enquiry");
  await expect(enquiries.filter({ hasText: staffName }).first()).toBeVisible();
  await expect(enquiries.filter({ hasText: mineName })).toHaveCount(0);
  for (const o of await page.getByTestId("enquiry-owner").allTextContents()) expect(o).toContain(STAFF.name);
  // the stage counts are that person's too: the logged enquiry and the one made by the quotation
  await expect(page.getByRole("button", { name: "All (2)", exact: true })).toBeVisible();
  // someone with no records
  await drop.selectOption(String(admin.id));
  await expect(page.getByText("No enquiries match.")).toBeVisible();
  // choosing yourself is the same as Mine
  await page.getByTestId("owner-filter-me").click();
  await expect(drop.locator("option:checked")).toContainText("Test Owner");
  await page.getByTestId("owner-filter-all").click();
  await expect(drop).toHaveValue("");

  // Quotations
  await page.goto("/admin/quotations");
  await drop.selectOption(String(staff.id));
  const quotes = page.getByTestId("quotation-list").getByRole("listitem");
  await expect(quotes).toHaveCount(1);
  await expect(quotes).toContainText(`${staffName} Q`);
  await drop.selectOption(String(admin.id));
  await expect(page.getByText("No quotations match.")).toBeVisible();

  // an admin gets the dropdown too; sales staff do not, and cannot widen their own list
  const open = async (cookies: string[]) => {
    const c = await browser.newContext({ baseURL: BASE, storageState: { cookies: [], origins: [] } });
    await c.addCookies(cookies.map((x) => ({ name: x.slice(0, x.indexOf("=")), value: x.slice(x.indexOf("=") + 1), url: BASE })));
    return c.newPage();
  };
  const adminPage = await open(admin.cookies);
  await adminPage.goto("/admin/quotations");
  await adminPage.getByTestId("staff-filter").selectOption(String(staff.id));
  await expect(adminPage.getByTestId("quotation-list").getByRole("listitem")).toHaveCount(1);
  const staffPage = await open(staff.cookies);
  for (const path of ["/admin/enquiries", "/admin/quotations"]) {
    await staffPage.goto(path);
    await expect(staffPage.getByText(staffName).first()).toBeVisible();
    await expect(staffPage.getByTestId("staff-filter")).toHaveCount(0);
  }
  expect((await staff.ctx.get("/api/admin/staff")).status()).toBe(403);
  const ownerId = list.find((x) => x.name === "Test Owner")!.id;
  expect((await (await staff.ctx.get(`/api/admin/enquiries?owner=${ownerId}`)).json()).rows).toEqual([]);
  const own = (await (await staff.ctx.get(`/api/admin/quotations?owner=${ownerId}`)).json()).rows as { customerName: string }[];
  expect(own.map((x) => x.customerName)).toEqual([`${staffName} Q`]);
});
