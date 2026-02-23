import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { validateOrigin } from "@/lib/validate-origin";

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

// Sanitizar HTML antes de enviar para o Claude
function sanitizeForAnalysis(html: string): string {
    // Remover scripts
    let clean = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "");
    // Remover SVGs inline muito grandes
    clean = clean.replace(/<svg[^>]*>[\s\S]*?<\/svg>/gi, "[SVG]");
    // Remover base64 data URIs (muito grandes)
    clean = clean.replace(/data:[^;]+;base64,[A-Za-z0-9+/=]{200,}/g, "[BASE64]");
    // Limitar a 50k chars
    if (clean.length > 50000) {
        clean = clean.substring(0, 50000) + "\n<!-- TRUNCATED -->";
    }
    return clean;
}

const SYSTEM_PROMPT = `Você é um especialista em análise de páginas de vendas HTML.
Analise o HTML fornecido e identifique os elementos editáveis mais importantes.
Retorne APENAS um JSON válido, sem markdown, sem explicações, neste formato exato:
{
  "headline": {
    "selector": "seletor CSS único para o elemento",
    "text": "texto atual do elemento",
    "type": "text"
  },
  "subheadline": {
    "selector": "seletor CSS único",
    "text": "texto atual",
    "type": "text"
  },
  "cta_primary": {
    "selector": "seletor CSS único do botão principal",
    "text": "texto do botão",
    "href": "url do botão",
    "bg_color": "cor de fundo atual em hex",
    "text_color": "cor do texto em hex",
    "type": "button"
  },
  "hero_image": {
    "selector": "seletor CSS único da imagem principal",
    "src": "url atual da imagem",
    "alt": "alt atual",
    "type": "image"
  },
  "benefits": [
    {
      "selector": "seletor único",
      "text": "texto do benefício",
      "type": "text"
    }
  ],
  "cta_secondary": {
    "selector": "seletor CSS único",
    "text": "texto",
    "href": "url",
    "type": "button"
  }
}

Regras:
- Retornar APENAS o JSON, sem nenhum texto antes ou depois
- Se um elemento não existir na página, omitir a chave
- benefits deve ter no máximo 6 itens
- Seletores devem ser únicos e funcionais (usar id, classe específica, ou nth-child)
- Para cores, retornar hex (#ffffff) ou string vazia se não encontrar`;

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
        const { html } = body;

        if (!html || typeof html !== "string") {
            return NextResponse.json({ error: "HTML é obrigatório" }, { status: 400 });
        }

        const sanitizedHtml = sanitizeForAnalysis(html);

        const client = new Anthropic({ apiKey });

        const message = await client.messages.create({
            model: "claude-sonnet-4-5",
            max_tokens: 2000,
            system: SYSTEM_PROMPT,
            messages: [
                { role: "user", content: `Analise este HTML e retorne o JSON dos elementos editáveis:\n\n${sanitizedHtml}` },
            ],
        });

        // Extrair texto da resposta
        const responseText = message.content
            .filter((block) => block.type === "text")
            .map((block) => {
                if (block.type === "text") return block.text;
                return "";
            })
            .join("");

        // Tentar parse do JSON
        let elements;
        try {
            elements = JSON.parse(responseText);
        } catch {
            // Tentar extrair JSON com regex
            const jsonMatch = responseText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                try {
                    elements = JSON.parse(jsonMatch[0]);
                } catch {
                    return NextResponse.json(
                        { error: "Falha ao interpretar resposta da IA", raw: responseText.substring(0, 500) },
                        { status: 500 }
                    );
                }
            } else {
                return NextResponse.json(
                    { error: "Resposta da IA não contém JSON válido" },
                    { status: 500 }
                );
            }
        }

        return NextResponse.json({ elements });
    } catch (error) {
        console.error("Map elements error:", error);
        const message = error instanceof Error ? error.message : "Erro interno";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
