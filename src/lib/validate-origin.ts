import { NextRequest } from "next/server";

export function validateOrigin(request: NextRequest): boolean {
    // Em desenvolvimento, permitir todas as origens
    if (process.env.NODE_ENV === "development") {
        return true;
    }

    const allowedOriginsEnv = process.env.ALLOWED_ORIGINS || "http://localhost:3000";
    const allowedOrigins = allowedOriginsEnv.split(",").map((o) => o.trim());

    const origin = request.headers.get("origin");
    const referer = request.headers.get("referer");

    if (origin && allowedOrigins.includes(origin)) {
        return true;
    }

    if (referer) {
        try {
            const refererOrigin = new URL(referer).origin;
            if (allowedOrigins.includes(refererOrigin)) {
                return true;
            }
        } catch {
            return false;
        }
    }

    return false;
}
