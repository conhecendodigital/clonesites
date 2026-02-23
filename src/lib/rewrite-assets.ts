/**
 * rewrite-assets.ts
 * Reescreve URLs de assets estáticos no HTML clonado para passar pelo proxy local.
 * Isso resolve CORS ao carregar fontes, imagens e CSS de domínios externos.
 */

// Extensões de assets estáticos que devem ser proxiadas
const ASSET_EXTENSIONS = new Set([
    ".css", ".woff", ".woff2", ".ttf", ".otf", ".eot",
    ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".ico",
    ".js",
]);

/**
 * Verifica se uma URL aponta para um asset estático pela extensão.
 */
function isAssetUrl(urlStr: string): boolean {
    try {
        const url = new URL(urlStr);
        const pathname = url.pathname.toLowerCase();
        // Checa se termina com alguma extensão de asset
        return Array.from(ASSET_EXTENSIONS).some((ext) => pathname.endsWith(ext));
    } catch {
        // Se não é URL válida, tenta checar apenas a string
        const lower = urlStr.toLowerCase().split("?")[0].split("#")[0];
        return Array.from(ASSET_EXTENSIONS).some((ext) => lower.endsWith(ext));
    }
}

/**
 * Converte uma URL relativa em absoluta usando a URL base da página.
 */
function toAbsolute(href: string, baseUrl: string): string {
    try {
        return new URL(href, baseUrl).href;
    } catch {
        return href;
    }
}

/**
 * Gera a URL do proxy para um asset.
 */
function proxyUrl(absoluteUrl: string): string {
    return `/api/proxy-asset?url=${encodeURIComponent(absoluteUrl)}`;
}

/**
 * Reescreve todas as URLs de assets estáticos no HTML clonado para
 * passar pelo proxy local, resolvendo problemas de CORS.
 *
 * @param html - HTML bruto clonado
 * @param baseUrl - URL original da página (para resolver URLs relativas)
 * @returns HTML com URLs de assets reescritas
 */
export function rewriteAssetUrls(html: string, baseUrl: string): string {
    let result = html;

    // ─── 1. REESCREVER src="..." e srcset="..." ──────────────────────
    // Pega src de <img>, <script>, <source>, <video>, <audio>, <link> etc.
    // NÃO pega <a href="..."> (esses são links de navegação)
    result = result.replace(
        /(<(?:img|script|source|video|audio|embed|input)\s[^>]*?)src\s*=\s*["']([^"']+)["']/gi,
        (fullMatch: string, prefix: string, srcValue: string) => {
            const absolute = toAbsolute(srcValue, baseUrl);
            if (isAssetUrl(absolute)) {
                return `${prefix}src="${proxyUrl(absolute)}"`;
            }
            return fullMatch;
        }
    );

    // ─── 2. REESCREVER href="..." em <link> (CSS e fontes) ───────────
    // Apenas <link>, não <a>
    result = result.replace(
        /(<link\s[^>]*?)href\s*=\s*["']([^"']+)["']/gi,
        (fullMatch: string, prefix: string, hrefValue: string) => {
            const absolute = toAbsolute(hrefValue, baseUrl);
            if (isAssetUrl(absolute)) {
                return `${prefix}href="${proxyUrl(absolute)}"`;
            }
            return fullMatch;
        }
    );

    // ─── 3. REESCREVER url(...) DENTRO de tags <style> ───────────────
    // Isso cobre background-image, @font-face src, @import, etc.
    result = result.replace(
        /(<style[^>]*>)([\s\S]*?)(<\/style>)/gi,
        (_match: string, openTag: string, cssContent: string, closeTag: string) => {
            const rewrittenCss = rewriteCssUrls(cssContent, baseUrl);
            return `${openTag}${rewrittenCss}${closeTag}`;
        }
    );

    // ─── 4. REESCREVER url(...) em atributos style="..." inline ──────
    result = result.replace(
        /style\s*=\s*["']([^"']*url\s*\([^)]+\)[^"']*)["']/gi,
        (fullMatch: string, styleValue: string) => {
            const rewritten = rewriteCssUrls(styleValue, baseUrl);
            if (rewritten !== styleValue) {
                return `style="${rewritten}"`;
            }
            return fullMatch;
        }
    );

    return result;
}

/**
 * Reescreve url(...) dentro de CSS (string de CSS, não HTML).
 */
function rewriteCssUrls(css: string, baseUrl: string): string {
    return css.replace(
        /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi,
        (fullMatch: string, urlValue: string) => {
            const trimmed = urlValue.trim();
            // Ignorar data URIs e fragmentos
            if (trimmed.startsWith("data:") || trimmed.startsWith("#")) {
                return fullMatch;
            }
            const absolute = toAbsolute(trimmed, baseUrl);
            if (isAssetUrl(absolute) || isFontOrCssUrl(trimmed)) {
                return `url('${proxyUrl(absolute)}')`;
            }
            return fullMatch;
        }
    );
}

/**
 * Verifica se a URL parece ser de fonte ou CSS mesmo sem extensão óbvia
 * (ex: Google Fonts usa URLs sem extensão).
 */
function isFontOrCssUrl(urlStr: string): boolean {
    const lower = urlStr.toLowerCase();
    return (
        lower.includes("fonts.googleapis.com") ||
        lower.includes("fonts.gstatic.com") ||
        lower.includes("font") ||
        lower.includes(".css")
    );
}
