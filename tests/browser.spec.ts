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
  await p.locator("#name").fill("Discard this");
  await p.getByRole("button", { name: "Cancel" }).click();
  await expect(p.locator(".summary").last()).toContainText("Mia Test");
  await p.locator(".summary summary").last().click();
  await p.getByRole("button", { name: /Edit Where should/ }).click();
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
  await expect(frame.locator("body")).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  await expect(frame.locator("main")).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  expect(
    await frame
      .locator("main")
      .evaluate((el) => getComputedStyle(el, "::before").content),
  ).toBe("none");
  await frame.locator(".intro button").click();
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
  expect(await frameTop(".progress")).toBeGreaterThanOrEqual(24);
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
test("portrait tablet users can tap Next on a long embedded service screen", async ({
  browser,
  baseURL,
}) => {
  const p = await browser.newPage({
    viewport: { width: 768, height: 1024 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const html = readFileSync("squarespace.html", "utf8").replace(
      "https://lift-project-planner.vercel.app",
      baseURL!,
    );
    await p.route("**/tablet", (r) =>
      r.fulfill({
        contentType: "text/html",
        body:
          '<meta name="viewport" content="width=device-width"><header style="height:74px"></header>' +
          html,
      }),
    );
    await p.goto(baseURL + "/tablet");
    const f = p.frameLocator("#lift-project-planner");
    const next = f.locator("footer [type=submit]");
    await f.locator(".intro button").tap();
    await f.locator(".card").first().tap();
    await f.locator("#industry").fill("Retail");
    await f.locator("#country").fill("UK");
    await next.press("Enter");
    await f.getByText("Launch a new website", { exact: true }).tap();
    await next.press("Enter");
    await f.locator(".fields.categories").waitFor();
    await next.press("Enter");
    await f.getByText("New website", { exact: true }).tap();
    await f.locator("#website").waitFor();
    await expect
      .poll(async () => (await p.locator("iframe").boundingBox())!.height)
      .toBeGreaterThan(1100);
    for (const y of [0, 170]) {
      await p.evaluate((top) => window.scrollTo(0, top), y);
      await expect
        .poll(async () => {
          const box = (await next.boundingBox())!;
          return box.y + box.height > 910 && box.y + box.height <= 1024;
        })
        .toBe(true);
    }
    const box = (await next.boundingBox())!;
    await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(f.locator(".fields.approach")).toBeVisible();
  } finally {
    await p.close();
  }
});
test("the widget keeps space above the first and subsequent steps at every width", async ({
  page: p,
}) => {
  for (const width of [1366, 1024, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 760 });
    await p.goto("/embed");
    const startButton = p.getByRole("button", { name: /let.s get started/i });
    await expect(startButton).toBeInViewport({ ratio: 1 });
    await expect(p.locator(".areas h2")).toHaveCount(3);
    await p.evaluate(() => document.fonts.ready);
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
      width,
    );
    await p.screenshot({
      path: "test-results/cover-" + width + ".png",
      fullPage: true,
    });
    await startButton.click();
    await expect(p.locator("h1")).toBeFocused();
    await p.locator(".fields.stage").waitFor();
    const mobile = width <= 740;
    const top = async (locator: string) =>
      (await p.locator(locator).boundingBox())!.y;
    const gap = () => top(mobile ? ".progress" : ".consultation");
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
    await expect(p.locator(".brand, img[src='/balloon.png']")).toHaveCount(0);
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});
test("planner headings and balloon pattern adapt to screen size and reduced motion", async ({
  page: p,
}) => {
  for (const [width, cover, tile, question] of [
    [1366, 68, 409.8, 39.614],
    [390, 39, 264, 24],
  ]) {
    await p.setViewportSize({ width, height: 800 });
    await p.goto("/embed");
    const heading = p.locator("h1");
    const size = () =>
      heading.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect(await size()).toBeCloseTo(cover, 1);
    const pattern = () =>
      p.locator("main").evaluate((e) => {
        const s = getComputedStyle(e, "::before");
        return [s.backgroundImage, s.backgroundSize, s.pointerEvents];
      });
    const [art, scale, hit] = await pattern();
    expect(art).toContain("balloon-pattern.svg#still");
    expect(scale).toContain(tile + "px");
    expect(hit).toBe("none");
    await p.emulateMedia({ reducedMotion: "no-preference" });
    expect((await pattern())[0]).not.toContain("#still");
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.locator(".intro button").click();
    await expect(p.locator(".sheet")).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)",
    );
    expect(await size()).toBeCloseTo(question, 1);
    await p.screenshot({
      path: "test-results/step-" + width + ".png",
      fullPage: true,
    });
  }
});
test("the widget cover precedes step one and Back preserves the answers", async ({
  page: p,
}) => {
  await p.goto("/embed?utm_campaign=cover");
  const cover = p.locator(".intro");
  await expect(cover.locator("h1")).toHaveAccessibleName(
    /build your free growth plan/i,
  );
  await expect(p.locator("progress")).toHaveCount(0);
  await cover.locator("button").press("Enter");
  await expect(p.locator(".progress")).toContainText("Step 01 / 06");
  await p.locator("#industry").fill("Retail");
  await p.locator(".back").click();
  await expect(cover.locator("h1")).toBeFocused();
  await cover.locator("button").click();
  await expect(p.locator("#industry")).toHaveValue("Retail");
});
test("explicit start still opens the questionnaire directly", async ({
  page: p,
}) => {
  for (const route of ["/embed?start=1", "/?start=1"]) {
    await p.goto(route);
    await expect(p.locator(".fields.stage")).toBeVisible();
    await expect(p.locator(".intro")).toHaveCount(0);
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
async function editReview(p: Page, heading: RegExp) {
  const summary = p
    .locator(".summary")
    .filter({ has: p.locator("summary").filter({ hasText: heading }) });
  await summary.locator("summary").click();
  await summary.getByRole("button", { name: /Edit/ }).click();
}
test("edits skip completed pages, keep contact details and recalculate the recommendation", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 375, height: 720 });
  await run(p, "package=launch&support=marketing");
  const review = p.getByRole("heading", { name: "Review your answers" });
  const save = p.getByRole("button", { name: "Save changes" });
  await editReview(p, /Tell us about/);
  await p.locator("#industry").fill("Design");
  await save.click();
  await expect(review).toBeVisible();
  await expect(p.locator(".summary").first()).toContainText("Design");
  await editReview(p, /like to achieve/);
  await p.getByText("I'm not sure where to start", { exact: true }).click();
  await p.getByText("Launch a new website", { exact: true }).click();
  await save.click();
  await expect(review).toBeVisible();
  await editReview(p, /budget and timing/);
  await p.locator("#initialGBP").selectOption("1");
  await p.locator("#time").selectOption("six");
  await save.click();
  await expect(review).toBeVisible();
  await p.locator(".review-plan summary").first().click();
  await expect(p.locator(".preview h2")).toHaveText("Launch");
  await expect(p.locator(".sequence li").first()).toContainText("New website");
  await expect(p.locator(".sequence li").last()).toContainText(
    "Ongoing marketing management",
  );
  await expect(p.locator(".preview-finances")).toContainText(
    "£1,500 to under £3,000",
  );
  await expect(p.locator(".preview")).toContainText("Within six months");
  await expect(p.locator(".summary").last()).toContainText(
    "mia@example.invalid",
  );
  await editReview(p, /like to work/);
  await p
    .locator(".choices.package .card")
    .filter({ hasText: "Growth" })
    .click();
  await save.click();
  await expect(review).toBeVisible();
  await p.locator(".review-plan summary").first().click();
  await expect(p.locator(".preview")).toContainText("Growth is designed");
});
test("edits ask only for newly required services and budget, with cancel restoring the original answers", async ({
  page: p,
}) => {
  await run(p, "service=identity");
  const review = p.getByRole("heading", { name: "Review your answers" });
  const save = p.getByRole("button", { name: "Save changes" });
  await editReview(p, /Where can we help/);
  await p
    .locator(".choices.categories .card")
    .filter({ hasText: "Marketing" })
    .click();
  await save.click();
  await expect(p.locator(".fields.marketing")).toBeVisible();
  await p.getByRole("button", { name: "Cancel" }).click();
  await expect(review).toBeVisible();
  await expect(p.locator(".summary")).not.toContainText([
    "How would you like to reach customers?",
  ]);
  await editReview(p, /Where can we help/);
  await p
    .locator(".choices.categories .card")
    .filter({ hasText: "Marketing" })
    .click();
  await save.click();
  await p.getByText("Search engine optimisation", { exact: true }).click();
  await save.click();
  await expect(review).toBeVisible();
  await expect(
    p.locator(".summary").filter({ hasText: "Search engine optimisation" }),
  ).toHaveCount(1);
  await editReview(p, /like to work/);
  await p
    .getByText("A project followed by ongoing support", { exact: true })
    .click();
  await save.click();
  await expect(p.locator("#monthlyGBP")).toBeVisible();
  await p.locator("#monthlyGBP").selectOption("1");
  await save.click();
  await expect(review).toBeVisible();
});
test("narrow mobile preview distinguishes scope, budget, pricing and next steps before contact", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 320, height: 640 });
  await p.goto("/embed?package=launch&support=marketing");
  await p.locator(".intro button").click();
  await p.locator(".fields.stage").waitFor();
  await fill(p);
  await p.getByText("Launch a new website", { exact: true }).click();
  await next(p);
  for (let i = 0; i < 5; i++) await fill(p);
  await expect(p.locator(".preview-finances")).toContainText("Under £1,500");
  await expect(p.locator(".preview-finances")).toContainText("Under £500");
  await expect(p.locator(".sequence li").first()).toContainText(
    "homepage wireframe",
  );
  await expect(p.locator(".sequence li").last()).toContainText(
    "monthly review",
  );
  await expect(p.locator("#email")).toHaveCount(0);
  await p.locator(".preview-services summary").click();
  await expect(p.locator(".preview-services")).toContainText(
    "Ongoing marketing management",
  );
  await expect(p.locator(".preview")).toContainText("As soon as possible");
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await expect(p.locator("footer [type=submit]")).toBeInViewport({ ratio: 1 });
  await p.screenshot({
    path: "test-results/narrow-preview.png",
    fullPage: true,
  });
  await next(p);
  const policy = p.getByRole("link", { name: /Privacy policy/ });
  await expect(policy).toHaveAttribute(
    "href",
    "https://liftbrandworks.com/privacy",
  );
  await expect(policy).toHaveAttribute("target", "_blank");
  await expect(policy).toHaveAttribute("rel", /noopener/);
  await fill(p);
  await expect(policy).toBeVisible();
  await expect(p.locator("footer [type=submit]")).toBeInViewport({ ratio: 1 });
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
});
test("Squarespace code block on a simulated cross-origin host supports the full mobile journey", async ({
  page: p,
  baseURL,
}) => {
  // Serve both origins entirely from local fixtures. No production requests.
  const html = readFileSync("squarespace.html", "utf8").replace(
    "https://lift-project-planner.vercel.app",
    "https://widget.example.invalid",
  );
  await p.route("https://demo.squarespace.com/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body:
        '<meta name="viewport" content="width=device-width"><div style="height:80px"></div>' +
        html +
        '<div style="height:400px"></div>',
    }),
  );
  await p.route("https://widget.example.invalid/**", async (r) => {
    const url = new URL(r.request().url());
    const response = await r.fetch({
      url: baseURL + url.pathname + url.search,
    });
    return r.fulfill({ response });
  });
  await p.setViewportSize({ width: 390, height: 740 });
  await p.goto(
    "https://demo.squarespace.com/contact?package=launch&support=marketing&utm_campaign=local-frame",
  );
  const f = p.frameLocator("#lift-project-planner"),
    submit = f.locator("footer [type=submit]");
  const fits = async () =>
    expect
      .poll(async () =>
        Math.abs(
          (await p.locator("iframe").boundingBox())!.height -
            (await f.locator("main").boundingBox())!.height,
        ),
      )
      .toBeLessThan(2);
  // The sticky footer follows the parent viewport after each iframe resize.
  // Check its final position before clicking so a layout change can't move it
  // between pointer down and pointer up.
  const advanceFrame = async () => {
    await fits();
    await expect
      .poll(async () => {
        const box = (await submit.boundingBox())!;
        return box.y >= 0 && box.y + box.height <= 741;
      })
      .toBe(true);
    await submit.click();
  };
  await expect(f.locator(".intro")).toBeVisible();
  await fits();
  await f.locator(".intro button").click();
  await expect(f.locator(".fields.stage")).toBeVisible();
  await fits();
  await f.locator(".card").first().click();
  await f.locator("#country").fill("UK");
  await f.locator("#industry").fill("Retail");
  await advanceFrame();
  await f.getByText("Launch a new website", { exact: true }).click();
  await advanceFrame();
  for (const id of ["categories", "branding", "marketing", "approach"]) {
    await expect(f.locator(".fields." + id)).toBeVisible();
    await advanceFrame();
  }
  await f.locator("#initialGBP").selectOption("0");
  await f.locator("#monthlyGBP").selectOption("0");
  await f.locator("#time").selectOption("three");
  await advanceFrame();
  await expect(f.locator(".sequence")).toContainText("homepage wireframe");
  await fits();
  await f.locator(".preview-services summary").click();
  await fits();
  for (const y of [0, 195, 400]) {
    await p.evaluate((v) => window.scrollTo(0, v), y);
    await expect
      .poll(async () => {
        const box = (await submit.boundingBox())!;
        return box.y >= 0 && box.y + box.height <= 740;
      })
      .toBe(true);
  }
  await advanceFrame();
  await f.locator("#name").fill("Test Example");
  await f.locator("#businessName").fill("Retail Demo");
  await f.locator("#email").fill("example@example.invalid");
  await advanceFrame();
  await f
    .locator(".summary summary")
    .filter({ hasText: /budget and timing/ })
    .click();
  await f.getByRole("button", { name: /Edit What budget/ }).click();
  await f.locator("#initialGBP").selectOption("1");
  await advanceFrame();
  await expect(
    f.getByRole("heading", { name: "Review your answers" }),
  ).toBeVisible();
  await f.locator(".review-plan summary").first().click();
  await expect(f.locator(".preview h2")).toHaveText("Launch");
  await expect(f.locator(".preview-finances")).toContainText(
    "£1,500 to under £3,000",
  );
  await fits();
  await f.locator(".review-plan summary").first().click();
  await fits();
  await advanceFrame();
  await expect(f.locator(".result")).toContainText("Preview only");
  await f.getByText("Preview Rob’s enquiry", { exact: true }).click();
  await expect(f.locator("pre")).toContainText("local-frame");
  await expect(f.locator("pre")).toContainText("Squarespace /contact");
  await fits();
  expect(
    await p.evaluate(() => Reflect.get(window, "dataLayer")),
  ).toBeUndefined();
});

