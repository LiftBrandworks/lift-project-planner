// Run with redis-server and redis-cli on PATH. Only a private, temporary Unix
// socket is used, and both provider endpoints are stubbed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync, rmSync } from "node:fs";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { sharedStore } from "../lib/receipts";
import { POST } from "../app/api/submit/route";
const dir = mkdtempSync("/tmp/planner-"),
  socket = dir + "/redis.sock";
const server = spawn("redis-server", [
  "--port",
  "0",
  "--unixsocket",
  socket,
  "--save",
  "",
  "--dir",
  dir,
]);
before(async () => {
  for (let i = 0; i < 100 && !existsSync(socket); i++) await wait(20);
  assert.ok(existsSync(socket));
});
after(() => {
  server.kill();
  rmSync(dir, { recursive: true, force: true });
});
async function command(...args: string[]) {
  const { stdout } = await promisify(execFile)("redis-cli", [
    "-s",
    socket,
    "--json",
    ...args,
  ]);
  return JSON.parse(stdout);
}
const worker = () => sharedStore(command, "test-secret");
const example = {
  id: randomUUID(),
  answers: {
    email: "sample@example.invalid",
    name: "Chris Test",
    businessName: "Studio",
    country: "UK",
    industry: "Retail",
    goals: ["brand"],
    stage: "grow",
    categories: ["branding"],
    branding: ["identity"],
    approach: "project",
    initialGBP: "unsure",
    time: "asap",
  },
  tracking: {},
};
test("separate workers share atomic throttles and expiry", async () => {
  const attempts = await Promise.all(
    Array.from({ length: 8 }, () =>
      worker().limit("email", "person@example.invalid"),
    ),
  );
  assert.equal(attempts.filter((n) => n === 0).length, 6);
  assert.equal(attempts.filter((n) => n > 0 && n <= 600).length, 2);
  assert.ok((await worker().limit("email", "PERSON@example.invalid")) > 0);
  const ips = await Promise.all(
    Array.from({ length: 26 }, () => worker().limit("ip", "192.0.2.1")),
  );
  assert.equal(ips.filter((n) => n === 0).length, 25);
});
test("one canonical reference, ID conflict guard and shared mail lock", async () => {
  const one = worker(),
    two = worker();
  const [a, b] = await Promise.all([
    one.bind(example),
    two.bind({ ...example, id: randomUUID() }),
  ]);
  assert.equal(a, b);
  assert.equal(
    await two.bind({
      ...example,
      answers: { ...example.answers, industry: "Other" },
    }),
    "conflict",
  );
  let count = 0;
  async function deliver() {
    count++;
    await wait(30);
    return true;
  }
  await Promise.all([one.once("mail", deliver), two.once("mail", deliver)]);
  assert.ok(await worker().once("mail", deliver));
  assert.equal(count, 1);
  assert.equal(await one.once("fail", async () => false), false);
  assert.equal(await two.once("fail", deliver), true);
});
test("stream confirms admin before customer, independent retry, 429 and outage", async (t) => {
  delete process.env.PLANNER_SANDBOX;
  delete process.env.VERCEL_ENV;
  Object.assign(process.env, {
    KV_REST_API_URL: "https://redis.invalid",
    KV_REST_API_TOKEN: "test-secret",
    RESEND_API_KEY: "mock",
    LEAD_EMAIL_TO: "team@example.invalid",
  });
  const deliveries: string[] = [];
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let outage = false;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url === "https://redis.invalid") {
      if (outage) throw Error("offline");
      return Response.json({
        result: await command(...JSON.parse(String(init.body))),
      });
    }
    assert.equal(url, "https://api.resend.com/emails");
    deliveries.push(JSON.parse(String(init.body)).to[0]);
    if (deliveries.length === 2) {
      await gate;
      return new Response("", { status: 503 });
    }
    return Response.json({});
  });
  const requestId = randomUUID();
  const post = (stream = false, proof?: string) =>
    POST(
      new Request("http://localhost/api/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: stream ? "application/x-ndjson" : "application/json",
        },
        body: JSON.stringify({ ...example, id: requestId, proof }),
      }),
    );
  const reader = (await post(true))
    .body!.pipeThrough(new TextDecoderStream())
    .getReader();
  const first = JSON.parse((await reader.read()).value!);
  assert.ok(first.emailSent && !first.visitorEmailSent && first.proof);
  release();
  const last = JSON.parse((await reader.read()).value!);
  assert.ok(last.emailSent && !last.visitorEmailSent);
  assert.ok((await (await post(false, first.proof)).json()).visitorEmailSent);
  for (let n = 0; n < 4; n++) assert.equal((await post()).status, 200);
  const limited = await post();
  assert.equal(limited.status, 429);
  assert.ok(limited.headers.get("Retry-After"));
  outage = true;
  assert.equal((await post()).status, 503);
  assert.deepEqual(deliveries, [
    "team@example.invalid",
    "sample@example.invalid",
    "sample@example.invalid",
  ]);
});
