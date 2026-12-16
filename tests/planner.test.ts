import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import { order, packages, services } from "../config/client-config";
import { clean, flow, preset, selected, suggest, valid } from "../lib/flow";
import { getRecommendation } from "../lib/recommendation";
import { messages, sendPlan as transport } from "../lib/mail";
import { POST } from "../app/api/submit/route";
import type { Answers, Submission } from "../types/planner";
// In-process substitute for transport unit tests. The Redis suite tests independent workers.
const receipts = new Map<string, Promise<boolean>>();
async function sendPlan(
  data: Submission,
  p: ReturnType<typeof getRecommendation>,
  inbox: string,
  send?: Parameters<typeof transport>[3],
) {
  return transport(data, p, inbox, send, undefined, {
    once: async (k, run) => {
      if (!receipts.has(k)) receipts.set(k, run());
      const ok = await receipts.get(k)!;
      if (!ok) receipts.delete(k);
      return ok;
    },
  });
}
process.env.PLANNER_SANDBOX = "1";
delete process.env.VERCEL;
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
function journey(query: string, other: Answers = {}) {
  const a: Answers = {
    stage: "new",
    industry: "Food",
    country: "UK",
    goals: ["brand"],
    approach: "recommend",
    email: "test@example.invalid",
    name: "Ada Tester",
    businessName: "<studio>",
    ...preset(new URLSearchParams(query)),
    ...other,
  };
  for (const page of flow(a)) {
    for (const f of page.fields) {
      if (a[f.id] === undefined && !f.optional)
        a[f.id] = f.options ? Object.keys(f.options)[0] : "Sample";
      assert.ok(valid(f, a), page.id + " " + f.id);
    }
  }
  return clean(a);
}
const data = (answers: Answers): Submission => ({
  answers,
  id: randomUUID(),
  tracking: { utm_source: "trial" },
});
const post = (answers: Answers) =>
  POST(
    new Request("http://localhost/api/submit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data(answers)),
    }),
  );
for (const k of order)
  for (const id of Object.keys(services[k]))
    test(id, async () => {
      const a = journey("service=" + id);
      const plan = getRecommendation(a);
      assert.deepEqual(selected(a), [k]);
      assert.equal(plan.pkg, undefined);
      assert.deepEqual(plan.names, [services[k][id]]);
      assert.ok(plan.tips.length === 3 && plan.tips.every(Boolean));
      assert.equal(
        flow(a)
          .flatMap((p) => p.fields)
          .filter((f) => f.id === "website").length,
        1,
      );
      const response = await post(a);
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.ok(body.sandbox && !body.emailSent);
      assert.ok(body.preview.admin.includes(services[k][id]));
      assert.ok(body.preview.customer.includes("&lt;studio&gt;"));
    });
for (let i = 1; i <= 7; i++)
  test("combination " + i, async () => {
    const cats = order.filter((_, j) => i & (1 << j));
    const a = journey(
      "service=" +
        cats
          .map((k) => Object.keys(services[k])[0])
          .reverse()
          .join(","),
    );
    assert.deepEqual(
      flow(a)
        .map((p) => p.id)
        .filter((id) => (order as string[]).includes(id)),
      cats,
    );
    for (const k of cats)
      assert.equal((await post({ ...a, [k]: [] })).status, 400);
    assert.equal((await post(a)).status, 200);
  });
for (const pkg of Object.keys(packages))
  test("package " + pkg, () => {
    const a = journey("package=" + pkg, { initialGBP: "3" });
    const p = getRecommendation(a);
    assert.equal(p.pkg, pkg);
    assert.equal(
      p.costs["Initial project"],
      pkg === "launch"
        ? "From £1,500"
        : pkg === "growth"
          ? "From £3,000"
          : "Bespoke GBP quote after scoping",
    );
    assert.equal(Object.keys(p.costs).length, 3);
    assert.equal(
      getRecommendation({ ...a, approach: "project" }).pkg,
      undefined,
    );
    if (pkg !== "stratospheric")
      assert.ok(getRecommendation({ ...a, initialGBP: "0" }).phase);
  });
