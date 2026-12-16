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
  await p.route("**/api/submit/conversion", (r) =>
    r.fulfill({ json: { report: true } }),
  );
  const ids: string[] = [];
  await p.route("**/api/submit", async (route) => {
    ids.push(route.request().postDataJSON().id);
    if (ids.length === 1)
      return route.fulfill({ status: 503, json: { emailSent: false } });
    const body = await (await route.fetch()).json();
    return route.fulfill({
      json: {
        emailSent: true,
        visitorEmailSent: true,
        plan: body.plan,
        id: body.id,
        ticket: "test",
      },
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
  await expect
    .poll(() => p.evaluate(() => Reflect.get(window, "dataLayer")))
    .toHaveLength(1);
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
  const frameTop = async (selector: string) =>
    (await frame.locator(selector).boundingBox())!.y -
    (await p.locator("iframe").boundingBox())!.y;
  expect(await frameTop(".brand")).toBeGreaterThanOrEqual(24);
  await p.setViewportSize({ width: 1280, height: 800 });
  await fit();
  expect(await frameTop(".consultation")).toBeGreaterThanOrEqual(32);
  await p.setViewportSize({ width: 390, height: 740 });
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
test("the widget keeps space above the first and subsequent steps at every width", async ({
  page: p,
}) => {
  for (const width of [1366, 1024, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 760 });
    await p.goto("/embed");
    await p.locator(".fields.stage").waitFor();
    const mobile = width <= 740;
    const top = async (locator: string) =>
      (await p.locator(locator).boundingBox())!.y;
    const gap = () => top(mobile ? ".brand" : ".consultation");
    const start = await gap();
    expect(start).toBeGreaterThanOrEqual(mobile ? 24 : 32);
    expect(start).toBeLessThanOrEqual(64);
    if (mobile) {
      expect(await top("#country")).toBeGreaterThan(await top("#industry"));
      expect((await top("h1")) - (await top(".sheet"))).toBeGreaterThanOrEqual(
        24,
      );
    } else {
      expect(await top("#industry")).toBe(await top("#country"));
    }
    await expect(p.locator("footer [type=submit]")).toBeInViewport({
      ratio: 1,
    });
    await fill(p);
    await p.locator(".fields.goals").waitFor();
    await expect.poll(gap).toBe(start);
  }
});
test("the widget uses the site’s Lato 700 headings at desktop and mobile widths", async ({
  page: p,
}) => {
  for (const [width, route] of [
    [1366, "/"],
    [375, "/embed"],
  ] as const) {
    await p.setViewportSize({ width, height: 800 });
    await p.goto(route);
    await expect(p.locator(".planner-shell h1")).toBeVisible();
    const faces = await p.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].some(
        (font) =>
          font.family.replace(/["']/g, "") === "Lato" &&
          font.weight === "700" &&
          font.status === "loaded",
      );
    });
    expect(faces).toBe(true);
    for (const h of await p.locator(".planner-shell :is(h1,h2)").all()) {
      await expect(h).toHaveCSS("font-family", /^Lato,/);
      await expect(h).toHaveCSS("font-weight", "700");
    }
    await expect(p.locator(".brand")).toHaveCSS("font-weight", "800");
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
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
    "A revised search title and description for one priority page",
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
  let grants = 0;
  await p.route("**/api/submit/conversion", (r) => {
    grants++;
    return r.fulfill({ json: { report: true } });
  });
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
      ticket: "test",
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
  await expect.poll(events).toHaveLength(1);
  await retry.click();
  await expect(retry).toBeVisible();
  await retry.click();
  await expect(p.locator(".result")).toContainText("Your plan has been sent");
  await expect.poll(events).toHaveLength(1);
  expect(calls).toEqual(3);
  expect(grants).toBe(1);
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
test("Launch and monthly marketing stay separate through preview, results and both emails", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 375, height: 760 });
  await p.goto("/?package=launch&support=marketing");
  await p.locator(".fields.stage").waitFor();
  await fill(p);
  await p.getByText("Launch a new website", { exact: true }).click();
  await next(p);
  for (let i = 0; i < 4; i++) await fill(p);
  await p
    .locator("#initialGBP")
    .selectOption({ label: "£1,500 to under £3,000" });
  await p
    .locator("#monthlyGBP")
    .selectOption({ label: "£500 to under £1,000" });
  await p.locator("#time").selectOption("month");
  await next(p);
  await expect(p.locator(".preview h2")).toHaveText("Launch");
  await expect(p.locator(".preview")).not.toContainText("Growth");
  await next(p);
  await fill(p);
  await next(p);
  await expect(p.locator(".result")).toContainText(
    "For Little Studio, the new website should",
  );
  await p.getByText("Preview customer email", { exact: true }).click();
  await p.getByText("Preview Rob’s enquiry", { exact: true }).click();
  for (const view of [
    p.locator(".costs"),
    p.frameLocator('iframe[title="Customer email"]').locator("body"),
    p.locator("pre"),
  ]) {
    await expect(view).toContainText("From £1,500");
    await expect(view).toContainText("Marketing & Growth");
    await expect(view).not.toContainText("£3,000 package");
    await expect(view).not.toContainText("included month");
  }
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
});
test("the results and customer email open the same addressed draft", async ({
  page: p,
}) => {
  await run(p, "package=launch");
  await next(p);
  await p.getByText("Preview customer email", { exact: true }).click();
  const name = /Arrange a conversation with Rob/;
  const href = await p.getByRole("link", { name }).getAttribute("href");
  expect(href).toBeTruthy();
  const url = new URL(href!);
  expect(url.protocol).toBe("mailto:");
  expect(url.pathname).toBe("rob@robertallenfocus.com");
  const reference = await p.locator(".reference").innerText();
  expect(url.searchParams.get("body")).toContain(
    reference.split("·")[1].trim(),
  );
  await expect(
    p
      .frameLocator('iframe[title="Customer email"]')
      .getByRole("link", { name }),
  ).toHaveAttribute("href", href!);
});
test("two isolated sessions acknowledge the same lead, recover a failed claim and report only once", async ({
  browser,
  baseURL,
}) => {
  let claims = 0,
    sends = 0;
  const id = "3b4a208b-7f83-4e0c-b898-e256e04eafcd";
  for (let i = 0; i < 2; i++) {
    const p = await browser.newPage({ baseURL });
    await run(p, "service=identity");
    await p.route("**/api/submit", async (r) => {
      sends++;
      const { plan } = await (await r.fetch()).json();
      await r.fulfill({
        json: {
          id,
          plan,
          emailSent: true,
          visitorEmailSent: true,
          ticket: "signed",
        },
      });
    });
    await p.route("**/api/submit/conversion", async (r) => {
      expect(r.request().postDataJSON()).toEqual({ id, ticket: "signed" });
      claims++;
      if (claims === 1) return r.fulfill({ status: 503 });
      await r.fulfill({ json: { report: claims === 2 } });
    });
    await next(p);
    await expect(p.locator(".result")).toBeVisible();
    await expect.poll(() => claims).toBe(i + 2);
    const events = () => p.evaluate(() => Reflect.get(window, "dataLayer"));
    if (i === 0)
      await expect.poll(events).toEqual([
        {
          event: "generate_lead",
          event_id: id,
          lead_source: "growth_planner",
        },
      ]);
    else {
      await p.waitForLoadState("networkidle");
      expect(await events()).toBeUndefined();
    }
    await p.close();
  }
  expect(sends).toBe(2);
});
