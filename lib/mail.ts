import { createHmac } from "node:crypto";
import { sharedStore, type Store } from "./receipts";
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
    "Plan reference · " + id,
    p.summary,
    "Main objective · " + p.objective,
    p.objectives,
    p.context,
    "Selected services",
    ...p.names,
    p.title,
    p.why,
    p.host,
    p.prioritiesTitle,
    ...p.priorities,
    ...p.constraints,
    ...(p.includes.length ? [p.includesTitle, ...p.includes] : []),
    ...(p.scope.length ? ["To scope separately", ...p.scope] : []),
    ...(p.management.length ? [p.supportScope, ...p.management] : []),
    ...p.notes,
    "Indicative investment",
    ...costs,
    p.disclaimer,
    "Implementation sequence",
    ...p.tips.map((s, i) => i + 1 + ". " + s),
  ].filter(Boolean);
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
      ...(p.approvals.length
        ? ["COMMERCIAL APPROVAL REQUIRED", ...p.approvals]
        : []),
      "SOURCE",
      ...Object.entries(tracking).map(([k, v]) => k + " — " + v),
      "SUGGESTED FOLLOW-UP",
      p.followUp,
    ].join("\n\n"),
  };
  const link = conversation(id);
  const heading = (s: string) =>
    '<h2 style="font-size:16px;text-transform:uppercase;border-top:2px solid #DFB95C;padding-top:18px;margin-top:28px">' +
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
      '<div style="background:#f4f3ef;padding:16px"><div style="margin:auto;max-width:600px;background:white;font:16px/1.55 Arial,sans-serif;color:#252525"><div style="padding:28px;background:#252525;color:#DFB95C;letter-spacing:3px;font-weight:bold">LIFT BRANDWORKS</div><div style="padding:28px"><h1 style="font-size:28px;line-height:1.1">YOUR PERSONALISED GROWTH PLAN</h1>' +
      paragraph("Hi " + p.firstName + ", here’s our recommendation.") +
      paragraph(p.summary) +
      paragraph("Plan reference · " + id) +
      heading("Main objective") +
      paragraph(p.objective) +
      paragraph(p.objectives) +
      paragraph(p.context) +
      heading("Selected services") +
      paragraph(p.names.join(" · ")) +
      heading(p.title) +
      paragraph(p.why) +
      paragraph(p.host) +
      heading(p.prioritiesTitle) +
      "<ol>" +
      p.priorities.map((x) => "<li>" + escape(x) + "</li>").join("") +
      "</ol>" +
      p.constraints.map(paragraph).join("") +
      (p.includes.length ? heading(p.includesTitle) : "") +
      paragraph(p.includes.join(" · ")) +
      (p.scope.length
        ? heading("To scope separately") + paragraph(p.scope.join(" · "))
        : "") +
      (p.management.length
        ? heading(p.supportScope) + paragraph(p.management.join(" · "))
        : "") +
      p.notes.map(paragraph).join("") +
      heading("Indicative investment") +
      costs.map(paragraph).join("") +
      paragraph(p.disclaimer) +
      heading("Implementation sequence") +
      "<ol>" +
      p.tips.map((s) => "<li>" + escape(s) + "</li>").join("") +
      "</ol>" +
      heading("What happens next") +
      paragraph(p.next) +
      '<a style="display:inline-block;background:#DFB95C;color:#252525;padding:14px;font-weight:bold" href="' +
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
  try {
    const receipt = await smtp.sendMail({
      from,
      ...message,
      html: message.html || undefined,
      messageId: "<" + key + "@liftbrandworks.com>",
    });
    return receipt.accepted.length > 0;
  } catch (error) {
    // SMTP negative replies are definitive. A disconnect after DATA is not.
    const code = (error as { responseCode?: number }).responseCode;
    if (code && code >= 400 && code < 600) return false;
    throw error;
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
  store: Pick<Store, "once"> = sharedStore(),
  onAccepted?: () => void,
) {
  const { admin, customer } = messages(data, p, inbox);
  const key = data.id,
    idempotent = !!process.env.RESEND_API_KEY;
  let emailSent = false,
    visitorEmailSent = false;
  try {
    emailSent =
      (!!proof && proof === receipt(data)) ||
      (await store.once(
        "brief-" + key,
        () => send(admin, "brief-" + key),
        idempotent,
      ));
    if (emailSent) {
      onAccepted?.();
      visitorEmailSent = await store.once(
        "plan-" + key,
        () => send(customer, "plan-" + key),
        idempotent,
      );
    }
  } catch {
    /* Report only accepted deliveries. A lost acknowledgement retains the lease. */
  }
  return { emailSent, visitorEmailSent };
}
