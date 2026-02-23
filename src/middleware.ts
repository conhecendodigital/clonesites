import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
    // Only intercept API routes
    if (!request.nextUrl.pathname.startsWith("/api")) {
        return NextResponse.next();
    }

    const allowedOriginsEnv = process.env.ALLOWED_ORIGINS || "http://localhost:3000";
    const allowedOrigins = allowedOriginsEnv.split(",").map((o) => o.trim());

    const origin = request.headers.get("origin");
    const referer = request.headers.get("referer");

    let isAllowed = false;

    if (origin && allowedOrigins.includes(origin)) {
        isAllowed = true;
    } else if (referer) {
        try {
            const refererOrigin = new URL(referer).origin;
            if (allowedOrigins.includes(refererOrigin)) {
                isAllowed = true;
            }
        } catch {
            // Invalid referer URL
        }
    } else if (process.env.NODE_ENV === "development" && !origin && !referer) {
        // Allow no-origin requests in dev (Postman, curl, etc.)
        isAllowed = true;
    }

    if (!isAllowed) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.next();
}

export const config = {
    matcher: "/api/:path*",
};
