import { FirecrawlAppV1 as FirecrawlApp } from "@mendable/firecrawl-js";

if (!process.env.FIRECRAWL_API_KEY) {
    throw new Error("FIRECRAWL_API_KEY não configurada");
}

export const firecrawl = new FirecrawlApp({
    apiKey: process.env.FIRECRAWL_API_KEY,
});

export interface PaginaRaspada {
    html: string;
    markdown: string;
    branding: {
        colors: Record<string, string[]>;
        fonts: string[];
        typography: Record<string, any>;
    } | null;
    titulo: string;
    descricao: string;
    url: string;
}

export async function rasparPagina(url: string): Promise<PaginaRaspada> {
    const resultado = await firecrawl.scrapeUrl(url, {
        formats: ["html", "markdown"],
        waitFor: 2000,
        timeout: 30000,
    });

    if (!resultado.success) {
        throw new Error(`Firecrawl falhou ao raspar: ${url}`);
    }

    return {
        html: resultado.html || "",
        markdown: resultado.markdown || "",
        branding: (resultado as any).branding || null,
        titulo: resultado.metadata?.title || "",
        descricao: resultado.metadata?.description || "",
        url,
    };
}
