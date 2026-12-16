import { NextResponse } from "next/server";
import { campaignKeys } from "@/config/client-config";
import { clean, flow, valid, value } from "@/lib/flow";
import { getRecommendation } from "@/lib/recommendation";
import { sendPlan, messages, receipt } from "@/lib/mail";
import { sharedStore } from "@/lib/receipts";
import type { Submission } from "@/types/planner";

export const runtime = "nodejs";
export const maxDuration = 60;
const fail = (status: number, seconds?: number) =>
  NextResponse.json(
    { emailSent: false },
    { status, headers: seconds ? { "Retry-After": String(seconds) } : {} },
  );
export async function POST(request: Request) {
  try {
    const sandbox =
      process.env.VERCEL_ENV === "preview" ||
      (!process.env.VERCEL && process.env.PLANNER_SANDBOX === "1");
    if (!request.headers.get("content-type")?.includes("application/json"))
      return fail(400);
    const store = sandbox ? null : sharedStore();
    // Only consume the platform-supplied client address on Vercel.
    if (store) {
      const ip = process.env.VERCEL
        ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0]
        : "local";
      const wait = await store.limit("ip", ip || "unknown");
      if (wait) return fail(429, wait);
    }
    const raw = await request.text();
    if (raw.length > 32000) return fail(413);
    let input: Submission & { proof?: string };
    try {
      input = JSON.parse(raw);
    } catch {
      return fail(400);
    }
    if (
      !input?.answers ||
      typeof input.answers !== "object" ||
      typeof input.id !== "string" ||
      !/^([a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12})$/i.test(input.id)
    )
      return fail(400);
    const answers = clean(input.answers);
    if (
      !flow(answers).every((page) =>
        page.fields.every((f) => valid(f, answers)),
      )
    )
      return fail(400);
    const tracking: Record<string, string> = { source: "Growth planner" };
    for (const k of campaignKeys) {
      const v = input.tracking?.[k];
      if (typeof v === "string" && v)
        tracking[k] = v.replace(/[\n\r]/g, " ").slice(0, 300);
    }
    const data = { id: input.id.toLowerCase(), answers, tracking },
      plan = getRecommendation(answers);
    if (!store) {
      const mail = messages(data, plan, "preview@example.invalid");
      return NextResponse.json({
        sandbox: true,
        emailSent: false,
        visitorEmailSent: false,
        plan,
        id: data.id,
        preview: { admin: mail.admin.text, customer: mail.customer.html },
      });
    }
    const inbox = process.env.LEAD_EMAIL_TO;
    if (!inbox) return fail(503);
    const wait = await store.limit("email", value(answers, "email"));
    if (wait) return fail(429, wait);
    data.id = await store.bind(data);
    if (data.id === "conflict") return fail(409);
    const accepted = {
      emailSent: true,
      visitorEmailSent: false,
      plan,
      id: data.id,
      proof: receipt(data),
    };
    async function run(onAccepted?: () => void) {
      const delivery = await sendPlan(
        data,
        plan,
        inbox!,
        undefined,
        input.proof,
        store!,
        onAccepted,
      );
      return delivery.emailSent ? { ...accepted, ...delivery } : delivery;
    }
    // Report the lead as soon as the studio transport accepts it, then finish
    // the visitor copy in this request. JSON callers retain a single response.
    if (request.headers.get("accept") === "application/x-ndjson") {
      const encoder = new TextEncoder();
      return new Response(
        new ReadableStream({
          async start(controller) {
            function emit(event: unknown) {
              try {
                controller.enqueue(
                  encoder.encode(JSON.stringify(event) + "\n"),
                );
              } catch {
                /* disconnected */
              }
            }
            try {
              emit(await run(() => emit(accepted)));
            } finally {
              try {
                controller.close();
              } catch {
                /* disconnected */
              }
            }
          },
        }),
        {
          headers: {
            "Content-Type": "application/x-ndjson",
            "Cache-Control": "no-store, no-transform",
          },
        },
      );
    }
    const result = await run();
    return NextResponse.json(result, { status: result.emailSent ? 200 : 503 });
  } catch {
    return fail(503);
  }
}
