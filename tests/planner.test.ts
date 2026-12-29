import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import { order, packages, services } from "../config/client-config";
import {
  budget,
  budgetLimit,
  clean,
  flow,
  preset,
  selected,
  suggest,
  valid,
} from "../lib/flow";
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
    initialGBP: "2",
  });
  const p = getRecommendation(a);
  assert.equal(p.priorities[0], services.marketing["local-seo"]);
  assert.match(p.context, /Dental clinic/);
  assert.match(p.summary, /local families in Bristol/);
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
  assert.deepEqual(p.management, ["Ongoing website support"]);
  assert.deepEqual(p.scope, []);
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
  assert.match(p.phase, /visual direction board/);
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
  for (const url of ["", "http://test.invalid", "bad booking link"]) {
    const draft = new URL(conversation("plan", url));
    assert.equal(draft.protocol, "mailto:");
    assert.equal(draft.pathname, "rob@robertallenfocus.com");
    assert.ok(draft.searchParams.get("body")?.includes("Reference: plan"));
  }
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
test("both customer email formats use Rob’s approved conversation address and preserve the plan reference", () => {
  const d = data(journey("package=launch"));
  const { customer, admin } = messages(
    d,
    getRecommendation(d.answers),
    "inbox@example.invalid",
  );
  assert.equal(admin.to, "inbox@example.invalid");
  assert.equal(customer.to, d.answers.email);
  assert.equal(customer.replyTo, admin.to);
  for (const body of [customer.html, customer.text]) {
    const link = body.match(/mailto:[^"\s<]+/)?.[0];
    assert.ok(link);
    const url = new URL(link.replaceAll("&amp;", "&"));
    assert.equal(url.pathname, "rob@robertallenfocus.com");
    assert.ok(url.searchParams.get("body")?.includes(d.id));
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
test("Launch remains independent of retainers, objectives and add-ons", () => {
  for (const support of ["marketing", "care", "full"]) {
    const a = journey("package=launch&support=" + support, {
      initialGBP: "1",
      monthlyGBP: "3",
      goals: ["sales"],
    });
    const p = getRecommendation(a);
    assert.equal(p.title, "Launch");
    assert.equal(p.support, support);
    assert.equal(p.costs["Initial project"], "From £1,500");
    assert.equal(
      p.costs["Monthly support"].includes("included month"),
      support !== "marketing",
    );
    for (const service of [
      "seo",
      "content",
      "social",
      "conversion",
      "local-seo",
    ]) {
      const withExtra = journey(
        "package=launch&support=" + support + "&service=" + service,
        { goals: ["visibility"] },
      );
      assert.equal(getRecommendation(withExtra).pkg, "launch");
    }
    for (const service of ["strategy", "google-ads", "social-ads"])
      assert.equal(
        getRecommendation(
          journey("package=launch&support=" + support + "&service=" + service),
        ).pkg,
        "growth",
      );
  }
  const p = getRecommendation(
    journey("package=launch&service=ai-support", {
      approach: "package-support",
    }),
  );
  assert.doesNotMatch(
    p.costs["Monthly support"],
    /website care|included month/i,
  );
  assert.equal(p.pkg, "launch");
  assert.doesNotMatch(
    getRecommendation(journey("support=care")).costs["Monthly support"],
    /included month/,
  );
});
test("inclusive floors, exclusive ceilings, open top band and typed exact amounts", () => {
  for (const [kind, cuts] of [
    ["initial", [1500, 3000, 5000, 10000]],
    ["monthly", [500, 1000, 2000, 3000]],
  ] as const) {
    const bands = budget({}, kind).options!;
    for (const [i, n] of cuts.entries()) {
      const before = budgetLimit({ [kind + "GBP"]: String(i) }, kind);
      const after = budgetLimit({ [kind + "GBP"]: String(i + 1) }, kind);
      const text = "£" + n.toLocaleString("en-GB");
      assert.ok(bands[i].toLowerCase().endsWith("under " + text));
      assert.ok(bands[i + 1].startsWith(text + " "));
      assert.equal(before.excludes(n), true);
      assert.equal(before.excludes(n - 0.01), false);
      assert.equal(after.excludes(n), false);
    }
    assert.match(bands[4], /or more/);
    assert.equal(
      budgetLimit({ [kind + "GBP"]: "4" }, kind).excludes(999999),
      false,
    );
    const usd = budgetLimit({ country: "USA", [kind + "USD"]: "123.45" }, kind);
    assert.ok(!usd.excludes(123.45) && usd.excludes(123.46));
    assert.ok(!budgetLimit({ [kind + "GBP"]: "unsure" }, kind).excludes(3000));
  }
  for (const [pkg, min] of [
    ["launch", 1],
    ["growth", 2],
  ] as const) {
    for (let i = 0; i <= 4; i++) {
      const p = getRecommendation(
        journey("package=" + pkg, { initialGBP: String(i) }),
      );
      assert.equal(
        p.constraints.join(" ").includes("outside your project budget"),
        i < min,
      );
      assert.equal(
        p.costs["Initial project"].startsWith("First phase"),
        i < min,
      );
    }
  }
});
test("all 35 service choices get a distinct, bounded low-budget first deliverable", () => {
  const pilots = new Set<string>();
  for (const k of order)
    for (const [id, label] of Object.entries(services[k])) {
      const p = getRecommendation(
        journey("service=" + id, { goals: ["unsure"], time: "six" }),
      );
      assert.ok(p.phase && p.phase === p.priorities[0], id);
      assert.notEqual(p.phase, label);
      assert.doesNotMatch(p.phase, /complete website|full build|[£$]/i);
      assert.doesNotMatch(JSON.stringify(p.costs), /[£$]/);
      pilots.add(p.phase);
    }
  assert.equal(pilots.size, 35);
});
test("web builds and combined packages start with a wireframe or revised layout below budget", () => {
  for (const query of [
    "service=new-website",
    "package=launch&support=marketing",
    "package=growth",
    "package=stratospheric&support=full",
  ]) {
    const a = journey(query, {
      goals: ["launch"],
      initialGBP: "0",
      monthlyGBP: "0",
      time: "six",
    });
    const p = getRecommendation(a);
    assert.match(
      p.priorities[0],
      query === "package=growth" ? /revised layout/ : /homepage wireframe/,
    );
    assert.match(p.costs["Initial project"], /First phase/);
    assert.doesNotMatch(p.priorities.join(" "), /New website/);
    const m = messages(data(a), p, "team@example.invalid");
    for (const output of [m.customer.text, m.customer.html, m.admin.text]) {
      assert.ok(output.includes(p.priorities[0]));
      if (p.pkg) assert.ok(output.includes("Full package for comparison"));
    }
    if (query.includes("marketing"))
      assert.doesNotMatch(m.customer.text, /website care/i);
  }
  const p = getRecommendation(
    journey("service=new-website", { approach: "monthly", goals: ["launch"] }),
  );
  assert.match(p.phase, /wireframe/);
  assert.match(p.costs["Monthly support"], /Website Care/);
});
test("limited bespoke plans distinguish the wider package from both pilots", () => {
  for (const amount of ["0", "1"]) {
    const p = getRecommendation(
      journey("package=stratospheric&support=full", {
        initialGBP: amount,
        monthlyGBP: amount,
        goals: ["launch"],
      }),
    );
    assert.match(p.title, /phased start towards Stratospheric/);
    assert.match(
      p.constraints.join(" "),
      /Stratospheric.*project budget.*limited monthly budget.*Full Partnership/,
    );
    assert.match(p.costs["Monthly support"], /^Focused monthly support/);
    assert.doesNotMatch(JSON.stringify(p.costs), /[£$]|Full Partnership/);
    assert.equal(p.priorities.length, 2);
    const monthly = getRecommendation(
      journey("support=full", { monthlyGBP: amount }),
    );
    assert.ok(monthly.costs["Monthly support"].startsWith(monthly.title));
  }
  const usd = getRecommendation(
    journey("package=stratospheric&support=full", {
      country: "US",
      initialUSD: "120",
      monthlyUSD: "20",
    }),
  );
  assert.match(usd.costs["Initial project"], /First phase.*USD/);
  assert.doesNotMatch(JSON.stringify(usd.costs), /[£$]/);
  assert.ok(usd.approvals.includes("USD pricing"));
});
test("project, additional development, management and external costs stay distinct", () => {
  const a = journey(
    "package=growth&support=marketing&service=ecommerce,integrations",
    {
      features: "Calendar sync",
      booking: "Bookings",
      initialGBP: "2",
      monthlyGBP: "2",
    },
  );
  const p = getRecommendation(a);
  assert.equal(p.pkg, "growth");
  assert.ok(p.includes.includes("Advertising campaign setup"));
  assert.match(p.scope.join(" "), /checkout/);
  assert.match(p.scope.join(" "), /Booking.*Custom features/);
  assert.match(p.management.join(" "), /Google Ads management/);
  assert.ok(p.management.includes("Ongoing marketing management"));
  assert.doesNotMatch(p.costs["Monthly support"], /included month/);
  assert.match(p.costs["Hosting & subscriptions"], /third-party/);
  assert.match(p.costs["Advertising spend"], /separate/);
});
test("executive summary uses the commercial objective, market and workflow in both emails", () => {
  const a = journey("service=automation,leads,seo", {
    businessName: "Oak Studio",
    goals: ["automate", "sales"],
    primary: "automate",
    audience: "Local families",
    markets: "Bristol",
    software: "HubSpot and Excel",
    process: "Following up overdue quotes.",
  });
  const p = getRecommendation(a),
    mail = messages(data(a), p, "team@example.invalid");
  assert.match(
    p.summary,
    /Oak Studio.*automate repetitive tasks.*local families in Bristol.*following up overdue quotes.*HubSpot and Excel/,
  );
  assert.doesNotMatch(
    p.summary + p.notes.join(" ") + p.tips.join(" "),
    /[“”"]|\.\./,
  );
  for (const output of [
    mail.admin.text,
    mail.customer.text,
    mail.customer.html,
  ])
    assert.ok(output.includes(p.summary));
  assert.deepEqual(p, getRecommendation(a));
  assert.doesNotMatch(
    getRecommendation(journey("service=training")).summary,
    /undefined|null|software/,
  );
});
test("preview work follows the primary objective and the actual budget independently of click order", () => {
  const a = journey("service=seo,automation,local-seo", {
    industry: "Dental clinic",
    goals: ["visibility", "automate"],
    primary: "visibility",
    initialGBP: "0",
    time: "six",
    tasks: "Copying manual invoices",
    software: "Excel",
  });
  const search = getRecommendation(a),
    workflow = getRecommendation({ ...a, primary: "automate" });
  assert.match(search.previewSteps[0].title, /Google Business Profile/);
  assert.match(workflow.previewSteps[0].title, /prototype/);
  for (const p of [search, workflow]) {
    assert.equal(p.previewSteps[0].title, p.priorities[0]);
    assert.match(p.previewSteps[1].title, /budget allows/);
    assert.equal(p.previewSteps.length, 3);
  }
  assert.deepEqual(
    search.previewSteps,
    getRecommendation({ ...a, marketing: ["local-seo", "seo"] }).previewSteps,
  );
  const expanded = getRecommendation({ ...a, initialGBP: "3" });
  assert.equal(expanded.previewSteps[0].title, services.marketing["local-seo"]);
  assert.notDeepEqual(expanded.previewSteps, search.previewSteps);
});
test("preview keeps project and support separate with no duplicate warnings or unapproved figures", () => {
  const a = journey("package=launch&support=marketing", {
    goals: ["launch"],
    initialGBP: "0",
    monthlyGBP: "0",
  });
  const p = getRecommendation(a);
  assert.match(p.previewProject, /£1,500.*above your budget/);
  assert.match(p.previewMonthly, /ongoing marketing/);
  assert.ok(!p.previewConstraints.some((x) => x.includes("£1,500")));
  assert.match(p.previewSteps[0].title, /wireframe/);
  assert.match(p.previewSteps.at(-1)!.detail, /monthly review/);
  const us = getRecommendation(
    clean({ ...a, country: "USA", initialUSD: "950", monthlyUSD: "400" }),
  );
  assert.match(us.previewProject, /separate quote/);
  assert.doesNotMatch(us.previewProject + us.previewMonthly, /[£$]/);
  const monthly = getRecommendation(journey("support=care"));
  assert.equal(monthly.previewSteps[0].title, monthly.priorities[0]);
  assert.doesNotMatch(monthly.previewMonthly, /included month/);
});

test("LIFT Host interest appears in the server plan and both messages without pricing or integration promises", async () => {
  const a = journey("service=lift-host", {
    industry: "Hotel",
    goals: ["sales"],
    approach: "monthly",
    hostVenue: "Hotel with rooms",
    hostBookings: "Example Booking",
    country: "USA",
  });
  const res = await post(a);
  assert.equal(res.status, 200);
  const { plan: p, preview, sandbox, emailSent } = await res.json();
  assert.ok(sandbox && !emailSent);
  assert.equal(p.title, "LIFT Host");
  assert.deepEqual(p.names, ["LIFT Host"]);
  assert.match(p.host, /in development/);
  assert.match(p.host, /Live booking availability depends/);
  assert.match(p.previewSteps[1].detail, /Example Booking/);
  assert.doesNotMatch(JSON.stringify(p.costs), /[$£]|web hosting/i);
  for (const copy of [
    preview.admin,
    preview.customer,
    messages(data(a), p, "rob@example.invalid").customer.text,
  ]) {
    for (const fragment of [
      "LIFT Host",
      "in development",
      "Hotel with rooms",
      "Example Booking",
      "Weekly training",
      "monthly report",
      "Rob",
      "compatible integration",
    ])
      assert.ok(copy.includes(fragment), fragment);
  }
  assert.match(preview.admin, /Discuss LIFT Host with the venue/);
});
test("LIFT Host stays separate from package work and other monthly support", async () => {
  for (const query of [
    "package=launch&support=marketing",
    "support=care",
    "package=stratospheric&support=full",
    "service=chatbots",
  ]) {
    const opts = {
      industry: "Restaurant",
      goals: ["launch"],
      initialGBP: "2",
      monthlyGBP: "2",
    };
    const base = getRecommendation(journey(query, opts));
    const mixed = journey(query + "&service=lift-host", opts);
    const p = getRecommendation(mixed);
    assert.equal(p.pkg, base.pkg);
    assert.equal(p.support, base.support);
    assert.deepEqual(p.includes, base.includes);
    assert.deepEqual(p.names, [...base.names, "LIFT Host"]);
    assert.equal(p.costs["Initial project"], base.costs["Initial project"]);
    assert.equal(p.costs["Monthly support"], base.costs["Monthly support"]);
    assert.match(p.costs["LIFT Host"], /separately/);
    assert.ok(p.previewSteps.some((s) => s.title.includes("LIFT Host")));
    const body = await (await post(mixed)).json();
    assert.ok(
      body.sandbox &&
        body.preview.admin.includes("LIFT Host") &&
        body.preview.customer.includes("LIFT Host"),
    );
  }
});
test("deselecting LIFT Host drops venue details, interest and follow-up from the submission", async () => {
  const a = journey("service=lift-host,audit", {
    hostVenue: "Secret venue",
    hostBookings: "Secret tool",
    industry: "Pub",
  });
  const unselected = { ...a, ai: ["audit"] };
  assert.equal(clean(unselected).hostVenue, undefined);
  assert.equal(clean(unselected).hostBookings, undefined);
  const body = await (await post(unselected)).json();
  assert.ok(body.sandbox);
  assert.doesNotMatch(
    JSON.stringify(body),
    /LIFT Host|Secret venue|Secret tool/i,
  );
  assert.equal((await post({ ...a, ai: ["lift-hosting"] })).status, 400);
});
