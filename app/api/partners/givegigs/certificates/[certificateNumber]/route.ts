import { NextRequest, NextResponse } from "next/server";
import { authenticatePartnerRequest } from "@/lib/givegigs/auth";
import { checkPartnerRateLimit } from "@/lib/givegigs/rate-limit";
import { getGiveGigsCertificate } from "@/lib/givegigs/certificate-service";

const CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

export async function GET(
  request: NextRequest,
  { params }: { params: { certificateNumber: string } }
) {
  // 1. Authenticate partner request via X-GiveGigs-API-Key header
  const authResult = await authenticatePartnerRequest(request);
  if (!authResult.authenticated) {
    return NextResponse.json(
      { error: "Unauthorized", message: "Invalid or missing API key." },
      { status: 401, headers: CACHE_HEADERS }
    );
  }

  // 2. Enforce key-specific rate limit (100 req/min)
  const rateLimit = await checkPartnerRateLimit(authResult.keyHash);
  if (!rateLimit.allowed) {
    if (rateLimit.serviceUnavailable) {
      return NextResponse.json(
        {
          error: "Service Unavailable",
          message: "Rate limiting service is temporarily unavailable.",
        },
        { status: 503, headers: CACHE_HEADERS }
      );
    }
    return NextResponse.json(
      {
        error: "Too Many Requests",
        message: "Rate limit exceeded. Maximum 100 requests per fixed UTC-minute window.",
      },
      {
        status: 429,
        headers: {
          ...CACHE_HEADERS,
          "Retry-After": String(rateLimit.resetInSeconds),
          "X-RateLimit-Limit": String(rateLimit.limit),
          "X-RateLimit-Remaining": String(rateLimit.remaining),
          "X-RateLimit-Reset": String(rateLimit.resetInSeconds),
        },
      }
    );
  }

  // 3. Validate certificate number input parameter
  const rawCertNumber = params?.certificateNumber;
  if (!rawCertNumber || typeof rawCertNumber !== "string" || !rawCertNumber.trim()) {
    return NextResponse.json(
      { error: "Bad Request", message: "Invalid certificate number parameter." },
      { status: 400, headers: CACHE_HEADERS }
    );
  }

  // 4. Retrieve certificate (enforces is_valid AND worker is_public + givegigs_opt_in)
  const certResult = await getGiveGigsCertificate(rawCertNumber);

  if (certResult.notFound) {
    return NextResponse.json(
      {
        error: "Not Found",
        message: "Certificate not found or unavailable.",
      },
      { status: 404, headers: CACHE_HEADERS }
    );
  }

  if (!certResult.success || !certResult.certificate) {
    return NextResponse.json(
      {
        error: "Internal Server Error",
        message: "An unexpected error occurred while retrieving certificate.",
      },
      { status: 500, headers: CACHE_HEADERS }
    );
  }

  // 5. Success 200 response with rate limit headers
  return NextResponse.json(
    {
      success: true,
      certificate: certResult.certificate,
    },
    {
      status: 200,
      headers: {
        ...CACHE_HEADERS,
        "X-RateLimit-Limit": String(rateLimit.limit),
        "X-RateLimit-Remaining": String(rateLimit.remaining),
        "X-RateLimit-Reset": String(rateLimit.resetInSeconds),
      },
    }
  );
}
