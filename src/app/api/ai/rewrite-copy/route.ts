import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { validateOrigin } from "@/lib/validate-origin";
import { getSupabaseServer } from "@/lib/supabase-server";

// Rate limit: 10 req/hora por IP
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function aiRateLimit(ip: string): boolean {
    const now = Date.now();
    const entry = rateLimitMap.get(ip);
    if (!entry || now > entry.resetAt) {
        rateLimitMap.set(ip, { count: 1, resetAt: now + 60 * 60 * 1000 });
        return true;
    }
    if (entry.count >= 10) return false;
    entry.count++;
    return true;
}

const SYSTEM_PROMPT = `Você é um copywriter especialista em páginas de vendas brasileiras.
Analise o HTML abaixo e reescreva APENAS os textos de copy:
- Headline principal (h1, h2 grandes)
- Subtítulos de seções
- Textos de benefícios
- CTAs e botões
- Parágrafos de argumentação

Regras:
- Manter TODA estrutura HTML intacta
- Mudar APENAS o conteúdo texto dentro das tags
- Linguagem persuasiva brasileira, direta
- Manter tamanho aproximado dos textos originais
- NÃO mudar imagens, links, atributos, classes
- Retornar APENAS o HTML modificado, sem explicações`;

export async function POST(request: NextRequest) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";

    if (!aiRateLimit(ip)) {
        return NextResponse.json(
            { error: "Limite de requisições atingido (10/hora). Tente novamente mais tarde." },
            { status: 429 }
        );
    }

    if (!validateOrigin(request)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
        return NextResponse.json(
            { error: "ANTHROPIC_API_KEY não configurada no servidor" },
            { status: 500 }
        );
    }

    try {
        const body = await request.json();
        const { pageId, oferta } = body;

        if (!pageId || typeof pageId !== "string") {
            return NextResponse.json({ error: "pageId é obrigatório" }, { status: 400 });
        }
        if (!oferta || typeof oferta !== "string") {
            return NextResponse.json({ error: "Descrição da oferta é obrigatória" }, { status: 400 });
        }

        const supabase = getSupabaseServer();
        const bucketName = process.env.STORAGE_BUCKET_NAME || "pages-storage";

        // 1. Buscar página
        const { data: page, error: dbError } = await supabase
            .from("pages")
            .select("storage_path")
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

        const originalHtml = await fileData.text();

        // Sanitizar — limitar a 50k chars, remover scripts
        let sanitized = originalHtml.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "");
        if (sanitized.length > 50000) {
            sanitized = sanitized.substring(0, 50000);
        }

        // 3. Chamar Claude Haiku
        const client = new Anthropic({ apiKey });

        const message = await client.messages.create({
            model: "claude-haiku-4-5",
            max_tokens: 4096,
            system: SYSTEM_PROMPT,
            messages: [
                {
                    role: "user",
                    content: `A oferta do cliente é: ${oferta}\n\nHTML para reescrever:\n${sanitized}`,
                },
            ],
        });

        // Extrair HTML da resposta
        let rewrittenHtml = message.content
            .filter((block) => block.type === "text")
            .map((block) => {
                if (block.type === "text") return block.text;
                return "";
            })
            .join("");

        // Limpar markdown code fences se houver
        rewrittenHtml = rewrittenHtml
            .replace(/^```html?\s*/i, "")
            .replace(/\s*```$/i, "")
            .trim();

        // 4. Salvar no Supabase
        const htmlBuffer = Buffer.from(rewrittenHtml, "utf-8");
        const { error: uploadError } = await supabase.storage
            .from(bucketName)
            .upload(page.storage_path, htmlBuffer, {
                contentType: "text/html",
                upsert: true,
            });

        if (uploadError) {
            console.error("Upload error:", uploadError);
            return NextResponse.json({ error: "Falha ao salvar HTML reescrito" }, { status: 500 });
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Rewrite copy error:", error);
        const message = error instanceof Error ? error.message : "Erro interno";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