test("country, recurring fees, direct support, hidden answers and phasing", () => {
  for (const [id, n] of [
    ["care", "150"],
    ["marketing", "500"],
    ["full", "1,500"],
  ]) {
    const a = journey("support=" + id);
    assert.ok(!a.initialGBP && a.monthlyGBP);
    const p = getRecommendation(a);
    assert.ok(p.costs["Monthly support"].includes("Bespoke"));
    assert.ok(!p.costs["Monthly support"].includes(n));
    assert.ok(p.approvals.includes("Monthly rate"));
    assert.equal(p.support, id);
  }
  const us = journey("package=growth", {
    country: "U.S.A.",
    initialUSD: "3200",
  });
  assert.ok(
    !us.initialGBP &&
      getRecommendation(us).costs["Initial project"].includes("Bespoke USD"),
  );
  const a = journey("package=growth");
  const changed = clean({
    ...a,
    categories: ["ai"],
    ai: ["ai-support"],
    approach: "monthly",
  });
  assert.ok(
    !changed.branding &&
      !changed.spend &&
      !changed.initialGBP &&
      !changed.package,
  );
  assert.deepEqual(suggest({ stage: "scale", goals: ["unsure"] }), ["ai"]);
  assert.deepEqual(suggest({ stage: "new", goals: ["unsure"] }), ["branding"]);
});
test("both messages, failed delivery, concurrent duplicate and partial retry", async () => {
  const d = data(journey("package=growth")),
    p = getRecommendation(d.answers),
    inbox = "team@example.invalid";
  const m = messages(d, p, inbox);
  assert.equal(m.admin.replyTo, d.answers.email);
  assert.equal(m.customer.replyTo, inbox);
  assert.ok(
    m.admin.text.includes("utm_source") && m.customer.html.includes("£3,000"),
  );
  let sent = 0;
  const fake = async () => {
    sent++;
    return sent === 2 || sent === 4;
  };
  assert.deepEqual(await sendPlan(d, p, inbox, fake), {
    emailSent: false,
    visitorEmailSent: false,
  });
  assert.deepEqual(await sendPlan(d, p, inbox, fake), {
    emailSent: true,
    visitorEmailSent: false,
  });
  await Promise.all([sendPlan(d, p, inbox, fake), sendPlan(d, p, inbox, fake)]);
  assert.equal(sent, 4);
  assert.deepEqual(await sendPlan(d, p, inbox, fake), {
    emailSent: true,
    visitorEmailSent: true,
  });
  assert.equal(sent, 4);
});
test("mocked Resend and SMTP", async (t) => {
  const d = data(journey("service=identity")),
    p = getRecommendation(d.answers);
  process.env.RESEND_API_KEY = "mock";
  const ids = new Set();
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, init: RequestInit) => {
      ids.add(new Headers(init.headers).get("idempotency-key"));
      return new Response("{}");
    },
  );
  assert.ok((await sendPlan(d, p, "test@example.invalid")).visitorEmailSent);
  assert.equal(ids.size, 2);
  delete process.env.RESEND_API_KEY;
  Object.assign(process.env, {
    SMTP_HOST: "fake.invalid",
    SMTP_FROM: "test@example.invalid",
    SMTP_USER: "fake",
    SMTP_PASS: "fake",
  });
  const smtp = t.mock.method(nodemailer, "createTransport", () => ({
    sendMail: async () => ({ accepted: ["ok"] }),
  }));
  assert.ok(
    (await sendPlan({ ...d, id: randomUUID() }, p, "test@example.invalid"))
      .visitorEmailSent,
  );
  assert.equal(smtp.mock.callCount(), 2);
});

