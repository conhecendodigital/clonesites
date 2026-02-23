/**
 * Server-side HTML sanitization for cloned pages.
 * Strips: <script>, <iframe>, on* event handlers, external stylesheets.
 * Keeps: inline styles, internal <style> blocks.
 */
export function sanitizeHtml(html: string): string {
    let sanitized = html;

    // Remove <script> tags and their content
    sanitized = sanitized.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "");

    // Remove <iframe> tags
    sanitized = sanitized.replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, "");

    // Remove on* event handlers (onclick, onload, onerror, etc.)
    sanitized = sanitized.replace(/\s+on\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

    // Remove javascript: URLs in href/src attributes
    sanitized = sanitized.replace(
        /(href|src)\s*=\s*(?:"javascript:[^"]*"|'javascript:[^']*')/gi,
        '$1=""'
    );

    // Remove <link rel="stylesheet"> pointing to external domains
    // Keep internal/relative stylesheets
    sanitized = sanitized.replace(
        /<link\b[^>]*rel\s*=\s*["']stylesheet["'][^>]*href\s*=\s*["'](https?:\/\/[^"']+)["'][^>]*\/?>/gi,
        "<!-- external stylesheet removed -->"
    );
    // Also match when href comes before rel
    sanitized = sanitized.replace(
        /<link\b[^>]*href\s*=\s*["'](https?:\/\/[^"']+)["'][^>]*rel\s*=\s*["']stylesheet["'][^>]*\/?>/gi,
        "<!-- external stylesheet removed -->"
    );

    // Remove <meta http-equiv="refresh">
    sanitized = sanitized.replace(/<meta\b[^>]*http-equiv\s*=\s*["']refresh["'][^>]*\/?>/gi, "");

    // Remove <object>, <embed>, <applet> tags
    sanitized = sanitized.replace(/<(object|embed|applet)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
    sanitized = sanitized.replace(/<(object|embed|applet)\b[^>]*\/?>/gi, "");

    return sanitized;
}
