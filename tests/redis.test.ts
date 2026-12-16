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
import { POST as convert } from "../app/api/submit/conversion/route";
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
  const claim = (ticket = first.ticket) =>
    convert(
      new Request("http://localhost/api/submit/conversion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: first.id, ticket }),
      }),
    );
  assert.ok(first.ticket);
  assert.equal((await claim("invalid")).status, 400);
  assert.deepEqual(await (await claim("0".repeat(64))).json(), {
    report: false,
  });
  outage = true;
  assert.equal((await claim()).status, 503);
  outage = false;
  assert.deepEqual(await (await claim()).json(), { report: true });
  release();
  const last = JSON.parse((await reader.read()).value!);
  assert.ok(last.emailSent && !last.visitorEmailSent);
  assert.ok((await (await post(false, first.proof)).json()).visitorEmailSent);
  for (let n = 0; n < 4; n++) assert.equal((await post()).status, 200);
  assert.deepEqual(await (await claim()).json(), { report: false });
  const limited = await post();
  assert.equal(limited.status, 429);
  assert.ok(limited.headers.get("Retry-After"));
  outage = true;
  assert.equal((await post()).status, 503);
  assert.deepEqual(deliveries, [
    "rob@robertallenfocus.com",
    "sample@example.invalid",
    "sample@example.invalid",
  ]);
});
test("lost submission acknowledgement, fresh session and concurrent conversions", async () => {
  const fresh = {
    ...example,
    id: randomUUID(),
    answers: { ...example.answers, name: "Session Test" },
  };
  const id = await worker().bind(fresh),
    ticket = worker().ticket(id);
  assert.equal(await worker().claimConversion(id, ticket), false);
  assert.equal(await worker().once("brief-" + id, async () => true), true);
  // The first browser disconnected without acknowledging. A second obtains the same reference.
  const replay = await worker().bind({ ...fresh, id: randomUUID() });
  assert.equal(replay, id);
  assert.ok(
    await worker().once("brief-" + replay, async () =>
      assert.fail("duplicate admin"),
    ),
  );
  const results = await Promise.all(
    Array.from({ length: 12 }, () => worker().claimConversion(replay, ticket)),
  );
  assert.equal(results.filter(Boolean).length, 1);
  assert.ok((await command("TTL", "lift:planner:conversion:" + id)) > 86000);
  assert.ok(!(await worker().claimConversion(id, ticket)));
});
test("expired lease cannot release a replacement worker’s lock", async () => {
  const id = "brief-" + randomUUID(),
    key = "lift:planner:mail:" + id;
  for (const outcome of [true, false]) {
    await assert.rejects(
      worker().once(id, async () => {
        assert.ok(await command("EXPIRE", key, "0"));
        await command("SET", key, "replacement", "EX", "120");
        return outcome;
      }),
      /Expired/,
    );
    assert.equal(await command("GET", key), "replacement");
    await command("DEL", key);
  }
  assert.ok(await worker().once(id, async () => true));
});
test("unknown provider outcome retains SMTP lock, idempotent provider can resume after expiry", async () => {
  for (const safe of [true, false]) {
    const id = "plan-" + randomUUID(),
      key = "lift:planner:mail:" + id;
    await assert.rejects(
      worker().once(
        id,
        async () => {
          throw Error("no acknowledgement");
        },
        safe,
      ),
    );
    const ttl = await command("TTL", key);
    assert.ok(safe ? ttl > 0 && ttl <= 120 : ttl > 86000);
    assert.equal(
      await worker().once(id, async () => assert.fail("duplicate"), safe),
      false,
    );
    if (safe) {
      await command("EXPIRE", key, "0");
      assert.ok(await worker().once(id, async () => true, safe));
    }
  }
  const rejected = "brief-" + randomUUID();
  assert.equal(await worker().once(rejected, async () => false, false), false);
  assert.ok(await worker().once(rejected, async () => true, false));
});
test("lost Redis completion or grant reply cannot duplicate mail or analytics", async () => {
  const id = randomUUID(),
    ticket = worker().ticket(id);
  let lost = 0;
  const flaky = sharedStore(async (...args) => {
    const result = await command(...args);
    if (args[0] === "EVAL" && ++lost !== 2) throw Error("lost reply");
    return result;
  }, "test-secret");
  let sends = 0;
  assert.ok(
    await flaky.once("brief-" + id, async () => {
      sends++;
      return true;
    }),
  );
  assert.equal(sends, 1);
  await assert.rejects(flaky.claimConversion(id, ticket), /lost reply/);
  assert.equal(await worker().claimConversion(id, ticket), false);
  assert.equal(
    await worker().once("brief-" + id, async () => assert.fail("duplicate")),
    true,
  );
});
test("preview does not claim conversions, even for a valid accepted receipt", async () => {
  const id = randomUUID(),
    ticket = worker().ticket(id);
  await worker().once("brief-" + id, async () => true);
  process.env.VERCEL_ENV = "preview";
  try {
    const res = await convert(
      new Request("http://localhost/api/submit/conversion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ticket }),
      }),
    );
    assert.deepEqual(await res.json(), { report: false });
  } finally {
    delete process.env.VERCEL_ENV;
  }
  assert.ok(await worker().claimConversion(id, ticket));
});

