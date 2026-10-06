import { NextResponse, type NextRequest } from "next/server";
import { connectBehanceUrlAction } from "@/lib/actions/connected-accounts";

export const dynamic = "force-dynamic";

/**
 * POST /api/providers/behance/connect
 *
 * Receives { "url": "https://www.behance.net/username" }, performs server-side URL validation,
 * SSRF verification, and persists Behance public URL evidence.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const url = body?.url;

    if (!url || typeof url !== "string") {
      return NextResponse.json(
        { error: "Please enter a valid Behance profile or project URL." },
        { status: 400 }
      );
    }

    const result = await connectBehanceUrlAction(url);

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, data: result.data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
