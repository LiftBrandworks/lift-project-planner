import { createHmac, randomUUID } from "node:crypto";
import type { Submission } from "@/types/planner";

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
const finishScript = `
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
  return {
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
    async once(id: string, send: () => Promise<boolean>) {
      const k = key("mail:" + id),
        owner = randomUUID();
      const claim = await command("SET", k, owner, "NX", "EX", "120");
      if (claim !== "OK") return (await command("GET", k)) === "sent";
      // Leave the lease intact on ambiguous transport errors. Only its owner may release it.
      const accepted = await send();
      const finished = await command(
        "EVAL",
        finishScript,
        "1",
        k,
        owner,
        accepted ? "sent" : "retry",
      );
      if (finished !== 1) throw Error("Expired delivery lease");
      return accepted;
    },
  };
}
export type Store = ReturnType<typeof sharedStore>;
