import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { validateOrigin } from "@/lib/validate-origin";
import { getSupabaseServer } from "@/lib/supabase-server";

export const maxDuration = 120; // segundos — necessário para páginas grandes

// Rate limit: 5 req/hora por IP
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function aiRateLimit(ip: string): boolean {
    const now = Date.now();
    const entry = rateLimitMap.get(ip);
    if (!entry || now > entry.resetAt) {
        rateLimitMap.set(ip, { count: 1, resetAt: now + 60 * 60 * 1000 });
        return true;
    }
    if (entry.count >= 5) return false;
    entry.count++;
    return true;
}

const GEMINI_PROMPT = `Você é um especialista em CSS.
Analise o CSS e os elementos HTML abaixo.
Para cada elemento, retorne os estilos visuais que devem ser aplicados como inline style.

CSS da página:
{CSS}

Elementos sem estilo inline:
{ELEMENTS}

Retorne APENAS um JSON válido neste formato exato:
{
  "elementos": [
    {
      "seletor": "identificador único do elemento (use data-pc-id que foi adicionado)",
      "estilos": {
        "background-color": "#valor",
        "color": "#valor",
        "font-size": "valor",
        "font-weight": "valor",
        "font-family": "valor",
        "padding": "valor",
        "border-radius": "valor"
      }
    }
  ]
}

Regras:
- Incluir APENAS propriedades visuais que existem no CSS para aquele elemento
- Ignorar propriedades que não estão definidas no CSS
- Focar em: color, background-color, font-size, font-weight, 
  font-family, padding, margin, border-radius, border, 
  text-align, line-height, display, width, height
- Retornar APENAS o JSON, sem explicações
- Máximo 150 elementos
`;

