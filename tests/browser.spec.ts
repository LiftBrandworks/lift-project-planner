import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { order, services } from "../config/client-config";
const next = (p: Page) => p.locator("footer button[type=submit]").click();
async function fill(p: Page, country = "United Kingdom") {
  if (await p.locator(".preview").count()) {
    await next(p);
    return "preview";
  }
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
  expect(steps).toContain("timing");
  expect(steps.at(-2)).toBe("preview");
  await p.locator(".summary summary").last().click();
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
  await frame.locator("#industry").fill("Health");
  await frame.locator("#country").fill("UK");
  await fit();
  await frame.locator("footer button[type=submit]").click();
  await fit();
  const frameButton = frame.locator("footer button[type=submit]");
  for (const y of [0, 150, 235, 300, 50, 0]) {
    await p.evaluate((y) => window.scrollTo(0, y), y);
    await expect
      .poll(async () => {
        const box = (await frameButton.boundingBox())!;
        return box.y + box.height;
      })
      .toBeLessThanOrEqual(740);
    await expect
      .poll(async () => {
        const box = (await frameButton.boundingBox())!;
        return box.y + box.height;
      })
      .toBeGreaterThan(655);
  }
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
  await p.screenshot({ path: "test-results/goals.png" });
  await p.setViewportSize({ width: 375, height: 740 });
  await p.setViewportSize({ width: 375, height: 1200 });
  await p.screenshot({ path: "test-results/mobile.png" });
});

test("monthly website build has two budgets and preview before contact", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 360, height: 650 });
  await p.goto("/?service=new-website,website-support");
  await p.locator(".fields.stage").waitFor();
  await fill(p);
  await fill(p);
  await fill(p);
  await expect(p.locator(".fields.branding")).toBeVisible();
  await next(p); // all detailed discovery may be skipped
  await p.getByText("Ongoing monthly support", { exact: true }).click();
  await next(p);
  await expect(p.locator("#initialGBP")).toBeVisible();
  await expect(p.locator("#monthlyGBP")).toBeVisible();
  await fill(p);
  await expect(p.locator(".preview")).toContainText("initial set-up");
  await expect(p.locator("#email")).toHaveCount(0);
  await next(p);
  await expect(p.locator("#email")).toBeVisible();
  await fill(p);
  await expect(p.getByRole("heading", { name: /review/i })).toHaveCount(1);
  const summary = p.locator(".summary summary").first();
  await summary.focus();
  await p.keyboard.press("Enter");
  await expect(p.locator(".summary").first().getByRole("button")).toBeVisible();
  await p.keyboard.press("Space");
  await expect(p.locator(".summary").first().getByRole("button")).toBeHidden();
  await next(p);
  await expect(p.locator(".result")).toContainText("Plan reference");
  await expect(p.locator(".result")).toContainText("Monthly support");
  await p.screenshot({ path: "test-results/plan-mobile.png" });
});
test("mobile navigation reachable and explicit objective persists through review", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 375, height: 660 });
  await p.goto("/?service=identity,seo");
  await p.locator(".fields.stage").waitFor();
  await fill(p);
  await p.getByText("Create or refresh my brand", { exact: true }).click();
  await p.getByText("Improve my online visibility", { exact: true }).click();
  const button = p.locator("footer [type=submit]");
  await expect(button).toBeInViewport({ ratio: 1 });
  await p.screenshot({ path: "test-results/nav.png" });
  await p.locator("#primary").selectOption("visibility");
  await next(p);
  for (let i = 0; i < 5; i++) await fill(p);
  await expect(p.locator(".preview")).toContainText(
    "Search engine optimisation",
  );
  await next(p);
  await fill(p);
  await next(p);
  await expect(p.locator(".result")).toContainText(
    "Improve my online visibility",
  );
});
test("switch a preferred package and keep ongoing support without stale prices", async ({
  page: p,
}) => {
  await p.goto("/?package=launch&support=care");
  await p.locator(".fields.stage").waitFor();
  for (let i = 0; i < 4; i++) await fill(p);
  await expect(p.locator(".choices.approach .on")).toContainText(
    "A package with ongoing support",
  );
  await p
    .locator(".choices.package .card")
    .filter({ hasText: "Growth" })
    .click();
  await next(p);
  await fill(p);
  await expect(p.locator(".preview")).toContainText("Growth is designed");
  await p.locator(".back").click();
  await p.locator(".back").click();
  await p
    .locator(".choices.package .card")
    .filter({ hasText: "Launch" })
    .click();
  await next(p);
  await fill(p);
  await expect(p.locator(".preview")).not.toContainText("Growth is designed");
  await p.screenshot({ path: "test-results/preview.png" });
  await next(p);
  await fill(p);
  await next(p);
  await expect(p.locator(".costs")).toContainText("£1,500");
  await expect(p.locator(".costs")).not.toContainText("£3,000");
  await expect(p.locator(".costs")).toContainText("Website Care");
  await p.screenshot({ path: "test-results/plan.png", fullPage: true });
});
test("admin acceptance converts once even when the customer delivery fails twice", async ({
  page: p,
}) => {
  await run(p, "service=identity");
  let calls = 0;
  await p.route("**/api/submit", async (r) => {
    const payload = r.request().postDataJSON();
    const body = await (await r.fetch()).json();
    calls++;
    if (calls > 1) expect(payload.proof).toBe("accepted");
    const result = {
      plan: body.plan,
      id: body.id,
      emailSent: true,
      visitorEmailSent: false,
      proof: "accepted",
    };
    await r.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify(result) +
        "\n" +
        JSON.stringify({ ...result, visitorEmailSent: calls >= 3 }) +
        "\n",
    });
  });
  await next(p);
  const retry = p.getByRole("button", { name: "Retry my email" });
  await expect(retry).toBeVisible();
  const events = () => p.evaluate(() => Reflect.get(window, "dataLayer"));
  expect(await events()).toHaveLength(1);
  await retry.click();
  await expect(retry).toBeVisible();
  await retry.click();
  await expect(p.locator(".result")).toContainText("Your plan has been sent");
  expect(await events()).toHaveLength(1);
  expect(calls).toEqual(3);
});
test("throttling retains answers, sandbox never converts", async ({
  page: p,
}) => {
  await run(p, "service=agents");
  await p.route(
    "**/api/submit",
    (r) =>
      r.fulfill({
        status: 429,
        headers: { "Retry-After": "42" },
        json: { emailSent: false },
      }),
    { times: 1 },
  );
  await next(p);
  await expect(p.locator(".error")).toContainText("42 seconds");
  await next(p);
  await expect(p.locator(".result")).toContainText("Mia");
  expect(
    await p.evaluate(() => Reflect.get(window, "dataLayer")),
  ).toBeUndefined();
});
