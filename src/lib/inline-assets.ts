/**
 * Utility to fetch a webpage and produce a self-contained clone.
 *
 * Strategy for minimal size + full visual fidelity:
 * - External CSS → downloaded, processed, inlined as <style> blocks
 * - CSS @import rules → resolved recursively and inlined
 * - CSS url() for FONTS → fetched and embedded as base64 (essential for typography)
 * - CSS url() for IMAGES → converted to absolute URLs (browser fetches from origin)
 * - HTML <img> tags → src converted to absolute URLs
 * - HTML inline styles → url() converted to absolute URLs
 * - Relative URLs → all resolved to absolute
 */

const MAX_FONT_SIZE = 5 * 1024 * 1024; // 5MB per font file
const FETCH_TIMEOUT = 15000; // 15s per asset

interface CloneResult {
    html: string;
    title: string;
    assetsInlined: number;
    errors: string[];
}

async function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            signal: controller.signal,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                "Accept": "text/html,text/css,application/font-woff2,application/font-woff,font/ttf,*/*;q=0.8",
            },
        });
        return res;
    } finally {
        clearTimeout(timeout);
    }
}

function resolveUrl(base: string, relative: string): string {
    try {
        return new URL(relative, base).href;
    } catch {
        return relative;
    }
}

function isFontUrl(url: string): boolean {
    const fontExts = [".woff2", ".woff", ".ttf", ".otf", ".eot"];
    const lower = url.toLowerCase().split("?")[0];
    return fontExts.some((ext) => lower.endsWith(ext));
}

function isFontFaceContext(cssChunk: string, urlPosition: number): boolean {
    // Check if this url() is inside a @font-face block
    const before = cssChunk.substring(0, urlPosition);
    const lastFontFace = before.lastIndexOf("@font-face");
    if (lastFontFace === -1) return false;
    const afterFontFace = before.substring(lastFontFace);
    const openBraces = (afterFontFace.match(/{/g) || []).length;
    const closeBraces = (afterFontFace.match(/}/g) || []).length;
    return openBraces > closeBraces; // Still inside the @font-face block
}

async function fetchAsBase64(url: string, errors: string[]): Promise<string | null> {
    try {
        const res = await fetchWithTimeout(url);
        if (!res.ok) {
            errors.push(`Font fetch failed ${url}: ${res.status}`);
            return null;
        }

        const buffer = await res.arrayBuffer();
        if (buffer.byteLength > MAX_FONT_SIZE) {
            errors.push(`Font too large (${buffer.byteLength} bytes): ${url}`);
            return null;
        }

        const contentType = res.headers.get("content-type") || "application/octet-stream";
        const base64 = Buffer.from(buffer).toString("base64");
        return `data:${contentType.split(";")[0]};base64,${base64}`;
    } catch (err) {
        errors.push(`Font error ${url}: ${err instanceof Error ? err.message : "unknown"}`);
        return null;
    }
}

async function fetchCssText(url: string, errors: string[]): Promise<string> {
    try {
        const res = await fetchWithTimeout(url);
        if (!res.ok) {
            errors.push(`CSS fetch failed ${url}: ${res.status}`);
            return "";
        }
        return await res.text();
    } catch (err) {
        errors.push(`CSS error ${url}: ${err instanceof Error ? err.message : "unknown"}`);
        return "";
    }
}

/**
 * Process CSS: resolve @imports, inline fonts as base64, absolutize image URLs
 */
async function processCss(cssText: string, baseUrl: string, errors: string[], depth = 0): Promise<string> {
    if (depth > 3) return cssText;

    let processed = cssText;

    // 1. Resolve @import rules
    const importRegex = /@import\s+(?:url\s*\(\s*)?['"]?([^'"\)\s;]+)['"]?\s*\)?\s*;/gi;
    const imports: { match: string; url: string }[] = [];
    let importMatch;

    while ((importMatch = importRegex.exec(cssText)) !== null) {
        imports.push({ match: importMatch[0], url: resolveUrl(baseUrl, importMatch[1]) });
    }

    for (const imp of imports) {
        const importedCss = await fetchCssText(imp.url, errors);
        const processedImport = await processCss(importedCss, imp.url, errors, depth + 1);
        processed = processed.replace(imp.match, processedImport);
    }

    // 2. Process url() references
    const urlRegex = /url\(\s*['"]?((?!data:)[^'"\)]+)['"]?\s*\)/gi;
    const replacements: { match: string; replacement: string }[] = [];
    let urlMatch;

    while ((urlMatch = urlRegex.exec(processed)) !== null) {
        const rawUrl = urlMatch[1];
        const resolvedUrl = resolveUrl(baseUrl, rawUrl);
        const isFont = isFontUrl(resolvedUrl) || isFontFaceContext(processed, urlMatch.index);

        if (isFont) {
            // Inline fonts as base64 (critical for visual fidelity)
            const dataUri = await fetchAsBase64(resolvedUrl, errors);
            if (dataUri) {
                replacements.push({ match: urlMatch[0], replacement: `url("${dataUri}")` });
            } else {
                // Fallback: at least make the URL absolute
                replacements.push({ match: urlMatch[0], replacement: `url("${resolvedUrl}")` });
            }
        } else {
            // Images/other: just absolutize the URL (keeps file small)
            replacements.push({ match: urlMatch[0], replacement: `url("${resolvedUrl}")` });
        }
    }

    for (const r of replacements) {
        processed = processed.split(r.match).join(r.replacement);
    }

    return processed;
}

