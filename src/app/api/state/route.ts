import { NextResponse } from "next/server";
import { getPublicState, resetState } from "@/lib/store";

export async function GET() {
  return NextResponse.json(getPublicState());
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (body?.action === "reset") {
    return NextResponse.json(resetState());
  }
  return NextResponse.json(getPublicState());
}
