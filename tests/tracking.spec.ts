import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

// Offline origins let Chromium create real cross-origin WindowProxy objects and
// trusted messages. Only fixture markup, our embed and a recording stub run.
const script = readFileSync("public/planner-tracking.js", "utf8");
const embed = readFileSync("squarespace.html", "utf8");
const origin = "https://lift-project-planner.vercel.app";
const site = "https://liftbrandworks.com";
const id = "3925b158-05bd-4b72-9261-964c83c5effd";
const other = "9925b158-05bd-4b72-9261-964c83c5effd";
const accepted = { type: "project-planner:submitted", id };
const action = (ref: string) => [
  "event",
  "conversion",
  { send_to: "AW-17765606250/GJQ8CL3Tqb8dEOrGppdC", transaction_id: ref },
];
const config = [
  "config",
  "AW-17765606250",
  { send_page_view: false, allow_enhanced_conversions: false },
];

async function fixture(
  p: Page,
  url = site + "/contact",
  top = "",
  child = origin,
) {
  await p.context().setOffline(true);
  await p.clock.install();
  await p.route("**/*", (route) => {
    const request = route.request();
    if (request.method() !== "GET" || request.resourceType() !== "document")
      return route.abort();
    if (!request.isNavigationRequest()) return route.abort();
    if (request.frame() !== p.mainFrame())
      return route.fulfill({
        contentType: "text/html",
        body: "<p>Fixture</p>",
      });
    const body = `<!doctype html><script>
      window.calls=[]; window.dataLayer=[];
      window.gtag=(...args)=>window.calls.push(args);
      window.choice={performance:"accepted",marketing:"accepted"};
      window.getSquarespaceCookies=()=>window.choice;
      ${top}
    </script><script>${script}</script><script>${script}</script>
    ${embed.replace(origin, child)}<iframe id="other" src="${origin}/other"></iframe>`;
    return route.fulfill({ contentType: "text/html", body });
  });
  await p.goto(url);
}
async function send(
  p: Page,
  data: object = accepted,
  frame = "lift-project-planner",
) {
  await p
    .frameLocator("#" + frame)
    .locator("body")
    .evaluate((_, message) => window.parent.postMessage(message, "*"), data);
  // A second message from the same frame marks the end of this delivery.
  await p.evaluate(() => {
    Reflect.set(window, "ack", false);
    window.addEventListener("message", function done(e) {
      if (e.data === "done") {
        Reflect.set(window, "ack", true);
        window.removeEventListener("message", done);
      }
    });
  });
  await p
    .frameLocator("#" + frame)
    .locator("body")
    .evaluate(() => window.parent.postMessage("done", "*"));
  await p.waitForFunction(() => Reflect.get(window, "ack"));
}
const calls = (p: Page) => p.evaluate(() => Reflect.get(window, "calls"));
const consent = async (p: Page, marketing: boolean, performance: boolean) => {
  await p.evaluate(
    ([m, a]) => {
      Reflect.set(window, "choice", {
        marketing: m ? "accepted" : "declined",
        performance: a ? "accepted" : "declined",
      });
    },
    [marketing, performance],
  );
  await p.clock.fastForward(1100);
};

test("the public script is served as JavaScript in the planner build", async ({
  request,
}) => {
  const response = await request.get("/planner-tracking.js");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(/javascript/);
  expect(await response.text()).toBe(script);
});

test("one Ads action and one existing generate_lead per receipt, including reloads", async ({
  page: p,
}) => {
  await fixture(p);
  expect(await calls(p)).toEqual([config]);
  await send(p, {
    ...accepted,
    email: "never-forward@example.invalid",
    name: "Test",
  });
  await send(p);
  expect(await calls(p)).toEqual([config, action(id)]);
  expect(await p.evaluate(() => Reflect.get(window, "dataLayer"))).toEqual([
    { event: "generate_lead", event_id: id, lead_source: "growth_planner" },
  ]);
  await p.reload();
  await send(p);
  await send(p, { ...accepted, id: other });
  expect(await calls(p)).toEqual([config, action(other)]);
});

test("wrong frames, malformed and obsolete messages, visits and navigation do not convert", async ({
  page: p,
}) => {
  await fixture(p);
  await send(p, accepted, "other");
  for (const msg of [
    { type: "project-planner:resize", height: 480 },
    { type: "project-planner:step" },
    { type: "submit", id },
    { type: accepted.type, submissionId: id },
    { type: accepted.type, id: "invalid" },
    null,
  ]) {
    await send(p, msg as object);
  }
  expect(await calls(p)).toEqual([config]);
});

test("a different origin in the expected iframe is ignored", async ({
  page: p,
}) => {
  await fixture(p, site + "/contact", "", "https://preview.invalid");
  await send(p);
  expect(await calls(p)).toEqual([config]);
});

test("both permissions are needed, including after revocation and re-consent", async ({
  page: p,
}) => {
  await fixture(p, site + "/contact/", "window.choice={}");
  await send(p);
  await consent(p, true, false);
  await consent(p, false, true);
  expect(await calls(p)).toEqual([]);
  await consent(p, true, true);
  expect(await calls(p)).toEqual([config, action(id)]);
  await consent(p, false, false);
  await send(p, { ...accepted, id: other });
  expect(await calls(p)).toEqual([config, action(id)]);
  await consent(p, true, true);
  await consent(p, true, true);
  expect(await calls(p)).toEqual([config, action(id), action(other)]);
});

test("unknown consent fails closed and expired pending receipts are dropped", async ({
  page: p,
}) => {
  await fixture(
    p,
    site + "/contact",
    "window.getSquarespaceCookies=()=>{throw Error()}",
  );
  await send(p);
  await p.clock.fastForward(30 * 60 * 1000 + 100);
  await p.evaluate(() =>
    Reflect.set(window, "getSquarespaceCookies", () =>
      Reflect.get(window, "choice"),
    ),
  );
  await consent(p, true, true);
  expect(await calls(p)).toEqual([]);
});

test("blocked storage still deduplicates, and a delayed tag can initialise", async ({
  page: p,
}) => {
  await fixture(
    p,
    site + "/contact",
    "Object.defineProperty(window,'sessionStorage',{get(){throw Error()}}); window.gtag=undefined",
  );
  await send(p);
  expect(await calls(p)).toEqual([]);
  await p.evaluate(() =>
    Reflect.set(window, "gtag", (...args: unknown[]) =>
      Reflect.get(window, "calls").push(args),
    ),
  );
  await p.clock.fastForward(1100);
  await send(p);
  expect(await calls(p)).toEqual([config, action(id)]);
});

test("site-wide inclusion is inert off planner routes and on other hosts", async ({
  page: p,
}) => {
  await fixture(p, site + "/lift-host");
  await send(p);
  expect(await calls(p)).toEqual([]);
  await p.goto("https://example.invalid/contact");
  await send(p);
  expect(await calls(p)).toEqual([]);
  await p.goto(site + "/");
  expect(await calls(p)).toEqual([config]);
});
