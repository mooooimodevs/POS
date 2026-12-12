import { NextResponse } from "next/server";
import { estimateLeak, validateLeakInput } from "@/features/landing/lib/leakEstimate";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body harus JSON." }, { status: 400 });
  }
  const parsed = validateLeakInput(body);
  if (!parsed.ok) return NextResponse.json({ error: "Input tidak valid.", fields: parsed.errors }, { status: 400 });
  return NextResponse.json(estimateLeak(parsed.value), { headers: { "Cache-Control": "no-store" } });
}
