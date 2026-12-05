import { NextResponse } from "next/server";
import { livenessReport } from "@/server/ops/health";

export function GET() {
  return NextResponse.json(livenessReport(), {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
