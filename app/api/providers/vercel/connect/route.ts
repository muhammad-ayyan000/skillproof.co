import { NextResponse, type NextRequest } from "next/server";
import { connectVercelUrlAction } from "@/lib/actions/connected-accounts";

export const dynamic = "force-dynamic";

/**
 * POST /api/providers/vercel/connect
 *
 * Receives { "url": "https://your-project.vercel.app" }, performs server-side URL validation,
 * SSRF verification, and persists Vercel deployment evidence.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const url = body?.url;

    if (!url || typeof url !== "string") {
      return NextResponse.json(
        { error: "Please provide a valid Vercel project URL." },
        { status: 400 }
      );
    }

    const result = await connectVercelUrlAction(url);

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, data: result.data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
