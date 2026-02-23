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

const SYSTEM_PROMPT = `Você é um copywriter especialista em páginas de vendas brasileiras.
Reescreva os textos abaixo de acordo com a oferta fornecida.
Retorne APENAS o JSON com os mesmos campos mas textos reescritos.
Mantenha o mesmo formato e tamanho aproximado.
NÃO altere os campos "selector", "type", "src", "alt", "bg_color", "text_color".
Altere APENAS os campos "text" e "href" quando relevante.
Retorne APENAS JSON válido, sem markdown, sem explicações.`;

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
        const { elements, oferta } = body;

        if (!elements || typeof elements !== "object") {
            return NextResponse.json({ error: "Elementos são obrigatórios" }, { status: 400 });
        }
        if (!oferta || typeof oferta !== "string") {
            return NextResponse.json({ error: "Descrição da oferta é obrigatória" }, { status: 400 });
        }

        const client = new Anthropic({ apiKey });

        const message = await client.messages.create({
            model: "claude-sonnet-4-5",
            max_tokens: 2000,
            system: SYSTEM_PROMPT,
            messages: [
                {
                    role: "user",
                    content: `Oferta: ${oferta}\n\nElementos para reescrever:\n${JSON.stringify(elements, null, 2)}`,
                },
            ],
        });

        const responseText = message.content
            .filter((block) => block.type === "text")
            .map((block) => {
                if (block.type === "text") return block.text;
                return "";
            })
            .join("");

        let rewrittenElements;
        try {
            rewrittenElements = JSON.parse(responseText);
        } catch {
            const jsonMatch = responseText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                try {
                    rewrittenElements = JSON.parse(jsonMatch[0]);
                } catch {
                    return NextResponse.json(
                        { error: "Falha ao interpretar resposta da IA" },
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

        return NextResponse.json({ elements: rewrittenElements });
    } catch (error) {
        console.error("Rewrite texts error:", error);
        const message = error instanceof Error ? error.message : "Erro interno";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