/**
 * Main function: fetch a URL and return a clone with inlined CSS/fonts
 */
export async function clonePageFromUrl(targetUrl: string): Promise<CloneResult> {
    const errors: string[] = [];
    let assetsInlined = 0;

    // 1. Fetch the main HTML
    const res = await fetchWithTimeout(targetUrl, 30000);
    if (!res.ok) {
        throw new Error(`Failed to fetch page: ${res.status} ${res.statusText}`);
    }

    let html = await res.text();
    const baseUrl = targetUrl;

    // 2. Extract page title
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : new URL(targetUrl).hostname;

    // 3. Find and inline external CSS <link> tags
    const linkRegex = /<link\b[^>]*rel\s*=\s*["']stylesheet["'][^>]*>/gi;
    const links: { fullTag: string; href: string }[] = [];
    let linkMatch;

    while ((linkMatch = linkRegex.exec(html)) !== null) {
        const hrefMatch = linkMatch[0].match(/href\s*=\s*["']([^"']+)["']/i);
        if (hrefMatch) {
            links.push({ fullTag: linkMatch[0], href: resolveUrl(baseUrl, hrefMatch[1]) });
        }
    }

    // Also match when href comes before rel
    const linkRegex2 = /<link\b[^>]*href\s*=\s*["'][^"']+["'][^>]*rel\s*=\s*["']stylesheet["'][^>]*>/gi;
    while ((linkMatch = linkRegex2.exec(html)) !== null) {
        const hrefMatch = linkMatch[0].match(/href\s*=\s*["']([^"']+)["']/i);
        if (hrefMatch) {
            const href = resolveUrl(baseUrl, hrefMatch[1]);
            if (!links.some((l) => l.href === href)) {
                links.push({ fullTag: linkMatch[0], href });
            }
        }
    }

    for (const link of links) {
        const cssText = await fetchCssText(link.href, errors);
        if (cssText) {
            const processedCss = await processCss(cssText, link.href, errors);
            html = html.replace(link.fullTag, `<style>/* Inlined from: ${new URL(link.href).pathname} */\n${processedCss}\n</style>`);
            assetsInlined++;
        }
    }

    // 4. Process existing <style> blocks (@imports, url() references)
    const styleRegex = /<style[^>]*>([\s\S]*?)<\/style>/gi;
    let styleMatch;
    const styleReplacements: { original: string; processed: string }[] = [];

    while ((styleMatch = styleRegex.exec(html)) !== null) {
        const originalBlock = styleMatch[0];
        const cssContent = styleMatch[1];
        const processedCss = await processCss(cssContent, baseUrl, errors);
        if (processedCss !== cssContent) {
            styleReplacements.push({
                original: originalBlock,
                processed: originalBlock.replace(cssContent, processedCss),
            });
            assetsInlined++;
        }
    }

    for (const rep of styleReplacements) {
        html = html.replace(rep.original, rep.processed);
    }

    // 5. Convert all relative URLs to absolute (images, links, sources, videos, etc.)
    html = html.replace(
        /(href|src|srcset|poster|action)\s*=\s*["']((?!data:|javascript:|#|mailto:|tel:)[^"']+)["']/gi,
        (_match, attr, url) => {
            // Handle srcset (can contain multiple URLs with sizes)
            if (attr.toLowerCase() === "srcset") {
                const absoluteSrcset = url
                    .split(",")
                    .map((entry: string) => {
                        const parts = entry.trim().split(/\s+/);
                        parts[0] = resolveUrl(baseUrl, parts[0]);
                        return parts.join(" ");
                    })
                    .join(", ");
                return `${attr}="${absoluteSrcset}"`;
            }
            const absolute = resolveUrl(baseUrl, url);
            return `${attr}="${absolute}"`;
        }
    );

    // 6. Convert inline style url() to absolute
    html = html.replace(
        /style\s*=\s*["']([^"']*url\([^)]+\)[^"']*)["']/gi,
        (fullMatch, styleContent: string) => {
            const processed = styleContent.replace(
                /url\(\s*['"]?((?!data:)[^'"\)]+)['"]?\s*\)/gi,
                (_m: string, imgUrl: string) => {
                    return `url("${resolveUrl(baseUrl, imgUrl)}")`;
                }
            );
            return fullMatch.replace(styleContent, processed);
        }
    );

    return { html, title, assetsInlined, errors };
}
