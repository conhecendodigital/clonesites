/**
 * Extrai o conteúdo de todas as <style> tags do HTML
 * e retorna { htmlWithoutStyles, extractedCss }
 */
export function extractCssFromHtml(html: string): {
    htmlWithoutStyles: string;
    extractedCss: string;
} {
    const cssBlocks: string[] = [];

    // Capturar conteúdo de todas as <style> tags
    const styleRegex = /<style[^>]*>([\s\S]*?)<\/style>/gi;
    let match;
    while ((match = styleRegex.exec(html)) !== null) {
        cssBlocks.push(match[1]);
    }

    // Remover as <style> tags do HTML
    const htmlWithoutStyles = html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "");
    const extractedCss = cssBlocks.join("\n");

    return { htmlWithoutStyles, extractedCss };
}
