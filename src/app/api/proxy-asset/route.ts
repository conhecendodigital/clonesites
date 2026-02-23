import { NextRequest, NextResponse } from "next/server";

/**
 * /api/proxy-asset?url=https://...
 * Faz proxy de assets estáticos (imagens, fontes, CSS) para resolver CORS
 * quando o HTML clonado é carregado no editor.
 */

// ─── Rate Limit para proxy (50 req/min por IP) ──────────────────────
const proxyRateMap = new Map<string, { count: number; timestamp: number }>();
const PROXY_WINDOW_MS = 60 * 1000;
const PROXY_MAX_REQUESTS = 50;

function proxyRateLimit(ip: string): boolean {
    const now = Date.now();
    const entry = proxyRateMap.get(ip);
    if (!entry || now - entry.timestamp > PROXY_WINDOW_MS) {
        proxyRateMap.set(ip, { count: 1, timestamp: now });
        return true;
    }
    if (entry.count >= PROXY_MAX_REQUESTS) return false;
    entry.count++;
    return true;
}

// Cleanup a cada 5 minutos
if (typeof setInterval !== "undefined") {
    setInterval(() => {
        const now = Date.now();
        for (const [key, value] of proxyRateMap.entries()) {
            if (now - value.timestamp > PROXY_WINDOW_MS) {
                proxyRateMap.delete(key);
            }
        }
    }, 5 * 60 * 1000);
}

// ─── Validação SSRF ─────────────────────────────────────────────────
function isPrivateUrl(urlStr: string): boolean {
    try {
        const url = new URL(urlStr);
        const hostname = url.hostname.toLowerCase();

        // Bloquear protocolos inseguros
        if (!["http:", "https:"].includes(url.protocol)) return true;

        // Bloquear localhost e IPs privados
        if (
            hostname === "localhost" ||
            hostname === "127.0.0.1" ||
            hostname === "0.0.0.0" ||
            hostname === "::1" ||
            hostname.startsWith("192.168.") ||
            hostname.startsWith("10.")
        ) {
            return true;
        }

        // 172.16.0.0 - 172.31.255.255
        if (hostname.startsWith("172.")) {
            const parts = hostname.split(".");
            const second = parseInt(parts[1], 10);
            if (second >= 16 && second <= 31) return true;
        }

        return false;
    } catch {
        return true; // URL inválida → bloqueada
    }
}

// Extensões / MIME types permitidos
const ALLOWED_EXTENSIONS = new Set([
    ".css", ".woff", ".woff2", ".ttf", ".otf", ".eot",
    ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".ico",
    ".js", ".map",
]);

const MIME_FALLBACKS: Record<string, string> = {
    ".css": "text/css",
    ".js": "application/javascript",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
    ".eot": "application/vnd.ms-fontobject",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
};

export async function GET(request: NextRequest) {
    // Rate limit
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!proxyRateLimit(ip)) {
        return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    // Pegar URL do query param
    const targetUrl = request.nextUrl.searchParams.get("url");
    if (!targetUrl) {
        return NextResponse.json({ error: "Missing 'url' parameter" }, { status: 400 });
    }

    // Validar SSRF
    if (isPrivateUrl(targetUrl)) {
        return NextResponse.json({ error: "Forbidden: private/internal URL" }, { status: 403 });
    }

    // Validar extensão (permissivo para Google Fonts e URLs sem extensão óbvia)
    const pathname = new URL(targetUrl).pathname.toLowerCase();
    const ext = pathname.includes(".") ? "." + pathname.split(".").pop() : "";
    const isKnownAsset = ALLOWED_EXTENSIONS.has(ext);
    const isGoogleFont =
        targetUrl.includes("fonts.googleapis.com") ||
        targetUrl.includes("fonts.gstatic.com");

    if (!isKnownAsset && !isGoogleFont) {
        return NextResponse.json(
            { error: "URL does not point to a supported asset type" },
            { status: 400 }
        );
    }

    try {
        // Fetch do asset no servidor (sem CORS)
        const assetResponse = await fetch(targetUrl, {
            headers: {
                "User-Agent": "Mozilla/5.0 (compatible; PageCloner/1.0)",
                "Accept": "*/*",
            },
            signal: AbortSignal.timeout(15000), // 15s timeout
        });

        if (!assetResponse.ok) {
            return NextResponse.json(
                { error: `Upstream returned ${assetResponse.status}` },
                { status: 502 }
            );
        }

        // Tamanho máximo: 20MB
        const contentLength = assetResponse.headers.get("content-length");
        if (contentLength && parseInt(contentLength, 10) > 20 * 1024 * 1024) {
            return NextResponse.json(
                { error: "Asset too large (max 20MB)" },
                { status: 413 }
            );
        }

        const body = await assetResponse.arrayBuffer();

        // Determinar Content-Type
        let contentType =
            assetResponse.headers.get("content-type") ||
            MIME_FALLBACKS[ext] ||
            "application/octet-stream";

        // Corrigir MIME type para fontes que vêm como application/octet-stream
        if (contentType === "application/octet-stream" && MIME_FALLBACKS[ext]) {
            contentType = MIME_FALLBACKS[ext];
        }

        return new NextResponse(body, {
            status: 200,
            headers: {
                "Content-Type": contentType,
                "Cache-Control": "public, max-age=86400, immutable",
                "Access-Control-Allow-Origin": "*",
                "X-Proxy-Source": "pagecloner-studio",
            },
        });
    } catch (error) {
        console.error("Proxy asset error:", error);
        const message = error instanceof Error ? error.message : "Proxy fetch failed";
        return NextResponse.json({ error: message }, { status: 502 });
    }
}
