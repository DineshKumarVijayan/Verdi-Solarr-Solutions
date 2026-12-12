import { describe, expect, it } from "vitest";
import { canonicalRedirect, robots, siteOrigin } from "../../worker/seo";

const PROD = { ENVIRONMENT: "production", SITE_ORIGIN: "https://www.verdisolarrsolution.com" };

describe("one canonical address for search engines", () => {
  it("sends the root domain and workers.dev to www with a 301, keeping path and query", () => {
    for (const host of ["verdisolarrsolution.com", "verdi-solarr.verdi-solarr.workers.dev"]) {
      const r = canonicalRedirect(new Request(`https://${host}/products/x?ref=1`), PROD);
      expect(r?.status).toBe(301);
      expect(r?.headers.get("Location")).toBe("https://www.verdisolarrsolution.com/products/x?ref=1");
    }
  });
  it("leaves www, non-GET requests, the test site and local dev alone", () => {
    expect(canonicalRedirect(new Request("https://www.verdisolarrsolution.com/"), PROD)).toBeNull();
    expect(canonicalRedirect(new Request("https://verdisolarrsolution.com/", { method: "POST" }), PROD)).toBeNull();
    expect(canonicalRedirect(new Request("https://verdi-solarr-test.verdi-solarr.workers.dev/"), { ENVIRONMENT: "test" })).toBeNull();
    expect(canonicalRedirect(new Request("http://localhost:5173/"), { ENVIRONMENT: "development", SITE_ORIGIN: PROD.SITE_ORIGIN })).toBeNull();
  });
  it("robots.txt and the canonical origin use SITE_ORIGIN, or the request host without it", async () => {
    expect(siteOrigin(new Request("https://verdi-solarr.verdi-solarr.workers.dev/"), PROD)).toBe(PROD.SITE_ORIGIN);
    expect(siteOrigin(new Request("http://localhost:5173/x"), {})).toBe("http://localhost:5173");
    const txt = await robots(new Request("https://verdi-solarr.verdi-solarr.workers.dev/robots.txt"), PROD).text();
    expect(txt).toContain("Sitemap: https://www.verdisolarrsolution.com/sitemap.xml");
    // Google must be able to load the catalogue data and photos the pages need, or it sees an error page (Soft 404)
    expect(txt).toContain("Allow: /api/catalogue");
    expect(txt).toContain("Allow: /api/media/");
    expect(txt).toContain("Disallow: /api/");
    expect(await robots(new Request("https://t.workers.dev/robots.txt"), { ENVIRONMENT: "test" }).text()).toContain("Disallow: /");
  });
});