test("service priority follows the main objective, regardless of click order", () => {
  const a = journey("service=refresh,identity,new-website,seo,conversion", {
    goals: ["brand", "visibility"],
    primary: "visibility",
    time: "six",
    initialGBP: "2",
  });
  const p = getRecommendation(a);
  assert.equal(p.priorities[0], services.marketing.seo);
  assert.deepEqual(
    getRecommendation({
      ...a,
      branding: [...a.branding].reverse(),
      marketing: ["conversion", "seo"],
    }),
    p,
  );
  assert.notEqual(
    getRecommendation({ ...a, primary: "brand" }).priorities[0],
    p.priorities[0],
  );
  assert.equal(p.objective, "Improve my online visibility");
});
test("different industries, audiences and manual workflows inform the advice", () => {
  const a = journey("service=seo,local-seo,automation,quotes", {
    industry: "Dental clinic",
    audience: "Local families",
    markets: "Bristol",
    goals: ["visibility"],
    software: "Excel",
    tasks: "Manual invoices",
    time: "six",
  });
  const p = getRecommendation(a);
  assert.equal(p.priorities[0], services.marketing["local-seo"]);
  assert.match(p.context, /Dental clinic/);
  assert.match(p.tips.join(" "), /Local families in Bristol/);
  assert.match(p.tips.join(" "), /Excel/);
  assert.equal(
    getRecommendation({ ...a, goals: ["automate"] }).priorities[0],
    services.ai.automation,
  );
  assert.equal(
    getRecommendation({
      ...a,
      goals: ["automate"],
      tasks: "Producing quotes",
      software: "",
    }).priorities[0],
    services.ai.quotes,
  );
});
test("established stage is insufficient for Growth", () => {
  for (const stage of ["grow", "scale", "new"])
    assert.equal(
      getRecommendation(
        journey("service=new-website,identity", { stage, goals: ["sales"] }),
      ).pkg,
      "launch",
    );
});
test("a simple automation and three categories cannot imply an integrated partnership", () => {
  const a = journey("service=identity,new-website,strategy,automation", {
    approach: "both",
  });
  const p = getRecommendation(a);
  assert.equal(p.pkg, "growth");
  assert.notEqual(p.support, "full");
  assert.ok(p.notes.some((x) => x.includes("one repeatable task")));
  assert.equal(
    getRecommendation({ ...a, ai: ["automation", "integrations"] }).pkg,
    "stratospheric",
  );
  assert.equal(getRecommendation(journey("support=full")).support, "full");
});
test("package and monthly support have distinct scopes and budgets", () => {
  const a = journey("package=launch&support=care");
  assert.equal(a.approach, "package-support");
  assert.ok(a.initialGBP && a.monthlyGBP);
  const p = getRecommendation(a);
  assert.equal(p.pkg, "launch");
  assert.equal(p.support, "care");
  assert.deepEqual(p.scope, ["Ongoing website support"]);
  assert.match(p.costs["Monthly support"], /included month/);
  assert.doesNotMatch(p.costs["Monthly support"], /£/);
});
test("monthly build and monthly maintenance require different budgets", () => {
  const a = journey("service=new-website", { approach: "monthly" });
  const p = getRecommendation(a);
  assert.ok(a.initialGBP && a.monthlyGBP);
  assert.match(p.constraints.join(" "), /development/);
  assert.match(p.costs["Initial project"], /Bespoke/);
  assert.equal(p.support, "care");
  assert.ok(!journey("support=care").initialGBP);
});
test("conflicts, changes to package and scope, low-budget phasing", () => {
  const a = journey("package=launch&service=redesign,strategy,agents", {
    initialGBP: "0",
    time: "month",
  });
  const p = getRecommendation(a);
  assert.equal(p.pkg, "growth");
  assert.match(p.phase, /Start with one piece/);
  assert.match(
    p.constraints.join(" "),
    /Launch.*new site and a redesign.*outside your project budget/,
  );
  assert.ok(p.scope.includes("Custom AI agents"));
  const changed = getRecommendation({ ...a, package: "stratospheric" });
  assert.match(changed.constraints.join(" "), /Stratospheric/);
  const reduced = getRecommendation(clean({ ...a, categories: ["ai"] }));
  assert.equal(reduced.pkg, undefined);
  assert.ok(reduced.constraints.length);
  assert.ok(!reduced.includes.length);
  assert.doesNotMatch(JSON.stringify(reduced.costs), /£/);
});
test("approval flags, personalised emails and configurable booking fallback", async () => {
  const { conversation } = await import("../lib/recommendation");
  assert.match(conversation("plan", "http://test.invalid"), /^mailto:info@/);
  assert.equal(
    conversation("plan", "https://example.invalid/book"),
    "https://example.invalid/book",
  );
  const a = journey("service=apps", {
    country: "USA",
    initialUSD: "3000",
    goals: ["ai"],
  });
  const p = getRecommendation(a),
    d = data(a),
    mail = messages(d, p, "rob@example.invalid");
  assert.match(mail.admin.text, /COMMERCIAL APPROVAL REQUIRED/);
  assert.match(mail.admin.text, /USD pricing/);
  for (const text of [mail.customer.html, mail.customer.text]) {
    for (const item of [
      d.id,
      p.objective,
      ...p.names,
      ...p.priorities,
      ...p.tips,
      p.costs["Initial project"],
    ])
      assert.ok(text.includes(item));
    assert.doesNotMatch(text, /\$3,000/);
  }
});
test("six progress stages, optional discovery and a plan before contact capture", () => {
  const a = journey("package=stratospheric");
  const pages = flow(a);
  assert.deepEqual(
    [...new Set(pages.map((x) => x.section))],
    [1, 2, 3, 4, 5, 6],
  );
  assert.deepEqual(
    pages.slice(-2).map((x) => x.id),
    ["preview", "details"],
  );
  for (const k of order)
    assert.ok(
      pages
        .find((x) => x.id === k)!
        .fields.slice(1)
        .every((f) => f.optional),
    );
  assert.ok(pages.length <= 11);
});
test("production fails closed without shared rate limits", async () => {
  delete process.env.PLANNER_SANDBOX;
  try {
    assert.equal((await post(journey("service=seo"))).status, 503);
  } finally {
    process.env.PLANNER_SANDBOX = "1";
  }
});
test("an unaffordable package is a comparison, never the price of phase one", () => {
  const p = getRecommendation(journey("package=growth", { initialGBP: "0" }));
  assert.match(p.title, /phased start/);
  assert.match(
    p.costs["Initial project"],
    /First phase to be quoted separately/,
  );
  assert.match(p.constraints.join(" "), /outside your project budget/);
  assert.equal(p.costs["Initial project"].match(/£3,000/g)?.length, 1);
});
test("monthly pricing can be enabled separately after approval", async () => {
  const { approved } = await import("../config/client-config");
  try {
    approved.GBP.care = true;
    const p = getRecommendation(journey("support=care"));
    assert.ok(p.costs["Monthly support"].includes("£150"));
    assert.ok(!p.approvals.includes("Monthly rate"));
    assert.ok(
      !getRecommendation(journey("support=full")).costs[
        "Monthly support"
      ].includes("£"),
    );
  } finally {
    delete approved.GBP.care;
  }
});
test("limited recurring budget phases work even with no approved monthly tariff", () => {
  const p = getRecommendation(
    journey("support=full", { monthlyGBP: "0", time: "six" }),
  );
  assert.match(p.constraints.join(" "), /limited monthly budget/);
  assert.match(p.title, /Focused monthly/);
  assert.ok(p.phase);
  assert.doesNotMatch(p.costs["Monthly support"], /£/);
});
test("an ongoing service with a one-off preference needs reconciliation", () => {
  const a = journey("support=care", { approach: "project" });
  assert.ok(a.initialGBP && !a.monthlyGBP);
  assert.match(
    getRecommendation(a).constraints.join(" "),
    /one-off arrangement/,
  );
});