async function processWithGemini(html: string, model: any): Promise<string> {
    // 1. Extrair CSS
    const cssBlocks: string[] = [];
    const styleRegex = /<style[^>]*>([\s\S]*?)<\/style>/gi;
    let m;
    while ((m = styleRegex.exec(html)) !== null) cssBlocks.push(m[1]);
    const allCss = cssBlocks.join("\n").slice(0, 25000);

    // 2. Encontrar elementos importantes sem style inline
    // Adicionar data-pc-id único em cada elemento para identificação
    let counter = 0;
    const taggedHtml = html.replace(
        /<(div|section|header|footer|p|h1|h2|h3|h4|h5|h6|span|a|button|img|ul|li|nav)(\s[^>]*)?>/gi,
        (match, tag, attrs = "") => {
            if (attrs.includes("style=")) return match; // já tem inline style
            counter++;
            return `<${tag}${attrs} data-pc-id="${counter}">`;
        }
    );

    console.log(`Elementos sem inline style encontrados: ${counter}`);

    // 3. Extrair apenas elementos sem style para enviar ao Gemini
    // Pegar só a tag de abertura + classe para economizar tokens
    const elementsForGemini: string[] = [];
    const elementRegex = /<[^>]*data-pc-id="\d+"[^>]*>/gi;
    let elemMatch;
    let count = 0;
    while ((elemMatch = elementRegex.exec(taggedHtml)) !== null && count < 150) {
        elementsForGemini.push(elemMatch[0]);
        count++;
    }

    console.log(`Elementos enviados ao Gemini: ${count}`);

    if (count === 0) {
        console.log("Nenhum elemento sem inline style encontrado — retornando HTML original");
        return html;
    }

    // 4. Enviar pro Gemini
    const prompt = GEMINI_PROMPT
        .replace("{CSS}", allCss)
        .replace("{ELEMENTS}", elementsForGemini.join("\n"));

    const result = await model.generateContent(prompt);
    let responseText = result.response.text()
        .replace(/^```json?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();

    // 5. Parsear JSON do Gemini
    let geminiResult: { elementos: Array<{ seletor: string; estilos: Record<string, string> }> };
    try {
        geminiResult = JSON.parse(responseText);
    } catch (e) {
        console.error("Erro ao parsear JSON do Gemini:", e);
        console.error("Resposta do Gemini:", responseText.slice(0, 500));
        return html; // fallback — retorna HTML original sem alteração
    }

    if (!geminiResult.elementos || !Array.isArray(geminiResult.elementos)) {
        console.error("JSON do Gemini não contém array 'elementos'");
        return html;
    }

    console.log(`Gemini retornou estilos para ${geminiResult.elementos.length} elementos`);

    // 6. Aplicar estilos inline nos elementos identificados pelo data-pc-id
    let processedHtml = taggedHtml;

    geminiResult.elementos.forEach(({ seletor, estilos }) => {
        if (!estilos || Object.keys(estilos).length === 0) return;

        // Montar string de estilos
        const styleStr = Object.entries(estilos)
            .filter(([, v]) => v && v !== "none" && v !== "inherit")
            .map(([k, v]) => `${k}: ${v}`)
            .join("; ");

        if (!styleStr) return;

        // Encontrar elemento pelo data-pc-id e adicionar style
        processedHtml = processedHtml.replace(
            new RegExp(`(data-pc-id="${seletor}"[^>]*)(>)`, "g"),
            (match, before, end) => {
                if (before.includes("style=")) return match;
                return `${before} style="${styleStr}"${end}`;
            }
        );
    });

    // 7. Remover data-pc-id (atributo temporário de identificação)
    processedHtml = processedHtml.replace(/\s*data-pc-id="\d+"/g, "");

    return processedHtml;
}

export async function POST(request: NextRequest) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";

    if (!aiRateLimit(ip)) {
        return NextResponse.json(
            { error: "Limite de requisições atingido (5/hora). Tente novamente mais tarde." },
            { status: 429 }
        );
    }

    if (!validateOrigin(request)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
        return NextResponse.json(
            { error: "GEMINI_API_KEY não configurada no servidor" },
            { status: 500 }
        );
    }

    try {
        const body = await request.json();
        const { pageId } = body;

        if (!pageId || typeof pageId !== "string") {
            return NextResponse.json({ error: "pageId é obrigatório" }, { status: 400 });
        }

        const supabase = getSupabaseServer();
        const bucketName = process.env.STORAGE_BUCKET_NAME || "pages-storage";

        // 1. Buscar página do banco
        const { data: page, error: dbError } = await supabase
            .from("pages")
            .select("storage_path, css_path, name")
            .eq("id", pageId)
            .single();

        if (dbError || !page) {
            return NextResponse.json({ error: "Página não encontrada" }, { status: 404 });
        }

        // 2. Download HTML
        const { data: fileData, error: storageError } = await supabase.storage
            .from(bucketName)
            .download(page.storage_path);

        if (storageError || !fileData) {
            return NextResponse.json({ error: "Falha ao baixar HTML" }, { status: 500 });
        }

        let originalHtml = await fileData.text();

        // Download CSS separado e injetar no HTML (se existir)
        if (page.css_path) {
            try {
                const { data: cssData } = await supabase.storage
                    .from(bucketName)
                    .download(page.css_path);
                if (cssData) {
                    const extraCss = await cssData.text();
                    // Injetar CSS antes de </head> para que extractCss pegue tudo
                    originalHtml = originalHtml.replace(
                        /<\/head>/i,
                        `<style>${extraCss}</style>\n</head>`
                    );
                }
            } catch { /* Ignora */ }
        }

        console.log(`HTML original: ${originalHtml.length} chars`);

        // 3. Chamar Gemini de forma cirúrgica
        const genAI = new GoogleGenerativeAI(geminiKey);
        const model = genAI.getGenerativeModel({
            model: "gemini-2.0-flash",
            generationConfig: {
                temperature: 0.1,
                maxOutputTokens: 4096,
            },
        });

        const processedHtml = await processWithGemini(originalHtml, model);

        console.log(`HTML processado: ${processedHtml.length} chars`);

        // 4. Salvar no Supabase (sobrescrever arquivo original)
        const htmlBuffer = Buffer.from(processedHtml, "utf-8");
        const { error: uploadError } = await supabase.storage
            .from(bucketName)
            .upload(page.storage_path, htmlBuffer, {
                contentType: "text/html",
                upsert: true,
            });

        if (uploadError) {
            console.error("Upload error:", uploadError);
            return NextResponse.json({ error: "Falha ao salvar HTML processado" }, { status: 500 });
        }

        // 5. Marcar como processado no banco (não-crítico)
        try {
            await supabase
                .from("pages")
                .update({ processed: true, processed_at: new Date().toISOString() })
                .eq("id", pageId);
        } catch (e) {
            console.warn("Não foi possível marcar como processado (rode a migration SQL):", e);
        }

        return NextResponse.json({ success: true, pageId });
    } catch (error) {
        console.error("Process HTML error:", error);
        const message = error instanceof Error ? error.message : "Erro interno";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
