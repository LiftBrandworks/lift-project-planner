import { NextResponse } from "next/server";
import { campaignKeys } from "@/config/client-config";
import { clean, flow, valid } from "@/lib/flow";
import { getRecommendation } from "@/lib/recommendation";
import { sendPlan, messages, receipt } from "@/lib/mail";
import type { Submission } from "@/types/planner";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const invalid = () =>
    NextResponse.json({ emailSent: false }, { status: 400 });
  if (!request.headers.get("content-type")?.includes("application/json"))
    return invalid();
  const input: Submission & { proof?: string } = await request
    .json()
    .catch(() => null);
  if (
    !input?.answers ||
    typeof input.answers !== "object" ||
    typeof input.id !== "string" ||
    !/^([a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12})$/i.test(input.id)
  )
    return invalid();
  const answers = clean(input.answers);
  if (
    !flow(answers).every((page) => page.fields.every((f) => valid(f, answers)))
  )
    return invalid();
  const tracking: Record<string, string> = { source: "Growth planner" };
  for (const k of campaignKeys) {
    const v = input.tracking?.[k];
    if (typeof v === "string" && v)
      tracking[k] = v.replace(/[\n\r]/g, " ").slice(0, 300);
  }
  const data = { id: input.id, answers, tracking },
    plan = getRecommendation(answers);
  if (
    process.env.VERCEL_ENV === "preview" ||
    (!process.env.VERCEL && process.env.PLANNER_SANDBOX === "1")
  ) {
    const mail = messages(data, plan, "preview@example.invalid");
    return NextResponse.json({
      sandbox: true,
      emailSent: false,
      visitorEmailSent: false,
      plan,
      preview: { admin: mail.admin.text, customer: mail.customer.html },
    });
  }
  const inbox = process.env.LEAD_EMAIL_TO;
  if (!inbox) return NextResponse.json({ emailSent: false }, { status: 503 });
  const result = await sendPlan(data, plan, inbox, undefined, input.proof);
  if (!result.emailSent || !result.visitorEmailSent)
    return NextResponse.json(
      { ...result, proof: result.emailSent ? receipt(data) : undefined },
      { status: 503 },
    );
  return NextResponse.json({ ...result, plan });
}
