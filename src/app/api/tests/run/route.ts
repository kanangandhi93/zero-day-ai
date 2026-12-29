import { NextResponse } from "next/server";
import { getPublicState, runLiveSuite } from "@/lib/store";

export async function POST() {
  const summary = runLiveSuite();
  return NextResponse.json({
    summary,
    state: getPublicState(),
  });
}