test("the brand gold, honeycomb, card lift and motion preference work together", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1366, height: 850 });
  await p.goto("/embed");
  const start = p.locator(".intro button");
  await expect(start).toHaveCSS("background-color", "rgb(223, 185, 92)");
  await expect(start).toHaveCSS("background-image", /honeycomb-button/);
  await expect(p.locator(".areas section").first()).toHaveCSS(
    "background-image",
    /honeycomb/,
  );
  await start.click();
  const card = p.locator(".card").first();
  await expect(card).toHaveCSS("background-image", /honeycomb/);
  await card.hover();
  await expect(card).toHaveCSS("translate", "none");
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await expect(card).toHaveCSS("translate", "0px -3px");
  await card.click();
  await expect(card.locator("input")).toBeChecked();
});

test("mobile visitors can select LIFT Host and submit venue details to the sandbox", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 820 });
  await p.goto("/embed");
  await p.getByRole("button", { name: /let.s get started/i }).click();
  await p.locator(".fields.stage .card").first().click();
  await p.locator("#industry").fill("Pub");
  await p.locator("#country").fill("United Kingdom");
  await next(p);
  await p.getByText("Introduce AI into my business").click();
  await next(p);
  await expect(p.locator(".choices.categories .on")).toContainText("LIFT Host");
  await next(p);
  const host = p.locator(".choices.ai .card").filter({ hasText: "LIFT Host" });
  await expect(host.locator("input")).not.toBeChecked();
  await host.click();
  await p.locator("#hostVenue").fill("Village pub");
  await p.locator("#hostBookings").fill("Phone");
  await next(p);
  await fill(p);
  await fill(p);
  await expect(p.locator(".preview")).toContainText(
    "LIFT Host is in development",
  );
  await expect(p.locator(".preview")).toContainText("Phone");
  await next(p);
  await fill(p);
  await expect(
    p.locator(".summary").filter({ hasText: "Village pub" }),
  ).toContainText("LIFT Host");
  const req = p.waitForRequest((r) => r.url().endsWith("/api/submit"));
  await next(p);
  const body = (await req).postDataJSON();
  expect(body.answers.ai).toEqual(["lift-host"]);
  expect(body.answers.hostVenue).toBe("Village pub");
  await expect(p.locator(".result")).toContainText("Preview only");
  await expect(p.locator(".result")).toContainText("LIFT Host");
  await expect(p.locator(".result")).toContainText("monthly report");
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
});
