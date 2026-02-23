/**
 * Full-fidelity page cloning using Puppeteer (headless Chrome).
 *
 * Strategy (hybrid):
 * 1. Render page in real Chrome
 * 2. Scroll to trigger lazy loading
 * 3. Collect ALL CSS rules → single <style> block (preserves ::before, ::after, hover, media queries)
 * 4. Images, links, videos → absolute URLs
 * 5. Remove scripts, iframes, event handlers
 *
 * GrapesJS editability works because:
 *   - GrapesJS style edits create inline styles → highest CSS specificity
 *   - Inline styles ALWAYS override <style> block rules
 *   - Trait panel shows href, src etc. for direct editing
 */

import puppeteer from "puppeteer";

const PAGE_TIMEOUT = 30000;

interface PuppeteerCloneResult {
    html: string;
    title: string;
    assetsCount: number;
    errors: string[];
}

export async function cloneWithPuppeteer(targetUrl: string): Promise<PuppeteerCloneResult> {
    const errors: string[] = [];
    let browser;

    try {
        browser = await puppeteer.launch({
            headless: true,
            args: [
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-dev-shm-usage",
                "--disable-gpu",
            ],
        });

        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });
        await page.setUserAgent(
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        );

        // Navigate — use domcontentloaded (networkidle2 hangs on tracking pixels)
        await page.goto(targetUrl, {
            waitUntil: "domcontentloaded",
            timeout: PAGE_TIMEOUT,
        });

        // Wait for CSS/fonts/images to load
        await new Promise((resolve) => setTimeout(resolve, 5000));

        // Scroll to trigger lazy loading
        await page.evaluate(async () => {
            const scrollHeight = document.body.scrollHeight;
            for (let i = 0; i < scrollHeight; i += 500) {
                window.scrollTo(0, i);
                await new Promise((r) => setTimeout(r, 150));
            }
            window.scrollTo(0, 0);
            await new Promise((r) => setTimeout(r, 500));
        });

        // Extra wait after scrolling
        await new Promise((resolve) => setTimeout(resolve, 2000));

        const title = await page.title();

        // Extract complete HTML with all CSS inlined as <style> blocks
        const result = await page.evaluate((baseUrl: string) => {
            let assetsCount = 0;
            const errors: string[] = [];

            function toAbsolute(url: string): string {
                try { return new URL(url, baseUrl).href; } catch { return url; }
            }

            // ── 1. Collect ALL CSS rules from all stylesheets ──
            const allCssRules: string[] = [];

            for (const sheet of Array.from(document.styleSheets)) {
                try {
                    const rules = Array.from(sheet.cssRules || []);
                    for (const rule of rules) {
                        let ruleText = rule.cssText;

                        // Fix relative URLs in CSS to absolute
                        ruleText = ruleText.replace(
                            /url\(\s*['"]?((?!data:)[^'"\)]+)['"]?\s*\)/gi,
                            (_match: string, url: string) => {
                                const sheetBase = sheet.href || baseUrl;
                                try {
                                    return `url("${new URL(url, sheetBase).href}")`;
                                } catch {
                                    return `url("${url}")`;
                                }
                            }
                        );

                        allCssRules.push(ruleText);
                    }
                    assetsCount++;
                } catch (e) {
                    // Cross-origin stylesheets — fetch via link tag
                    if (sheet.href) {
                        errors.push(`Cross-origin CSS: ${sheet.href}`);
                    }
                }
            }

            // ── 2. Remove existing stylesheet links and style tags ──
            document.querySelectorAll('link[rel="stylesheet"], style').forEach((el) => el.remove());

            // ── 3. Create single <style> with all rules ──
            if (allCssRules.length > 0) {
                const styleEl = document.createElement("style");
                styleEl.setAttribute("data-cloned", "true");
                styleEl.textContent = allCssRules.join("\n");
                document.head.appendChild(styleEl);
            }

            // ── 4. Make ALL image URLs absolute ──
            document.querySelectorAll("img").forEach((img) => {
                if (img.src && !img.src.startsWith("data:")) {
                    img.setAttribute("src", toAbsolute(img.src));
                    assetsCount++;
                }
                if (img.srcset) {
                    const absSrcset = img.srcset.split(",").map((entry) => {
                        const parts = entry.trim().split(/\s+/);
                        parts[0] = toAbsolute(parts[0]);
                        return parts.join(" ");
                    }).join(", ");
                    img.setAttribute("srcset", absSrcset);
                }
                // Convert lazy-loaded images
                const dataSrc = img.getAttribute("data-src");
                if (dataSrc) {
                    img.setAttribute("src", toAbsolute(dataSrc));
                    img.removeAttribute("data-src");
                }
                const dataSrcset = img.getAttribute("data-srcset");
                if (dataSrcset) {
                    img.setAttribute("srcset", dataSrcset.split(",").map((entry) => {
                        const parts = entry.trim().split(/\s+/);
                        parts[0] = toAbsolute(parts[0]);
                        return parts.join(" ");
                    }).join(", "));
                    img.removeAttribute("data-srcset");
                }
                // Remove lazy loading classes
                img.removeAttribute("loading");
                img.classList.remove("lazyload", "lazyloaded", "lazyloading");
            });

            // ── 5. Make background images in inline styles absolute ──
            document.querySelectorAll("[style]").forEach((el) => {
                const style = el.getAttribute("style") || "";
                if (style.includes("url(")) {
                    const fixed = style.replace(
                        /url\(\s*['"]?((?!data:)[^'"\)]+)['"]?\s*\)/gi,
                        (_m: string, url: string) => `url("${toAbsolute(url)}")`
                    );
                    el.setAttribute("style", fixed);
                }
            });

            // ── 6. Make link hrefs absolute ──
            document.querySelectorAll("a[href]").forEach((a) => {
                const href = a.getAttribute("href") || "";
                if (href && !href.startsWith("#") && !href.startsWith("javascript:") &&
                    !href.startsWith("mailto:") && !href.startsWith("tel:")) {
                    a.setAttribute("href", toAbsolute(href));
                }
            });

            // ── 7. Make source/video/audio URLs absolute ──
            document.querySelectorAll("source, video, audio").forEach((el) => {
                const src = el.getAttribute("src");
                if (src && !src.startsWith("data:")) el.setAttribute("src", toAbsolute(src));
                const poster = el.getAttribute("poster");
                if (poster) el.setAttribute("poster", toAbsolute(poster));
            });

            // ── 8. Remove scripts (security) ──
            document.querySelectorAll("script, noscript").forEach((el) => el.remove());

            // ── 9. Remove iframes ──
            document.querySelectorAll("iframe").forEach((el) => el.remove());

            // ── 10. Remove event handlers ──
            document.querySelectorAll("*").forEach((el) => {
                Array.from(el.attributes).forEach((attr) => {
                    if (attr.name.startsWith("on")) {
                        el.removeAttribute(attr.name);
                    }
                });
            });

            // Build final HTML
            const doctype = document.doctype
                ? `<!DOCTYPE ${document.doctype.name}>`
                : "<!DOCTYPE html>";
            const html = doctype + "\n" + document.documentElement.outerHTML;

            return { html, assetsCount, errors };
        }, targetUrl);

        return {
            html: result.html,
            title: title || new URL(targetUrl).hostname,
            assetsCount: result.assetsCount,
            errors: [...errors, ...result.errors],
        };

    } catch (err) {
        throw new Error(
            `Puppeteer clone failed: ${err instanceof Error ? err.message : "unknown error"}`
        );
    } finally {
        if (browser) {
            await browser.close();
        }
    }
}
