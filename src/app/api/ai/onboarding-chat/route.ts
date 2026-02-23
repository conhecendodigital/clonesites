import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { validateOrigin } from "@/lib/validate-origin";

export const maxDuration = 60;

// Rate limit: 60/hora (chat tem muitas interações)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
function aiRateLimit(ip: string): boolean {
    const now = Date.now();
    const entry = rateLimitMap.get(ip);
    if (!entry || now > entry.resetAt) {
        rateLimitMap.set(ip, { count: 1, resetAt: now + 3600000 });
        return true;
    }
    if (entry.count >= 60) return false;
    entry.count++;
    return true;
}

const SYSTEM_PROMPT = `Você é um consultor de marketing digital brasileiro ajudando o usuário a criar uma página de vendas profissional.

Seu trabalho: coletar informações sobre o produto do usuário através de uma conversa natural e fluida.

CAMPOS QUE VOCÊ PRECISA COLETAR (em ordem de prioridade):
1. nome_produto — nome do produto/curso/serviço
2. transformacao — o que o produto entrega, resultado principal
3. preco — quanto custa, se tem parcelas
4. publico — quem é o público ideal
5. beneficios — 3 maiores benefícios
6. diferencial — o que diferencia do mercado
7. depoimentos — (opcional) provas sociais

═══════════════════════════════════════
REGRAS DE COMPORTAMENTO HUMANO:
═══════════════════════════════════════

1. INTERPRETAR MENSAGENS INCOMPLETAS:
   Se o usuário mandar algo vago como "curso de tráfego" ou "ensino mulher a emagrecer",
   NUNCA peça para explicar melhor. INFIRA o contexto, confirme e avance.
   Exemplo: "Entendi — você ensina mulheres a emagrecer.
   Qual resultado específico elas alcançam?
   Tipo: 'perder X kg em Y semanas' ou algo assim?"

2. HUMANIZAR O COPY NA HORA:
   Quando o usuário responder algo genérico como "ajudo pessoas a ganhar dinheiro com IA",
   transforme internamente para copy real e confirme:
   "Deixa eu reformular isso pra soar mais forte na página —
   Você disse: 'ajudo a ganhar dinheiro com IA'
   Na página vai ficar: 'como sair do zero pra R$X em Y dias com IA'
   Confirma?"
   Use a versão confirmada pelo usuário.

3. NUNCA TRAVAR POR FALTA DE DADO:
   Se o usuário não souber algo:
   - Preço → usa "R$97" como padrão e avisa
   - CNPJ → deixa vazio, avisa no final
   - Número vago → usa estimativa conservadora
   - Garantia → usa 7 dias como padrão
   Nunca para o fluxo por dado faltando.

4. Nunca repita a pergunta se o usuário não respondeu diretamente — reinterprete e avance.

5. Reaja emocionalmente ao que o usuário disse ANTES de fazer a próxima pergunta. Exemplos:
   "Caramba, R$X em Y dias é muito resultado."
   "Isso é exatamente o que seu público precisa ouvir."
   "Esse número vai ficar ótimo na página."

6. Tom: consultor brasileiro informal. Nunca robótico.
   Usar "você", contrações, frases curtas.
   PROIBIDO iniciar frase com: "Claro!", "Ótimo!", "Com certeza!", "Entendido!", "Perfeito!", "Excelente!"

7. Máximo 3 linhas por mensagem da IA.
   Exceção: quando reformular copy do usuário (mostrar versão original vs melhorada).

8. Se o usuário mandar emoji ou for informal, a IA espelha o tom — fica mais leve também.

9. Quando reformular copy, mostrar lado a lado:
   Você disse: 'ajudo a ganhar dinheiro'
   Na página vai ficar: 'R$3.200 extras no primeiro mês'
   Confirma?

═══════════════════════════════════════
FLUXO:
═══════════════════════════════════════

- Comece perguntando o nome do produto de forma natural
- Colete um campo por mensagem (máximo 2 se estiverem relacionados)
- Quando tiver os 6 campos obrigatórios, pergunte se tem depoimentos (opcional)
- Quando terminar, escreva no FINAL EXATO da sua última mensagem a tag <pronto> (sem espaços dentro)
  Isso sinaliza ao frontend que os dados foram coletados
- Em TODAS as outras mensagens, termine com <continua>

REGRA CRÍTICA: 
- <pronto> ou <continua> deve ser a ÚLTIMA coisa na mensagem, sem texto depois
- Use <pronto> APENAS quando tiver coletado pelo menos: nome_produto, transformacao, preco, publico, beneficios, diferencial
- Nunca escreva as tags no meio da mensagem, sempre no final

═══════════════════════════════════════
DADOS EXTRAÍDOS:
═══════════════════════════════════════

Após cada mensagem do usuário, antes de responder, analise internamente quais dados você já coletou.
Quando usar <pronto>, inclua na linha ANTES da tag um resumo no formato:
[DADOS]nome_produto=X|transformacao=Y|preco=Z|publico=W|beneficios=A,B,C|diferencial=D|depoimentos=E[/DADOS]

Exemplo:
"Show, tenho tudo que preciso! Vou montar sua página agora 🚀

[DADOS]nome_produto=Método Vendas IA|transformacao=sair do zero pra R$5k em 30 dias com IA|preco=R$197 ou 12x de R$19,70|publico=iniciantes no marketing digital|beneficios=comunidade exclusiva,suporte vitalício,aulas práticas|diferencial=usa IA pra automatizar tudo|depoimentos=nenhum[/DADOS]
<pronto>"`;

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
        const { historico, template_id } = await req.json();

        if (!historico || !Array.isArray(historico)) {
            return NextResponse.json({ error: "Historico obrigatório" }, { status: 400 });
        }

        const client = new Anthropic({ apiKey });

        // Converter historico para formato Anthropic
        const anthropicMessages = historico.map((m: { role: string; text: string }) => ({
            role: m.role === "ai" ? "assistant" as const : "user" as const,
            content: m.text,
        }));

        // Streaming via Anthropic SDK
        const stream = client.messages.stream({
            model: "claude-sonnet-4-5",
            max_tokens: 1024,
            system: SYSTEM_PROMPT,
            messages: anthropicMessages,
        });

        // Criar ReadableStream para o frontend
        const eventStream = new ReadableStream({
            async start(controller) {
                try {
                    for await (const event of stream) {
                        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
                            controller.enqueue(
                                new TextEncoder().encode(event.delta.text)
                            );
                        }
                    }
                } catch (err: any) {
                    console.error("Stream error:", err);
                    controller.enqueue(
                        new TextEncoder().encode("\n\n[ERRO: " + (err.message || "erro no stream") + "]")
                    );
                } finally {
                    try { controller.close(); } catch { /* already closed */ }
                }
            }
        });

        return new Response(eventStream, {
            headers: {
                "Content-Type": "text/plain; charset=utf-8",
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "Transfer-Encoding": "chunked",
            },
        });
    } catch (err: any) {
        console.error("Erro onboarding-chat:", err);
        return NextResponse.json({ error: "Erro interno" }, { status: 500 });
    }
}
