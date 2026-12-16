import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { order, services } from "../config/client-config";
const next = (p: Page) => p.locator("footer button[type=submit]").click();
async function fill(p: Page, country = "United Kingdom") {
  const h = p.locator(".fields");
  const key = (await h.getAttribute("class"))!.split(" ")[1];
  if (
    (await h.locator("input[type=radio]").count()) &&
    !(await h.locator(":checked").count())
  )
    await h.locator(".card").first().click();
  if (key === "goals") await h.locator(".card").last().click();
  for (const select of await h.locator("select").all())
    await select.selectOption({ index: 1 });
  const answers: Record<string, string> = {
    industry: "Retail",
    country,
    name: "Mia Test",
    email: "mia@example.invalid",
    businessName: "Little Studio",
  };
  for (const input of await h.locator("input[required]").all())
    await input.fill(answers[(await input.getAttribute("name"))!] || "Test");
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await next(p);
  return key;
}
async function run(p: Page, query: string, country?: string) {
  await p.goto("/?" + query);
  await p.locator(".fields.stage").waitFor();
  const steps = [];
  for (
    let count = 0;
    count < 22 && !(await p.locator(".summary").count());
    count++
  )
    steps.push(await fill(p, country));
  await expect(p.locator(".summary").first()).toBeVisible();
  return steps;
}
for (let mask = 1; mask <= 7; mask++)
  test("categories " + mask, async ({ page: p }) => {
    const cats = order.filter((_, i) => (1 << i) & mask);
    await p.setViewportSize(
      mask % 2 ? { width: 375, height: 770 } : { width: 1280, height: 850 },
    );
    const steps = await run(
      p,
      "service=" +
        cats
          .map((k) => Object.keys(services[k])[0])
          .reverse()
          .join(",") +
        "&utm_campaign=journey",
      mask === 2 ? "United States" : "UK",
    );
    expect(steps.filter((id) => (order as string[]).includes(id))).toEqual(
      cats,
    );
    await next(p);
    await expect(p.locator(".result")).toContainText("Mia");
    await expect(p.locator("pre")).toContainText("journey");
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
for (const pkg of ["launch", "growth", "stratospheric"])
  test(pkg, async ({ page: p }) => {
    await run(p, "package=" + pkg);
    await next(p);
    await expect(p.locator(".result header>img")).toHaveAttribute(
      "src",
      "/" + pkg + ".png",
    );
  });
test("back, edit, failed delivery, stable retry and only one conversion", async ({
  page: p,
}) => {
  const steps = await run(p, "support=care");
  expect(steps).toContain("monthly");
  expect(steps).not.toContain("initial");
  await p.getByRole("button", { name: /Edit Where should/ }).click();
  await p.locator(".back").click();
  await next(p);
  await p.locator("#name").fill("Jo Example");
  await next(p);
  const ids: string[] = [];
  await p.route("**/api/submit", async (route) => {
    ids.push(route.request().postDataJSON().id);
    if (ids.length === 1)
      return route.fulfill({ status: 503, json: { emailSent: false } });
    const body = await (await route.fetch()).json();
    return route.fulfill({
      json: { emailSent: true, visitorEmailSent: true, plan: body.plan },
    });
  });
  await next(p);
  await expect(p.locator(".error")).toBeVisible();
  await expect(p.locator(".summary").last()).toContainText("Jo Example");
  expect(
    await p.evaluate(() => Reflect.get(window, "dataLayer")),
  ).toBeUndefined();
  await p.locator("footer button[type=submit]").dblclick();
  await expect(p.locator(".result")).toBeVisible();
  expect(ids).toEqual([ids[0], ids[0]]);
  expect(await p.evaluate(() => Reflect.get(window, "dataLayer"))).toHaveLength(
    1,
  );
});
test("Squarespace code block grows and shrinks", async ({
  page: p,
  baseURL,
}) => {
  const html = readFileSync("squarespace.html", "utf8").replace(
    "https://lift-project-planner.vercel.app",
    baseURL!,
  );
  await p.route("**/host?*", (r) =>
    r.fulfill({ contentType: "text/html", body: html }),
  );
  await p.setViewportSize({ width: 390, height: 740 });
  await p.goto("/host?service=seo");
  const frame = p.frameLocator("#lift-project-planner");
  await frame.locator(".card").first().click();
  const fit = async () =>
    expect
      .poll(async () =>
        Math.abs(
          (await p.locator("iframe").boundingBox())!.height -
            (await frame.locator("main").boundingBox())!.height,
        ),
      )
      .toBeLessThan(2);
  await fit();
  await frame.locator("footer button[type=submit]").click();
  await frame.locator("#industry").fill("Health");
  await frame.locator("#country").fill("UK");
  await fit();
  await frame.locator("footer button[type=submit]").click();
  await frame.locator(".card").last().click();
  await fit();
  await frame.locator("footer button[type=submit]").click();
  await expect(frame.locator(".on")).toContainText("Marketing");
  await fit();
});
test("intro and goals", async ({ page: p }) => {
  await p.setViewportSize({ width: 1366, height: 850 });
  await p.goto("/");
  await p.screenshot({ path: "test-results/intro.png" });
  await p.locator(".primary-button").click();
  await fill(p);
  await fill(p);
  await p.screenshot({ path: "test-results/goals.png" });
  await p.setViewportSize({ width: 375, height: 740 });
  await p.setViewportSize({ width: 375, height: 1200 });
  await p.screenshot({ path: "test-results/mobile.png" });
});
