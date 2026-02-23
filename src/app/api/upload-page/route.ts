import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { rateLimit } from "@/lib/rate-limit";
import { validateOrigin } from "@/lib/validate-origin";
import { getSupabaseServer } from "@/lib/supabase-server";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { extractCssFromHtml } from "@/lib/extract-css";

const MAX_FILE_SIZE = (parseInt(process.env.MAX_FILE_SIZE_MB || "5", 10)) * 1024 * 1024;

// Extensões de assets estáticos que devem passar pelo proxy
const ASSET_EXTENSIONS = /\.(css|woff|woff2|ttf|otf|eot|png|jpg|jpeg|gif|svg|webp|ico|js)(\?[^"']*)?$/i;

// IPs e hosts privados — nunca fazer proxy
const PRIVATE_HOSTS = /^(localhost|127\.|0\.0\.0\.0|192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/;

/**
 * Reescreve todas as URLs de assets externos para passar pelo /api/proxy-asset
 * Isso resolve o bloqueio de CORS para fontes, imagens e CSS externos
 */
function rewriteAssetUrls(html: string): string {
    const patterns = [
        { regex: /\bsrc=["'](https?:\/\/[^"']+)["']/gi, attr: "src" },
        { regex: /\bhref=["'](https?:\/\/[^"']+\.css[^"']*)["']/gi, attr: "href" },
        { regex: /url\(["']?(https?:\/\/[^"')]+)["']?\)/gi, attr: "url" },
    ];

    let result = html;

    patterns.forEach(({ regex, attr }) => {
        result = result.replace(regex, (match, url) => {
            if (!ASSET_EXTENSIONS.test(url)) return match;

            try {
                const { hostname } = new URL(url);
                if (PRIVATE_HOSTS.test(hostname)) return match;
            } catch {
                return match;
            }

            const proxyUrl = `/api/proxy-asset?url=${encodeURIComponent(url)}`;

            if (attr === "src") return match.replace(url, proxyUrl);
            if (attr === "href") return match.replace(url, proxyUrl);
            if (attr === "url") return `url('${proxyUrl}')`;
            return match;
        });
    });

    return result;
}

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
        const formData = await request.formData();
        const file = formData.get("file") as File | null;
        const customName = formData.get("name") as string | null;

        if (!file) {
            return NextResponse.json({ error: "No file provided" }, { status: 400 });
        }

        if (file.size > MAX_FILE_SIZE) {
            return NextResponse.json(
                { error: `Arquivo muito grande. Máximo: ${process.env.MAX_FILE_SIZE_MB || 5}MB` },
                { status: 413 }
            );
        }

        if (!file.name.endsWith(".html") && !file.name.endsWith(".htm")) {
            return NextResponse.json({ error: "Apenas arquivos HTML são aceitos" }, { status: 400 });
        }

        // 1. Ler HTML bruto
        const rawHtml = await file.text();

        // 2. Sanitizar (remove scripts maliciosos)
        const sanitizedHtml = sanitizeHtml(rawHtml);

        // 3. Reescrever URLs de assets para passar pelo proxy (resolve CORS)
        const processedHtml = rewriteAssetUrls(sanitizedHtml);

        // 4. Separar CSS do HTML para o GrapesJS receber separado
        const { htmlWithoutStyles, extractedCss } = extractCssFromHtml(processedHtml);

        // Gerar ID e path
        const pageId = uuidv4();
        const storagePath = `pages/${pageId}/index.html`;
        const cssPath = `pages/${pageId}/styles.css`;
        const pageName = customName || file.name.replace(/\.(html|htm)$/i, "");

        const supabase = getSupabaseServer();
        const bucketName = process.env.STORAGE_BUCKET_NAME || "pages-storage";

        // Upload do HTML (sem <style> tags)
        const { error: uploadError } = await supabase.storage
            .from(bucketName)
            .upload(storagePath, htmlWithoutStyles, {
                contentType: "text/html",
                upsert: false,
            });

        if (uploadError) {
            console.error("Storage upload error:", uploadError);
            return NextResponse.json({ error: "Falha ao fazer upload" }, { status: 500 });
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
                await supabase.storage.from(bucketName).remove([storagePath]);
                return NextResponse.json({ error: "Falha ao salvar CSS" }, { status: 500 });
            }
        }

        // Salvar metadados (com css_path)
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
            return NextResponse.json({ error: "Falha ao salvar metadados" }, { status: 500 });
        }

        return NextResponse.json({ pageId }, { status: 201 });
    } catch (error) {
        console.error("Upload error:", error);
        return NextResponse.json({ error: "Erro interno" }, { status: 500 });
    }
}
