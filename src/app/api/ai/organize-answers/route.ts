import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { validateOrigin } from "@/lib/validate-origin";

export const maxDuration = 30;

// Rate limit: 20/hora
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
function aiRateLimit(ip: string): boolean {
    const now = Date.now();
    const entry = rateLimitMap.get(ip);
    if (!entry || now > entry.resetAt) {
        rateLimitMap.set(ip, { count: 1, resetAt: now + 3600000 });
        return true;
    }
    if (entry.count >= 20) return false;
    entry.count++;
    return true;
}

export async function POST(req: NextRequest) {
    const ip = req.headers.get("x-forwarded-for") || "unknown";
    if (!aiRateLimit(ip)) {
        return NextResponse.json({ error: "Limite atingido." }, { status: 429 });
    }
    if (!validateOrigin(req)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
        return NextResponse.json({ error: "ANTHROPIC_API_KEY não configurada" }, { status: 500 });
    }

    try {
        const { respostas } = await req.json();

        if (!respostas || typeof respostas !== "object") {
            return NextResponse.json({ error: "Respostas obrigatórias" }, { status: 400 });
        }

        const client = new Anthropic({ apiKey });
        const resposta = await client.messages.create({
            model: "claude-haiku-4-5",
            max_tokens: 1000,
            system: "Você retorna APENAS JSON puro válido. Nunca use markdown ou backticks.",
            messages: [{
                role: "user",
                content: `Você é um assistente que organiza e formata informações de produtos.
REGRA MAIS IMPORTANTE: NUNCA resuma, corte ou reduza o que o usuário escreveu.
Preserve TODO o conteúdo original. Apenas organize, corrija erros de português
e formate adequadamente.

Respostas brutas do usuário:
${JSON.stringify(respostas, null, 2)}

Retorne APENAS um JSON com esta estrutura (sem explicações, sem markdown):
{
  "nome_produto": "nome exato como informado",
  "headline_sugerida": "crie uma headline poderosa baseada na transformação (max 12 palavras)",
  "transformacao": "texto COMPLETO e INTEGRAL do usuário — só corrigir português",
  "preco": "preço formatado (ex: 12x de R$9,97)",
  "publico": "texto COMPLETO do usuário — só corrigir português",
  "beneficios": [
    "primeiro benefício em 1 linha curta e direta",
    "segundo benefício em 1 linha curta e direta",
    "terceiro benefício em 1 linha curta e direta"
  ],

REGRA: cada item do array beneficios deve ser UMA frase curta (max 15 palavras).
Extraia os benefícios principais do texto do usuário e separe em itens individuais.
NUNCA coloque tudo em um único item.
  "diferencial": "texto COMPLETO do usuário — só corrigir português",
  "depoimentos": "texto COMPLETO dos depoimentos — só corrigir português e organizar em parágrafos",
  "observacoes": "só preencher se faltar informação crítica — senão deixar vazio"
}

IMPORTANTE: Se o usuário escreveu 3 linhas, retorne 3 linhas. Se escreveu 10 linhas,
retorne 10 linhas. NUNCA reduza o conteúdo.
Retorne APENAS o JSON puro. Sem markdown, sem backticks, sem explicações.`
            }],
        });

        const texto = resposta.content[0].type === "text" ? resposta.content[0].text : "";

        console.log("CLAUDE RETORNOU RAW:", texto);

        // Parse mais robusto
        let organizado;
        try {
            // Tentar parse direto primeiro
            organizado = JSON.parse(texto);
        } catch {
            try {
                // Tentar extrair JSON com regex
                const match = texto.match(/\{[\s\S]*\}/);
                if (match) {
                    organizado = JSON.parse(match[0]);
                }
            } catch {
                organizado = null;
            }
        }

        // Se ainda falhou, usar as respostas brutas diretamente
        if (!organizado || Object.keys(organizado).length <= 1) {
            console.log("Parse falhou, usando respostas brutas");
            organizado = {
                nome_produto: respostas.nome_produto || "",
                headline_sugerida: "",
                transformacao: respostas.transformacao || "",
                preco: respostas.preco || "",
                publico: respostas.publico || "",
                beneficios: typeof respostas.beneficios === "string"
                    ? respostas.beneficios.split(/\n|;/).filter((b: string) => b.trim())
                    : Array.isArray(respostas.beneficios)
                        ? respostas.beneficios
                        : [],
                diferencial: respostas.diferencial || "",
                depoimentos: respostas.depoimentos || "Nenhum informado",
                observacoes: "",
            };
        }

        // Se beneficios veio como array com 1 item longo, quebrar em múltiplos
        if (
            Array.isArray(organizado.beneficios) &&
            organizado.beneficios.length === 1 &&
            organizado.beneficios[0].length > 100
        ) {
            const textoBruto = organizado.beneficios[0];
            organizado.beneficios = textoBruto
                .split(/\n|•|✅|🔥|\d+\)/)
                .map((b: string) => b.replace(/[*_#]/g, "").trim())
                .filter((b: string) => b.length > 10 && b.length < 120)
                .slice(0, 8);
        }

        // Se beneficios veio como string, quebrar em array
        if (typeof organizado.beneficios === "string") {
            organizado.beneficios = organizado.beneficios
                .split(/\n|•|✅|🔥|\d+\)/)
                .map((b: string) => b.replace(/[*_#]/g, "").trim())
                .filter((b: string) => b.length > 10 && b.length < 120)
                .slice(0, 8);
        }
        if (!Array.isArray(organizado.beneficios)) {
            organizado.beneficios = [];
        }

        return NextResponse.json({ organizado });
    } catch (err: any) {
        console.error("Erro organize-answers:", err);
        return NextResponse.json({ error: "Erro interno" }, { status: 500 });
    }
}
