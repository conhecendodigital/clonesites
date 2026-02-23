import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { validateOrigin } from "@/lib/validate-origin";
import { getSupabaseServer } from "@/lib/supabase-server";
import { rasparPagina } from "@/lib/firecrawl";

export const maxDuration = 60;

// Rate limit: 10/hora
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
function aiRateLimit(ip: string): boolean {
    const now = Date.now();
    const entry = rateLimitMap.get(ip);
    if (!entry || now > entry.resetAt) {
        rateLimitMap.set(ip, { count: 1, resetAt: now + 3600000 });
        return true;
    }
    if (entry.count >= 10) return false;
    entry.count++;
    return true;
}

const SYSTEM_PROMPT = `Você é um especialista em análise de páginas de vendas brasileiras. Retorne APENAS JSON válido, sem markdown, sem backticks, sem explicações.`;

export async function POST(request: NextRequest) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!aiRateLimit(ip)) {
        return NextResponse.json({ error: "Limite atingido (10/hora)" }, { status: 429 });
    }
    if (!validateOrigin(request)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
        return NextResponse.json({ error: "ANTHROPIC_API_KEY não configurada" }, { status: 500 });
    }

    try {
        const body = await request.json();
        const { url, templateId, sessionId: existingSessionId } = body;
        if (!url || typeof url !== "string") {
            return NextResponse.json({ error: "URL é obrigatória" }, { status: 400 });
        }

        // Validar URL
        let urlValida: URL;
        try {
            urlValida = new URL(url);
            if (!["http:", "https:"].includes(urlValida.protocol)) {
                throw new Error("Protocolo inválido");
            }
            // Bloquear IPs privados (SSRF prevention)
            const host = urlValida.hostname.toLowerCase();
            if (
                host === "localhost" ||
                host === "127.0.0.1" ||
                host === "0.0.0.0" ||
                host.startsWith("192.168.") ||
                host.startsWith("10.") ||
                host.startsWith("172.") ||
                host === "::1"
            ) {
                return NextResponse.json({ error: "URL não permitida" }, { status: 400 });
            }
        } catch {
            return NextResponse.json({ error: "URL inválida" }, { status: 400 });
        }

        // Raspar com Firecrawl (funciona com SPAs, JS, anti-bot)
        let pagina;
        try {
            pagina = await rasparPagina(url);
        } catch (err: any) {
            console.error("Firecrawl error:", err);
            return NextResponse.json(
                { error: "Não foi possível acessar esta página. Tente outra URL." },
                { status: 422 }
            );
        }

        if (!pagina.html || pagina.html.length < 500) {
            return NextResponse.json(
                { error: "Página sem conteúdo suficiente para análise." },
                { status: 422 }
            );
        }

        // Extrair paleta de cores e fontes do branding (quando disponível)
        const coresExtraidas = pagina.branding?.colors
            ? Object.values(pagina.branding.colors).flat().slice(0, 6)
            : [];

        const fontesExtraidas = pagina.branding?.fonts?.slice(0, 3) || [];

        // Limitar HTML para o Claude (evitar tokens excessivos)
        const htmlResumido = pagina.html
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
            .replace(/<noscript[^>]*>[\s\S]*?<\/noscript>/gi, "")
            .slice(0, 15000);

        // Claude analisa estrutura
        const client = new Anthropic({ apiKey });
        const message = await client.messages.create({
            model: "claude-haiku-4-5",
            max_tokens: 4096,
            system: SYSTEM_PROMPT,
            messages: [{
                role: "user",
                content: `Você é um especialista em análise de páginas de vendas brasileiras.
Analise o conteúdo desta página e extraia a estrutura COMPLETA e DETALHADA.

URL: ${url}
Título: ${pagina.titulo}

CONTEÚDO DA PÁGINA:
${pagina.markdown.slice(0, 8000)}

Retorne APENAS JSON válido com esta estrutura:

{
  "secoes": [
    {
      "id": "hero",
      "nome": "Hero principal",
      "ordem": 1,
      "headline": "texto exato da headline principal",
      "subheadline": "texto exato da subheadline",
      "tem_cta": true,
      "texto_cta": "texto do botão"
    },
    {
      "id": "agitacao",
      "nome": "Agitação da dor",
      "ordem": 2,
      "dores": ["dor 1 extraída do texto", "dor 2", "dor 3"],
      "headline": "headline da seção"
    },
    {
      "id": "historia",
      "nome": "História do criador",
      "ordem": 3,
      "anos_experiencia": "6",
      "headline": "headline da seção",
      "numeros": ["119 conteúdos em 30 dias"]
    },
    {
      "id": "descobertas",
      "nome": "O que foi descoberto",
      "ordem": 4,
      "itens": ["descoberta 1", "descoberta 2"]
    },
    {
      "id": "resultado",
      "nome": "Resultado do criador",
      "ordem": 5,
      "numeros": ["cresci em 1 ano o que levei 6 pra conseguir"]
    },
    {
      "id": "prova_social",
      "nome": "Depoimentos",
      "ordem": 6,
      "quantidade": 4,
      "formato": "prints | cards | video"
    },
    {
      "id": "o_que_recebe",
      "nome": "O que está incluso",
      "ordem": 7,
      "itens": ["item 1", "item 2"]
    },
    {
      "id": "para_quem",
      "nome": "Para quem é",
      "ordem": 8,
      "perfis": ["empreendedores", "profissionais liberais"]
    },
    {
      "id": "oferta",
      "nome": "Oferta principal",
      "ordem": 9,
      "preco_parcelado": "12x de R$31,44",
      "preco_avista": "R$297/ano",
      "tem_bonus": true,
      "bonus": ["nome do bônus 1"]
    },
    {
      "id": "garantia",
      "nome": "Garantia",
      "ordem": 10,
      "dias": "7",
      "texto": "texto da garantia"
    },
    {
      "id": "faq",
      "nome": "FAQ",
      "ordem": 11,
      "perguntas": ["pergunta 1", "pergunta 2"]
    }
  ],
  "estilo": "dark | light | colorido",
  "cores_dominantes": ["#hex1", "#hex2"],
  "fontes": ["Inter", "Roboto"],
  "tipo_oferta": "curso | assinatura | produto | servico | afiliado",
  "tom_copy": "storytelling | direto | autoridade | emocional",
  "publico_aparente": "descrição do público",
  "copy_hero_completo": "headline + subheadline completos extraídos da página",
  "numeros_chave": ["6 anos", "119 conteúdos", "30 dias"],
  "elementos_especiais": ["timer", "video", "quiz", "audio", "app"],
  "nome_criador": "nome do criador se identificado",
  "nome_produto": "nome do produto identificado"
}

Extraia o máximo de informação real do conteúdo.
Use os textos EXATOS da página quando possível.
Se uma seção não existir, não inclua no array.`
            }],
        });

        let responseText = message.content
            .filter(b => b.type === "text")
            .map(b => b.type === "text" ? b.text : "")
            .join("");

        responseText = responseText
            .replace(/^```json?\s*/i, "")
            .replace(/\s*```$/i, "")
            .trim();

        let estrutura;
        try {
            estrutura = JSON.parse(responseText);
        } catch {
            estrutura = {
                secoes: ["hero", "beneficios", "depoimentos", "oferta", "faq"],
                estilo: "dark",
                cores_dominantes: ["#7c3aed", "#1a1a2e"],
                tipo_oferta: "curso",
                elementos_especiais: [],
                headline_tom: "aspiracional",
                num_secoes: 5,
                tom_copy: "direto",
                publico_aparente: "empreendedores digitais",
            };
        }

        // Adicionar dados de branding à estrutura
        if (coresExtraidas.length > 0) {
            estrutura.cores_dominantes = coresExtraidas;
        }
        if (fontesExtraidas.length > 0) {
            estrutura.fontes = fontesExtraidas;
        }
        estrutura.titulo_original = pagina.titulo;

        // Salvar no Supabase — atualizar sessão existente ou criar nova
        const supabase = getSupabaseServer();

        if (existingSessionId) {
            // Modo background — atualizar sessão existente com dados da análise
            const { error: updateError } = await supabase
                .from("sessions")
                .update({
                    competitor_url: url,
                    estrutura,
                })
                .eq("id", existingSessionId);

            if (updateError) {
                console.error("DB update error:", updateError);
                return NextResponse.json({ error: "Falha ao atualizar sessão" }, { status: 500 });
            }

            return NextResponse.json({
                sessionId: existingSessionId,
                estrutura,
                branding: {
                    cores: coresExtraidas,
                    fontes: fontesExtraidas,
                    titulo: pagina.titulo,
                },
            });
        }

        // Modo original — criar nova sessão
        const { data: session, error: dbError } = await supabase
            .from("sessions")
            .insert({
                competitor_url: url,
                estrutura,
                template_id: templateId || "resultado-impossivel",
                status: "onboarding",
            })
            .select("id")
            .single();

        if (dbError || !session) {
            console.error("DB error:", dbError);
            return NextResponse.json({ error: "Falha ao criar sessão" }, { status: 500 });
        }

        return NextResponse.json({
            sessionId: session.id,
            estrutura,
            branding: {
                cores: coresExtraidas,
                fontes: fontesExtraidas,
                titulo: pagina.titulo,
            },
        });
    } catch (error) {
        console.error("Analyze structure error:", error);
        const msg = error instanceof Error ? error.message : "Erro interno";
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
