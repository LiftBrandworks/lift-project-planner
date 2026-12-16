import { createHmac, randomUUID } from "node:crypto";
import type { Submission } from "@/types/planner";

export const isSandbox = () =>
  process.env.VERCEL_ENV === "preview" ||
  (!process.env.VERCEL && process.env.PLANNER_SANDBOX === "1");
export type Command = (...args: string[]) => Promise<unknown>;
export const redis: Command = async (...args) => {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token || !url.startsWith("https://"))
    throw Error("Missing shared store");
  const response = await fetch(url, {
    method: "POST",
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(4000),
  });
  const body = await response.json();
  if (!response.ok || body.error) throw Error("Shared store unavailable");
  return body.result;
};

// Atomic increments with an expiry even if a worker is stopped mid-request.
const limitScript = `
local n=redis.call('INCR',KEYS[1])
if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end
if n>tonumber(ARGV[2]) then return math.max(1,redis.call('TTL',KEYS[1])) end
return 0`;
const bindScript = `
local previous=redis.call('GET',KEYS[1])
if previous and previous~=ARGV[1] then return 'conflict' end
redis.call('SET',KEYS[1],ARGV[1],'EX',86400,'NX')
redis.call('SET',KEYS[2],ARGV[2],'EX',86400,'NX')
return redis.call('GET',KEYS[2])`;
const conversionScript = `
if redis.call('GET',KEYS[1])~='sent' then return 0 end
if redis.call('SET',KEYS[2],'reported','EX',86400,'NX') then return 1 end
return 0`;
const finishScript = `
if ARGV[2]=='sent' and redis.call('GET',KEYS[1])=='sent' then return 1 end
if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end
if ARGV[2]=='sent' then redis.call('SET',KEYS[1],'sent','EX',86400)
else redis.call('DEL',KEYS[1]) end
return 1`;

export function sharedStore(
  command: Command = redis,
  secret = process.env.PLANNER_RECEIPT_SECRET ||
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN,
) {
  if (!secret) throw Error("Missing shared store secret");
  const hash = (s: string) =>
    createHmac("sha256", secret).update(s).digest("hex");
  const key = (suffix: string) => "lift:planner:" + suffix;
  const ticket = (id: string) => hash("conversion:" + id);
  return {
    ticket,
    async claimConversion(id: string, proof: string) {
      if (proof !== ticket(id)) return false;
      const result = await command(
        "EVAL",
        conversionScript,
        "2",
        key("mail:brief-" + id),
        key("conversion:" + id),
      );
      if (result !== 1 && result !== 0)
        throw Error("Conversion store unavailable");
      return result === 1;
    },
    async limit(kind: "ip" | "email", identity: string) {
      const n = await command(
        "EVAL",
        limitScript,
        "1",
        key(kind + ":" + hash(identity.trim().toLowerCase())),
        "600",
        kind === "ip" ? "25" : "6",
      );
      if (typeof n !== "number") throw Error("Rate limit unavailable");
      return n;
    },
    async bind(data: Submission) {
      const pairs = Object.entries(data.answers)
        .sort(([x], [y]) => x.localeCompare(y))
        .map(([k, v]) => [
          k,
          Array.isArray(v)
            ? [...v].sort()
            : k === "email"
              ? v.toLowerCase()
              : v,
        ]);
      const digest = hash(JSON.stringify(pairs));
      const result = await command(
        "EVAL",
        bindScript,
        "2",
        key("id:" + data.id),
        key("answers:" + digest),
        digest,
        data.id,
      );
      if (typeof result !== "string") throw Error("Receipt unavailable");
      return result;
    },
    async once(id: string, send: () => Promise<boolean>, idempotent = true) {
      const k = key("mail:" + id),
        owner = randomUUID();
      // An unknown SMTP outcome needs reconciliation. A Message-ID alone
      // cannot protect a second send when a short lease expires.
      const claim = await command(
        "SET",
        k,
        owner,
        "NX",
        "EX",
        idempotent ? "120" : "86400",
      );
      if (claim !== "OK") return (await command("GET", k)) === "sent";
      // Leave the lease intact on ambiguous transport errors. Only its owner may release it.
      const accepted = await send();
      const finish = () =>
        command(
          "EVAL",
          finishScript,
          "1",
          k,
          owner,
          accepted ? "sent" : "retry",
        );
      // The first write may have succeeded even if Redis lost the response.
      const finished = await finish().catch(finish);
      if (finished !== 1) throw Error("Expired delivery lease");
      return accepted;
    },
  };
}
export type Store = ReturnType<typeof sharedStore>;
