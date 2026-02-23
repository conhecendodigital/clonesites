import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { validateOrigin } from "@/lib/validate-origin";
import { getSupabaseServer } from "@/lib/supabase-server";

export async function GET(request: NextRequest) {
    // Rate limiting
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!rateLimit(ip).success) {
        return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    // Origin validation
    if (!validateOrigin(request)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const supabase = getSupabaseServer();

        const { data: pages, error } = await supabase
            .from("pages")
            .select("id, name, created_at, updated_at")
            .order("created_at", { ascending: false });

        if (error) {
            console.error("List pages error:", error);
            return NextResponse.json({ error: "Failed to list pages" }, { status: 500 });
        }

        return NextResponse.json({ pages: pages || [] });
    } catch (error) {
        console.error("List pages error:", error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}
