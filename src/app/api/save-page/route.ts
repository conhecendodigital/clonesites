import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { validateOrigin } from "@/lib/validate-origin";
import { getSupabaseServer } from "@/lib/supabase-server";
import { sanitizeHtml } from "@/lib/sanitize-html";

export async function POST(request: NextRequest) {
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
        const body = await request.json();
        const { pageId, html } = body;

        if (!pageId || !html) {
            return NextResponse.json({ error: "pageId and html are required" }, { status: 400 });
        }

        const supabase = getSupabaseServer();

        // Verify page exists
        const { data: page, error: dbError } = await supabase
            .from("pages")
            .select("storage_path")
            .eq("id", pageId)
            .single();

        if (dbError || !page) {
            return NextResponse.json({ error: "Page not found" }, { status: 404 });
        }

        // Re-sanitize HTML before saving
        const sanitizedHtml = sanitizeHtml(html);

        // Overwrite file in Storage
        const bucketName = process.env.STORAGE_BUCKET_NAME || "pages-storage";
        const { error: uploadError } = await supabase.storage
            .from(bucketName)
            .update(page.storage_path, sanitizedHtml, {
                contentType: "text/html",
                upsert: true,
            });

        if (uploadError) {
            console.error("Storage update error:", uploadError);
            return NextResponse.json({ error: "Failed to save page" }, { status: 500 });
        }

        // Update timestamp
        const { error: updateError } = await supabase
            .from("pages")
            .update({ updated_at: new Date().toISOString() })
            .eq("id", pageId);

        if (updateError) {
            console.error("Database update error:", updateError);
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Save page error:", error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}
