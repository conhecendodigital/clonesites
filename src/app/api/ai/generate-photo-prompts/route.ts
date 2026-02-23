import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { validateOrigin } from "@/lib/validate-origin";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
    if (!validateOrigin(req)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
        return NextResponse.json({ error: "ANTHROPIC_API_KEY não configurada" }, { status: 500 });
    }

    try {
        const {
            nomeCriador,
            produto,
            nicho,
            publicoAlvo,
            transformacao,
            estilo,
        } = await req.json();

        if (!produto || !nicho) {
            return NextResponse.json({ error: "produto e nicho são obrigatórios" }, { status: 400 });
        }

        const client = new Anthropic({ apiKey });

        const resposta = await client.messages.create({
            model: "claude-haiku-4-5",
            max_tokens: 2000,
            system: `Você é um especialista em criar prompts de geração de imagem realista com IA (Nano Banana Pro / Gemini Image).
Você cria prompts altamente detalhados que resultam em fotos ultra-realistas de uma pessoa específica em contextos estratégicos para páginas de vendas.

ESTRUTURA OBRIGATÓRIA de cada prompt:
1. Tipo de foto (retrato estúdio, foto lifestyle, foto autoridade, etc.)
2. Descrição da pessoa e o que está vestindo (roupa adequada ao nicho)
3. Objeto ou elemento que remete ao produto/resultado
4. Fundo e ambiente
5. Iluminação e estilo fotográfico
6. Pose e expressão
7. SEMPRE terminar com: "(Mantenha a fidelidade do rosto da foto enviada. Formato do rosto, cabelo e outros traços faciais.)"

REFERÊNCIA DE QUALIDADE — prompts nesse nível:
"Retrato de estúdio colorido em alta definição de [NOME], [PROFISSÃO/AUTORIDADE NO NICHO], vestindo [ROUPA ADEQUADA AO NICHO]. [DETALHE DO QUE SEGURA OU USA]. Fundo [COR/AMBIENTE]. Iluminação de estúdio suave e uniforme. Retrato de meio corpo com pose confiante, olhando diretamente para a câmera. (Mantenha a fidelidade do rosto da foto enviada.)"

Retorne APENAS JSON válido. Sem markdown, sem backticks.`,
            messages: [
                {
                    role: "user",
                    content: `Gere 4 prompts de imagem para esta pessoa e produto:

Nome: ${nomeCriador || "o criador"}
Produto: ${produto}
Nicho: ${nicho}
Público-alvo: ${publicoAlvo || "público geral"}
Transformação que o produto entrega: ${transformacao || "resultado transformador"}
Estilo principal desejado: ${estilo || "autoridade"}

Retorne neste formato JSON:
{
  "prompts": [
    {
      "id": "autoridade",
      "titulo": "Foto de Autoridade",
      "descricao": "Ideal para usar ao lado da headline principal",
      "prompt_pt": "prompt completo em português",
      "prompt_en": "mesmo prompt traduzido para inglês (para melhor resultado no modelo)"
    },
    {
      "id": "resultado",
      "titulo": "Foto de Resultado",
      "descricao": "Ideal para a seção de transformação / prova",
      "prompt_pt": "...",
      "prompt_en": "..."
    },
    {
      "id": "conexao",
      "titulo": "Foto de Conexão com Público",
      "descricao": "Ideal para a seção 'para quem é'",
      "prompt_pt": "...",
      "prompt_en": "..."
    },
    {
      "id": "bastidores",
      "titulo": "Foto de Bastidores / Processo",
      "descricao": "Ideal para a seção de história / credibilidade",
      "prompt_pt": "...",
      "prompt_en": "..."
    }
  ]
}`,
                },
            ],
        });

        const texto = resposta.content[0].type === "text" ? resposta.content[0].text : "";

        let resultado;
        try {
            resultado = JSON.parse(texto);
        } catch {
            const match = texto.match(/\{[\s\S]*\}/);
            resultado = match ? JSON.parse(match[0]) : { prompts: [] };
        }

        return NextResponse.json(resultado);
    } catch (error) {
        console.error("Generate photo prompts error:", error);
        const msg = error instanceof Error ? error.message : "Erro interno";
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
