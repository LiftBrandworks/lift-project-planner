import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import { order, packages, services } from "../config/client-config";
import { clean, flow, preset, selected, suggest, valid } from "../lib/flow";
import { getRecommendation } from "../lib/recommendation";
import { messages, sendPlan } from "../lib/mail";
import { POST } from "../app/api/submit/route";
import type { Answers, Submission } from "../types/planner";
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
    const a = journey("package=" + pkg);
    const p = getRecommendation(a);
    assert.equal(p.pkg, pkg);
    assert.equal(
      p.costs["Initial project"],
      pkg === "launch"
        ? "From £1,500"
        : pkg === "growth"
          ? "From £3,000"
          : "Bespoke GBP estimate after review",
    );
    assert.equal(Object.keys(p.costs).length, 3);
    assert.equal(
      getRecommendation({ ...a, approach: "project" }).pkg,
      undefined,
    );
    if (pkg !== "stratospheric") assert.ok(p.phase);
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
    assert.ok(p.costs["Optional monthly support"].includes(n));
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
  const changed = clean({ ...a, categories: ["ai"], approach: "monthly" });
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
