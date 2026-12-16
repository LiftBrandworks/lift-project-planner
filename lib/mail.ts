import { createHmac, createHash } from "node:crypto";
import nodemailer from "nodemailer";
import { conversation, type Plan } from "./recommendation";
import { display, flow, value } from "./flow";
import type { Submission } from "@/types/planner";

type Message = {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo: string;
};
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("\n", "<br>");
export function messages(data: Submission, p: Plan, inbox: string) {
  const { id, answers: a, tracking } = data,
    email = value(a, "email");
  const details = flow(a).flatMap((page) =>
    page.fields.map((f) => f.label + " — " + display(f, a)),
  );
  const costs = Object.entries(p.costs).map(([k, v]) => k + " — " + v);
  const lines = [
    p.business,
    p.objectives,
    p.title,
    p.why,
    p.phase,
    ...p.includes,
    ...p.notes,
    ...costs,
    p.disclaimer,
    ...p.tips,
  ];
  const admin: Message = {
    to: inbox,
    replyTo: email,
    subject: "LIFT · Growth plan enquiry " + id.slice(0, 8),
    html: "",
    text: [
      id,
      "ENQUIRY",
      ...details,
      "RECOMMENDATION",
      ...lines,
      "SOURCE",
      ...Object.entries(tracking).map(([k, v]) => k + " — " + v),
      "SUGGESTED FOLLOW-UP",
      p.followUp,
    ].join("\n\n"),
  };
  const link = conversation(id);
  const heading = (s: string) =>
    '<h2 style="font-size:16px;text-transform:uppercase;border-top:2px solid #D2B174;padding-top:18px;margin-top:28px">' +
    escape(s) +
    "</h2>";
  const paragraph = (s: string) => (s ? "<p>" + escape(s) + "</p>" : "");
  const customer: Message = {
    to: email,
    replyTo: inbox,
    subject: "Your personalised growth plan · LIFT Brandworks",
    text: [
      "Hi " + p.firstName,
      "Your personalised growth plan",
      ...lines,
      p.next,
      link,
      "Rob Allen · LIFT Brandworks",
    ].join("\n\n"),
    html:
      '<div style="background:#f4f3ef;padding:16px"><div style="margin:auto;max-width:600px;background:white;font:16px/1.55 Arial,sans-serif;color:#252525"><div style="padding:28px;background:#252525;color:#D2B174;letter-spacing:3px;font-weight:bold">LIFT BRANDWORKS</div><div style="padding:28px"><h1 style="font-size:28px;line-height:1.1">YOUR PERSONALISED GROWTH PLAN</h1>' +
      paragraph(
        "Hi " +
          p.firstName +
          ", here’s where I’d start with " +
          p.business +
          ".",
      ) +
      paragraph(p.objectives) +
      heading(p.title) +
      paragraph(p.why) +
      paragraph(p.phase) +
      paragraph(p.includes.join(" · ")) +
      p.notes.map(paragraph).join("") +
      heading("Indicative investment") +
      costs.map(paragraph).join("") +
      paragraph(p.disclaimer) +
      heading("Three practical next steps") +
      "<ol>" +
      p.tips.map((s) => "<li>" + escape(s) + "</li>").join("") +
      "</ol>" +
      heading("What happens next") +
      paragraph(p.next) +
      '<a style="display:inline-block;background:#D2B174;color:#252525;padding:14px;font-weight:bold" href="' +
      escape(link) +
      '">Arrange a conversation with Rob →</a>' +
      paragraph("Rob Allen\nFounder · LIFT Brandworks") +
      "</div></div></div>",
  };
  return { admin, customer };
}
export async function deliver(message: Message, key: string) {
  const env = process.env;
  if (env.RESEND_API_KEY) {
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": key,
      },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        from: env.LEAD_EMAIL_FROM || "Project Planner <onboarding@resend.dev>",
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html || undefined,
        reply_to: message.replyTo,
      }),
    });
    return result.ok;
  }
  const from = env.SMTP_FROM || env.LEAD_EMAIL_FROM;
  if (!from || !env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) return false;
  const port = Number(env.SMTP_PORT || 587);
  const smtp = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    connectionTimeout: 8000,
    socketTimeout: 15000,
  });
  const receipt = await smtp.sendMail({
    from,
    ...message,
    html: message.html || undefined,
    messageId: "<" + key + "@liftbrandworks.com>",
  });
  return receipt.accepted.length > 0;
}

// A shared REST Redis store extends transport-level protection across SMTP workers.
async function redis(...command: string[]) {
  const url = process.env.KV_REST_API_URL,
    token = process.env.KV_REST_API_TOKEN;
  const r = await fetch(url!, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(4000),
  });
  const body = await r.json();
  if (!r.ok || body.error) throw new Error("Receipt store unavailable");
  return body.result;
}
const pending = new Map<string, Promise<boolean>>(),
  accepted = new Map<string, number>();
async function once(key: string, message: Message, send: typeof deliver) {
  const now = Date.now();
  for (const [k, until] of accepted) if (now >= until) accepted.delete(k);
  if (accepted.has(key)) return true;
  if (pending.has(key)) return pending.get(key)!;
  const work = (async () => {
    const shared = !!(
      process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN
    );
    const lock = "planner:" + key;
    if (shared && !(await redis("SET", lock, "sending", "NX", "EX", "90")))
      return (await redis("GET", lock)) === "sent";
    const ok = await send(message, key);
    if (ok) accepted.set(key, Date.now() + 86400000);
    if (shared) {
      if (ok) await redis("SET", lock, "sent", "EX", "86400");
      else await redis("DEL", lock);
    }
    return ok;
  })();
  pending.set(key, work);
  try {
    return await work;
  } finally {
    pending.delete(key);
  }
}
// A returned receipt lets a partial retry skip the brief even on a cold worker.
export function receipt(data: Submission) {
  const secret = process.env.RESEND_API_KEY || process.env.SMTP_PASS;
  return secret
    ? createHmac("sha256", secret)
        .update(JSON.stringify([data.id, data.answers]))
        .digest("hex")
    : undefined;
}
export async function sendPlan(
  data: Submission,
  p: Plan,
  inbox: string,
  send = deliver,
  proof?: string,
) {
  const { admin, customer } = messages(data, p, inbox);
  const key = createHash("sha256")
    .update(JSON.stringify([data.id, data.answers]))
    .digest("hex");
  let emailSent = false,
    visitorEmailSent = false;
  try {
    emailSent =
      (!!proof && proof === receipt(data)) ||
      (await once("brief-" + key, admin, send));
    if (emailSent) visitorEmailSent = await once("plan-" + key, customer, send);
  } catch {
    /* Report only provider-confirmed deliveries. */
  }
  return { emailSent, visitorEmailSent };
}
