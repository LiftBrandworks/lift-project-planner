import { sharedStore, isSandbox } from "@/lib/receipts";

// An acceptance that never reached a browser must not consume the grant.
// Only the first browser to acknowledge the canonical receipt may report it.
export async function POST(request: Request) {
  if (isSandbox()) return Response.json({ report: false });
  if (!request.headers.get("content-type")?.includes("application/json"))
    return Response.json({ report: false }, { status: 400 });
  const input = await request.json().catch(() => null);
  if (
    typeof input?.id !== "string" ||
    !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(input.id) ||
    typeof input.ticket !== "string" ||
    !/^[a-f0-9]{64}$/.test(input.ticket)
  )
    return Response.json({ report: false }, { status: 400 });
  try {
    const report = await sharedStore().claimConversion(input.id, input.ticket);
    return Response.json(
      { report },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ report: false }, { status: 503 });
  }
}