// This fixture only accepts mail on loopback and never forwards it.
test("validated submission to local SMTP captures exactly two separate messages and no duplicate on replay", async (t) => {
  const { createServer } = await import("node:net");
  const captured: string[] = [];
  const envelopes: string[] = [];
  const server = createServer((socket) => {
    socket.setEncoding("utf8");
    socket.write("220 localhost ready\r\n");
    let buffer = "",
      inData = false,
      body = "";
    socket.on("data", (chunk) => {
      buffer += chunk;
      while (buffer.includes("\r\n")) {
        const end = buffer.indexOf("\r\n");
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (inData) {
          if (line !== ".") {
            body += line + "\n";
            continue;
          }
          inData = false;
          captured.push(body);
          body = "";
        } else if (line.startsWith("EHLO ")) {
          socket.write("250-localhost\r\n250 AUTH PLAIN\r\n");
          continue;
        } else if (line.startsWith("AUTH PLAIN ")) {
          socket.write("235 OK\r\n");
          continue;
        } else if (line.startsWith("RCPT TO:"))
          envelopes.push(line.slice(8).trim());
        else if (line === "DATA") {
          inData = true;
          socket.write("354 Send message\r\n");
          continue;
        } else if (line === "QUIT") {
          socket.end("221 Bye\r\n");
          return;
        }
        socket.write("250 OK\r\n");
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.close();
  });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const old = process.env;
  process.env = {
    ...old,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(address.port),
    SMTP_USER: "local",
    SMTP_PASS: "local",
    SMTP_FROM: "test@example.invalid",
    KV_REST_API_URL: "https://redis.invalid",
    KV_REST_API_TOKEN: "test-secret",
    LEAD_EMAIL_TO: "stale@example.invalid",
  };
  t.after(() => {
    process.env = old;
  });
  delete process.env.RESEND_API_KEY;
  delete process.env.VERCEL_ENV;
  delete process.env.PLANNER_SANDBOX;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://redis.invalid");
    return Response.json({
      result: await command(...JSON.parse(String(init.body))),
    });
  });
  const id = randomUUID(),
    visitor = "prospect@example.invalid";
  const submit = () =>
    POST(
      new Request("http://localhost/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...example,
          id,
          answers: {
            ...example.answers,
            email: visitor,
            businessName: "Oak Studio",
          },
          tracking: { utm_source: "private-source" },
        }),
      }),
    );
  for (let i = 0; i < 2; i++) {
    const outcome = await (await submit()).json();
    assert.ok(outcome.emailSent && outcome.visitorEmailSent);
  }
  assert.deepEqual(envelopes, [
    "<rob@robertallenfocus.com>",
    "<" + visitor + ">",
  ]);
  assert.equal(captured.length, 2);
  const [internal, client] = captured.map((s) => s.replace(/=\n/g, ""));
  assert.match(internal, /^Reply-To: prospect@example.invalid$/im);
  assert.match(client, /^Reply-To: rob@robertallenfocus.com$/im);
  assert.match(internal, /private-source/);
  assert.doesNotMatch(
    client,
    /private-source|SUGGESTED FOLLOW-UP|COMMERCIAL APPROVAL REQUIRED/,
  );
  assert.match(client, /Your personalised growth plan/i);
  assert.match(client, /text\/html/);
  for (const message of [client, internal]) {
    assert.ok(message.includes(id));
    assert.ok(message.includes("Oak Studio"));
  }
});
