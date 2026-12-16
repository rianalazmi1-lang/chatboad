import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/access-control";
import { getDeploymentScope } from "@/lib/config";

export const runtime = "nodejs";

export async function GET() {
  const session = await getServerSession();
  return NextResponse.json({
    ...session,
    deploymentScope: getDeploymentScope(),
  });
}
