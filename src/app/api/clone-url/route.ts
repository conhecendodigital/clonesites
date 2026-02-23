import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { rateLimit } from "@/lib/rate-limit";
import { validateOrigin } from "@/lib/validate-origin";
import { getSupabaseServer } from "@/lib/supabase-server";
import { cloneWithPuppeteer } from "@/lib/puppeteer-clone";
import { rewriteAssetUrls } from "@/lib/rewrite-assets";
import { extractCssFromHtml } from "@/lib/extract-css";

const MAX_RESULT_SIZE = 50 * 1024 * 1024; // 50MB max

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
        const { url } = body;

        if (!url || typeof url !== "string") {
            return NextResponse.json({ error: "URL is required" }, { status: 400 });
        }

        // Basic URL validation
        let parsedUrl: URL;
        try {
            parsedUrl = new URL(url);
            if (!["http:", "https:"].includes(parsedUrl.protocol)) {
                throw new Error("Invalid protocol");
            }
        } catch {
            return NextResponse.json({ error: "Invalid URL. Use http:// or https://" }, { status: 400 });
        }

        // Block localhost/internal IPs (SSRF prevention)
        const hostname = parsedUrl.hostname.toLowerCase();
        if (
            hostname === "localhost" ||
            hostname === "127.0.0.1" ||
            hostname === "0.0.0.0" ||
            hostname.startsWith("192.168.") ||
            hostname.startsWith("10.") ||
            hostname.startsWith("172.") ||
            hostname === "::1"
        ) {
            return NextResponse.json({ error: "Internal URLs are not allowed" }, { status: 400 });
        }

        // Clone the page using Puppeteer (headless Chrome)
        const cloneResult = await cloneWithPuppeteer(url);

        // Reescrever URLs de assets para proxy local (resolve CORS)
        const rewrittenHtml = rewriteAssetUrls(cloneResult.html, url);

        // Separar CSS do HTML para o GrapesJS receber separado
        const { htmlWithoutStyles, extractedCss } = extractCssFromHtml(rewrittenHtml);

        // Check size
        const totalSize = Buffer.byteLength(htmlWithoutStyles, "utf-8") + Buffer.byteLength(extractedCss, "utf-8");
        if (totalSize > MAX_RESULT_SIZE) {
            return NextResponse.json(
                { error: `Página clonada muito grande (max 50MB).` },
                { status: 413 }
            );
        }

        // Generate page ID and upload
        const pageId = uuidv4();
        const storagePath = `pages/${pageId}/index.html`;
        const cssPath = `pages/${pageId}/styles.css`;
        const pageName = cloneResult.title || parsedUrl.hostname;

        const supabase = getSupabaseServer();
        const bucketName = process.env.STORAGE_BUCKET_NAME || "pages-storage";

        // Upload HTML (sem <style> tags)
        const { error: uploadError } = await supabase.storage
            .from(bucketName)
            .upload(storagePath, htmlWithoutStyles, {
                contentType: "text/html",
                upsert: false,
            });

        if (uploadError) {
            console.error("Storage upload error:", uploadError);
            return NextResponse.json({ error: "Failed to save cloned page" }, { status: 500 });
        }

        // Upload CSS separado
        if (extractedCss) {
            const { error: cssUploadError } = await supabase.storage
                .from(bucketName)
                .upload(cssPath, extractedCss, {
                    contentType: "text/css",
                    upsert: false,
                });

            if (cssUploadError) {
                console.error("CSS upload error:", cssUploadError);
                // Limpar HTML já uploaded
                await supabase.storage.from(bucketName).remove([storagePath]);
                return NextResponse.json({ error: "Failed to save CSS" }, { status: 500 });
            }
        }

        // Insert metadata (com css_path)
        const { error: dbError } = await supabase.from("pages").insert({
            id: pageId,
            name: pageName,
            storage_path: storagePath,
            css_path: extractedCss ? cssPath : null,
        });

        if (dbError) {
            console.error("Database insert error:", dbError);
            await supabase.storage.from(bucketName).remove([storagePath]);
            if (extractedCss) {
                await supabase.storage.from(bucketName).remove([cssPath]);
            }
            return NextResponse.json({ error: "Failed to save page metadata" }, { status: 500 });
        }

        return NextResponse.json({
            pageId,
            title: pageName,
            assetsInlined: cloneResult.assetsCount,
            warnings: cloneResult.errors.length > 0 ? cloneResult.errors.slice(0, 5) : undefined,
        }, { status: 201 });

    } catch (error) {
        console.error("Clone URL error:", error);
        const message = error instanceof Error ? error.message : "Internal server error";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
