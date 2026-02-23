import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { validateOrigin } from "@/lib/validate-origin";
import { getSupabaseServer } from "@/lib/supabase-server";

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ pageId: string }> }
) {
    const { pageId } = await params;

    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!rateLimit(ip).success) {
        return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    if (!validateOrigin(request)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const supabase = getSupabaseServer();

        const { data: page, error: dbError } = await supabase
            .from("pages")
            .select("storage_path, name")
            .eq("id", pageId)
            .single();

        if (dbError || !page) {
            return NextResponse.json({ error: "Page not found" }, { status: 404 });
        }

        const bucketName = process.env.STORAGE_BUCKET_NAME || "pages-storage";

        const { data: fileData, error: storageError } = await supabase.storage
            .from(bucketName)
            .download(page.storage_path);

        if (storageError || !fileData) {
            console.error("Storage download error:", storageError);
            return NextResponse.json({ error: "Failed to retrieve page" }, { status: 500 });
        }

        const html = await fileData.text();

        return NextResponse.json({ html, name: page.name });
    } catch (error) {
        console.error("Get page error:", error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}
