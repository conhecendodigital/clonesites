import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { validateOrigin } from "@/lib/validate-origin";
import { getSupabaseServer } from "@/lib/supabase-server";
import { getTemplate, preencherTemplate, getVariaveisTemplate, TEMPLATES, TemplateId } from "@/lib/templates/index";

export const maxDuration = 120;

// Rate limit: 5/hora
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
function aiRateLimit(ip: string): boolean {
    const now = Date.now();
    const entry = rateLimitMap.get(ip);
    if (!entry || now > entry.resetAt) {
        rateLimitMap.set(ip, { count: 1, resetAt: now + 3600000 });
        return true;
    }
    if (entry.count >= 5) return false;
    entry.count++;
    return true;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// AGENTE 1 — ESTRATEGISTA (Sonnet)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

async function agente1_estrategista(
    client: Anthropic,
    estrutura: any,
    respostas: any
): Promise<any> {
    const dadosProduto = `Produto: ${respostas.nome_produto || respostas.nome || "Produto"}
Transformação: ${respostas.transformacao || ""}
Público: ${respostas.publico || ""}
Preço: ${respostas.preco || ""}
Diferencial: ${respostas.diferencial || ""}
Benefícios: ${Array.isArray(respostas.beneficios) ? respostas.beneficios.join(" | ") : respostas.beneficios || ""}
Depoimentos: ${respostas.depoimentos || ""}
Tipo de oferta do concorrente: ${estrutura?.tipo_oferta || "curso"}
Tom do concorrente: ${estrutura?.tom_copy || "direto"}`;

    const msg = await client.messages.create({
        model: "claude-sonnet-4-5",
        max_tokens: 1000,
        system: `Você é um estrategista sênior de páginas de vendas brasileiras. Analise os dados do produto e gere um briefing estratégico completo.

Retorne JSON com:
{
  "template_id": "resultado-impossivel" | "autoridade-premium" | "vsl-sistema",
  "cor_destaque": "#hexcode",
  "tom_de_voz": "direto/aspiracional/técnico",
  "angulos_dor": [
    "dor específica 1 com dado concreto",
    "dor específica 2 com dado concreto",
    "dor específica 3 com dado concreto"
  ],
  "promessa_central": "resultado com número + prazo",
  "objecoes_principais": [
    "objeção 1 do público",
    "objeção 2 do público"
  ],
  "expressoes_do_nicho": [
    "expressão que o público usa",
    "gíria ou termo específico do nicho"
  ]
}

REGRA: angulos_dor e objecoes_principais devem usar linguagem real do público — como eles falam, não como um copywriter fala.
Retorne APENAS o JSON. Sem markdown, sem backticks.`,
        messages: [{
            role: "user",
            content: dadosProduto,
        }],
    });

    const texto = msg.content[0].type === "text" ? msg.content[0].text : "{}";
    try {
        return JSON.parse(texto.match(/\{[\s\S]*\}/)?.[0] || "{}");
    } catch {
        return {};
    }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// AGENTE 2A — COPYWRITER HERO/DOR/TRANSFORMAÇÃO
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

async function agente2a_copywriter_hero(
    client: Anthropic,
    estrategia: any,
    respostas: any,
    estrutura: any,
    templateId: TemplateId
): Promise<Record<string, string>> {
    const beneficios = Array.isArray(respostas.beneficios)
        ? respostas.beneficios.join(" | ")
        : respostas.beneficios || "";

    const dadosProduto = `BRIEFING ESTRATÉGICO:
${JSON.stringify(estrategia, null, 2)}

DADOS DO PRODUTO:
Nome: ${respostas.nome_produto || respostas.nome || "Produto"}
Headline sugerida: ${respostas.headline_sugerida || ""}
Transformação: ${respostas.transformacao || ""}
Preço: ${respostas.preco || "R$497"}
Público: ${respostas.publico || ""}
Benefícios: ${beneficios}
Diferencial: ${respostas.diferencial || ""}
Depoimentos: ${respostas.depoimentos || ""}`;

    const promptsPorTemplate: Record<string, string> = {};

    promptsPorTemplate['resultado-impossivel'] = `${dadosProduto}

VARIÁVEIS PARA PREENCHER (retorne APENAS JSON válido):
{
  "BADGE_TEXTO": "ex: VAGAS LIMITADAS ou MÉTODO VALIDADO — curto, urgente, em caps",
  "HEADLINE_LINHA1": "primeira parte da headline antes do destaque — ex: Como faturar",
  "HEADLINE_DESTAQUE": "parte colorida/destaque da headline — ex: R$10k por mês",
  "HEADLINE_LINHA2": "parte final da headline após destaque — ex: sem aparecer",
  "SUBHEADLINE": "complemento da headline — máx 2 linhas",
  "SUBHEADLINE_BOLD": "parte em negrito do subheadline",
  "CTA_HERO": "texto do botão hero — ex: QUERO COMEÇAR AGORA",
  "CTA_SUB": "microcopy abaixo do botão — ex: vagas limitadas · acesso imediato",
  "DOR_INTRO": "frase de dor introdutória — ex: Você já tentou de tudo e nada funciona?",
  "DOR_INTRO_DESTAQUE": "parte em destaque da intro de dor — em itálico/cor",
  "DOR_CONTEXTO": "parágrafo contextualizando a dor — 2-3 linhas",
  "BULLET_DOR_1": "comportamento de dor 1 — máximo 4 palavras, sem verbo",
  "BULLET_DOR_2": "comportamento de dor 2 — máximo 4 palavras, sem verbo",
  "BULLET_DOR_3": "comportamento de dor 3 — máximo 4 palavras, sem verbo",
  "BULLET_DOR_4": "comportamento de dor 4 — máximo 4 palavras, sem verbo",
  "PENSAMENTO_LEITOR": "pensamento exato do público entre aspas — coloquial, usar 'oque' no lugar de 'o que'",
  "PENSAMENTO_LEITOR_2": "continuação do pensamento — em itálico, vulnerável",
  "TRANSFORMACAO_TITULO": "título da seção aqui vs lá — ex: De onde você está... pra onde vai",
  "AQUI_1": "dor presente curta 1",
  "AQUI_2": "dor presente 2",
  "AQUI_3": "dor presente 3",
  "AQUI_4": "dor presente 4",
  "AQUI_5": "dor presente 5",
  "LA_1": "desejo futuro espelhado da dor 1",
  "LA_2": "desejo 2",
  "LA_3": "desejo 3",
  "LA_4": "desejo 4",
  "LA_5": "desejo 5"
}`;

    promptsPorTemplate['autoridade-premium'] = `${dadosProduto}

VARIÁVEIS PARA PREENCHER (retorne APENAS JSON válido):
{
  "BADGE_TOPO": "ex: Imersão Presencial · 2 Dias",
  "NUMERO_EDICAO": "número da edição do evento",
  "DATA_EVENTO": "data e local do evento",
  "HEADLINE_PRINCIPAL": "headline com <strong> nas palavras-chave — tom de convocação",
  "SUBHEADLINE": "complemento da headline — metodologia + resultado",
  "SUBHEADLINE_DESTAQUE": "parte em negrito do subheadline",
  "TEXTO_CTA": "GARANTIR MINHA VAGA — imperativo",
  "PARA_QUEM_1": "perfil 1 do público ideal",
  "PARA_QUEM_2": "perfil 2",
  "PARA_QUEM_3": "perfil 3",
  "PARA_QUEM_4": "perfil 4",
  "TITULO_VSL": "headline antes do vídeo"
}`;

    promptsPorTemplate['vsl-sistema'] = `${dadosProduto}

VARIÁVEIS PARA PREENCHER (retorne APENAS JSON válido):
{
  "NOME_PRODUTO_LOGO": "primeira parte do nome para logo",
  "NOME_PRODUTO_LOGO_DESTAQUE": "parte colorida do logo",
  "HEADLINE_PRINCIPAL": "headline que comunica resultado + sistema",
  "SUBHEADLINE": "complemento técnico",
  "TEXTO_CTA": "QUERO ACESSAR O [NOME] — imperativo",
  "HEADLINE_DOR": "título da dor",
  "INTRO_DOR": "parágrafo de dor 2-3 linhas",
  "METRICA_NEGATIVA_1_VALOR": "número negativo — ex: 0%",
  "METRICA_NEGATIVA_1_LABEL": "label curta",
  "METRICA_NEGATIVA_2_VALOR": "segundo número negativo",
  "METRICA_NEGATIVA_2_LABEL": "label",
  "HEADLINE_TRAVAMENTO": "o que está errado",
  "TEXTO_TRAVAMENTO": "parágrafo que revela o problema real"
}`;

    const msg = await client.messages.create({
        model: "claude-sonnet-4-5",
        max_tokens: 2000,
        system: `Você é um copywriter especialista em páginas de vendas brasileiras.
Gere as variáveis de HERO, DOR e TRANSFORMAÇÃO para o template.

REGRAS:
- Use as expressoes_do_nicho do briefing nas headlines
- Headline obrigatoriamente tem número específico
- Bullets de dor: máximo 4 palavras cada, sem verbo
- PENSAMENTO_LEITOR deve ter erro ortográfico proposital: usar "oque" no lugar de "o que"
- Nunca use: "transforme sua vida", "método revolucionário", "você merece"
- Retorne APENAS o JSON. Sem markdown, sem backticks, sem explicações.`,
        messages: [{
            role: "user",
            content: promptsPorTemplate[templateId] || promptsPorTemplate['resultado-impossivel'],
        }],
    });

    const texto = msg.content[0].type === "text" ? msg.content[0].text : "{}";
    try {
        return JSON.parse(texto.match(/\{[\s\S]*\}/)?.[0] || "{}");
    } catch {
        return {};
    }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// AGENTE 2B — COPYWRITER HISTÓRIA/OFERTA/FAQ
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

async function agente2b_copywriter_oferta(
    client: Anthropic,
    estrategia: any,
    respostas: any,
    estrutura: any,
    templateId: TemplateId,
    vars2a: Record<string, string>
): Promise<Record<string, string>> {
    const tmpl = TEMPLATES[templateId];
    const corDestaque = estrutura?.cores_dominantes?.[0] || tmpl.corPadrao;

    const varsFixas = `
  "LINK_CHECKOUT": "${respostas.link_checkout || '#'}",
  "ANO": "${new Date().getFullYear()}",
  "NOME_EMPRESA": "${respostas.nome_empresa || respostas.nome_criador || ''}",
  "CNPJ": "${respostas.cnpj || ''}",
  "COR_DESTAQUE": "${corDestaque}"`;

    const dadosProduto = `BRIEFING ESTRATÉGICO:
${JSON.stringify(estrategia, null, 2)}

COPY JÁ GERADO (Agente 2A — hero, dor, transformação):
${JSON.stringify(vars2a, null, 2)}

DADOS DO PRODUTO:
Nome: ${respostas.nome_produto || respostas.nome || "Produto"}
Transformação: ${respostas.transformacao || ""}
Preço: ${respostas.preco || "R$497"}
Público: ${respostas.publico || ""}
Benefícios: ${Array.isArray(respostas.beneficios) ? respostas.beneficios.join(" | ") : respostas.beneficios || ""}
Diferencial: ${respostas.diferencial || ""}
Depoimentos: ${respostas.depoimentos || ""}
Nome do criador: ${respostas.nome_criador || respostas.nome_produto || ""}
Link checkout: ${respostas.link_checkout || "#"}
Nome empresa: ${respostas.nome_empresa || respostas.nome_criador || ""}
CNPJ: ${respostas.cnpj || ""}
Bio do criador: ${respostas.bio_criador || ""}
Conquistas: ${respostas.conquistas_lista || ""}
Objeções FAQ: ${respostas.objecoes_faq || ""}
Anos sofrendo: ${respostas.anos_sofrendo || ""}`;

    const promptsPorTemplate: Record<string, string> = {};

    promptsPorTemplate['resultado-impossivel'] = `${dadosProduto}

VARIÁVEIS PARA PREENCHER (retorne APENAS JSON válido):
{
  "NOME_PRODUTO": "nome exato do produto",
  "NOME_CRIADOR": "nome do criador",
  "HISTORIA_TITULO": "título da seção história — ex: Por que eu criei isso",
  "CREDENCIAL_1": "credencial com número específico",
  "CREDENCIAL_2": "credencial 2",
  "CREDENCIAL_3": "credencial 3",
  "HISTORIA_HUMILHACAO_BOLD": "início em negrito — ponto baixo real COM valor monetário (ex: ganhava R$X)",
  "HISTORIA_HUMILHACAO": "continuação da história de humilhação COM esforço ridículo e número (ex: Y horas por dia)",
  "HISTORIA_VIRADA": "frase de virada — ex: Até que eu descobri",
  "HISTORIA_VIRADA_DESTAQUE": "parte colorida da virada — a descoberta",
  "HISTORIA_DESCOBERTA": "parágrafo da descoberta — vago, sem revelar método",
  "RES_VALOR_1": "número resultado 1 — ex: 80k",
  "RES_LABEL_1": "label — ex: seguidores em 10 dias",
  "RES_VALOR_2": "número resultado 2 — ex: R$65k",
  "RES_LABEL_2": "label — ex: no primeiro mês",
  "RES_VALOR_3": "número resultado 3 — ex: 1M",
  "RES_LABEL_3": "label — ex: seguidores em 1 ano",
  "NUM1_VALOR": "número impactante 1 — ex: 3.200+",
  "NUM1_LABEL": "label do número 1 — ex: alunos",
  "NUM2_VALOR": "número 2 — ex: 97%",
  "NUM2_LABEL": "label — ex: aprovação",
  "NUM3_VALOR": "número 3 — ex: 30 dias",
  "NUM3_LABEL": "label — ex: garantia",
  "HISTORIA_PROVA_FINAL": "parágrafo final de validação externa — provas, eventos, prêmios",
  "PROVA_TITULO": "título da seção prova social — ex: Não acredite em mim. Acredite neles.",
  "OBJECAO_PENSAMENTO": "objeção que o público teria — entre aspas",
  "OBJECAO_RESPOSTA": "resposta EM CAIXA ALTA que quebra a objeção — começar com 'É AÍ QUE VOCÊ SE ENGANA.'",
  "OFERTA_TITULO": "título da oferta — nome do produto + benefício principal",
  "PRECO_DE": "preço âncora riscado — pelo menos 3x o preço real — ex: R$997",
  "PRECO_PARCELADO": "preço parcelado grande — ex: 12x de R$29",
  "PRECO_AVISTA": "preço à vista — ex: R$297,00",
  "CTA_OFERTA": "texto do botão de compra — ex: QUERO ACESSO AGORA",
  "CTA_OFERTA_SUB": "microcopy abaixo — ex: pagamento 100% seguro",
  "GARANTIA_DIAS": "número de dias da garantia — ex: 7",
  "GARANTIA_TEXTO": "texto da garantia — ex: Se não gostar, devolvemos 100%.",
  "ESCOLHA_TITULO": "título seção escolha — ex: Você tem duas opções agora",
  "OPCAO_A": "continuar na dor — específico",
  "OPCAO_B": "resultado desejado com verbo de ação",
  "DECISAO": "frase de decisão — ex: A escolha é sua.",
  "URGENCIA_BOLD": "urgência em negrito — ex: Mas essa condição não vai durar.",
  "URGENCIA": "complemento — ex: O preço volta ao normal em breve.",
  "CTA_FINAL": "texto do último botão CTA — ex: GARANTIR MINHA VAGA",
  "FAQ_TITULO": "Perguntas frequentes",
  "FAQ_1_PERGUNTA": "usar objecoes_principais[0] do briefing como base",
  "FAQ_1_RESPOSTA": "resposta direta e confiante",
  "FAQ_2_PERGUNTA": "usar objecoes_principais[1] do briefing como base",
  "FAQ_2_RESPOSTA": "resposta que transforma dúvida em razão para comprar",
  "FAQ_3_PERGUNTA": "terceira objeção — ex: funciona pra mim?",
  "FAQ_3_RESPOSTA": "resposta empática mas firme",
  "FAQ_4_PERGUNTA": "quarta objeção — ex: tem garantia?",
  "FAQ_4_RESPOSTA": "resposta que gera segurança",${varsFixas}
}`;

    promptsPorTemplate['autoridade-premium'] = `${dadosProduto}

VARIÁVEIS PARA PREENCHER (retorne APENAS JSON válido):
{
  "NOME_PRODUTO": "nome exato",
  "NOME_CRIADOR": "nome completo",
  "TITULO_OFERTA": "nome do produto + edição",
  "NOTA_PAGAMENTO": "nota sobre parcelamento",
  "SUBTITULO_CRIADOR": "tag curta — ex: Mentor · Escritor",
  "NOME_CRIADOR_PRIMEIRO": "primeiro nome",
  "NOME_CRIADOR_SOBRENOME": "sobrenome (dourado)",
  "NC_VALOR_1": "número 1 — ex: 1M+",
  "NC_LABEL_1": "label — ex: alunos",
  "NC_VALOR_2": "ex: 35",
  "NC_LABEL_2": "ex: livros publicados",
  "NC_VALOR_3": "ex: 20M+",
  "NC_LABEL_3": "ex: views/mês",
  "BIO_CRIADOR": "parágrafo de bio — 2-3 linhas",
  "CONQUISTA_1": "conquista 1 com traço",
  "CONQUISTA_2": "conquista 2",
  "CONQUISTA_3": "conquista 3",
  "CONQUISTA_4": "conquista 4",
  "CONQUISTA_5": "conquista 5",
  "FAQ_P_1": "objeção 1",
  "FAQ_R_1": "resposta 1",
  "FAQ_P_2": "objeção 2",
  "FAQ_R_2": "resposta 2",
  "FAQ_P_3": "objeção 3",
  "FAQ_R_3": "resposta 3",
  "FAQ_P_4": "objeção 4",
  "FAQ_R_4": "resposta 4",
  "FAQ_P_5": "objeção 5",
  "FAQ_R_5": "resposta 5",
  "FAQ_P_6": "objeção 6",
  "FAQ_R_6": "resposta 6",
  "TITULO_CTA_FINAL": "headline do CTA final",
  "SUBTITULO_CTA_FINAL": "urgência com elegância",
  "PRECO_PARCELADO": "ex: 12x de R$197",
  "PRECO_AVISTA": "ex: 1.997,00",${varsFixas}
}`;

    promptsPorTemplate['vsl-sistema'] = `${dadosProduto}

VARIÁVEIS PARA PREENCHER (retorne APENAS JSON válido):
{
  "NOME_PRODUTO": "nome exato",
  "NOME_CRIADOR": "nome do criador",
  "ANOS_NUMERO": "número de anos sofrendo",
  "HEADLINE_HISTORIA": "título ao lado do número",
  "TEXTO_HISTORIA": "corpo da história",
  "VIRADA_FRASE": "frase de virada curta",
  "VIRADA_CONTEXTO": "contexto com número",
  "DESCOBERTA_1": "primeira descoberta",
  "DESCOBERTA_2": "segunda descoberta",
  "DESCOBERTA_3": "terceira descoberta",
  "DESCOBERTA_4": "quarta descoberta",
  "RESULTADO_FRASE_1": "início do resultado",
  "RESULTADO_DESTAQUE": "parte em destaque",
  "RESULTADO_FRASE_2": "complemento",
  "RESULTADO_SUB": "detalhe",
  "HEADLINE_PROVA": "frase antes da prova social",
  "SUB_PROVA": "subtítulo",
  "HEADLINE_RECEBE": "título — o que recebe",
  "RECEBE_1": "benefício 1",
  "RECEBE_2": "benefício 2",
  "RECEBE_3": "benefício 3",
  "RECEBE_4": "benefício 4",
  "RECEBE_5": "benefício 5",
  "HEADLINE_APP": "título seção app/ferramenta",
  "HEADLINE_APP_DESTAQUE": "parte colorida",
  "TEXTO_APP": "descrição do app",
  "HEADLINE_PARA_QUEM": "título — para quem",
  "PUBLICO_1": "perfil 1",
  "PUBLICO_2": "perfil 2",
  "PUBLICO_3": "perfil 3",
  "PUBLICO_4": "perfil 4",
  "PUBLICO_5": "perfil 5",
  "PUBLICO_6": "perfil 6",
  "PUBLICO_7": "perfil 7",
  "PARA_QUEM_FINAL": "frase de encerramento",
  "PRECO_PARCELA": "valor da parcela sem R$",
  "PRECO_AVISTA": "valor à vista sem R$",
  "PERIODO_ACESSO": "período (ex: ano)",
  "TIPO_ACESSO": "ex: Acesso anual",
  "GARANTIA_DIAS": "número de dias",
  "HEADLINE_GARANTIA": "título da garantia",
  "TEXTO_GARANTIA": "texto da garantia",
  "FAQ_P_1": "objeção 1",
  "FAQ_R_1": "resposta 1",
  "FAQ_P_2": "objeção 2",
  "FAQ_R_2": "resposta 2",
  "FAQ_P_3": "objeção 3",
  "FAQ_R_3": "resposta 3",
  "FAQ_P_4": "objeção 4",
  "FAQ_R_4": "resposta 4",${varsFixas}
}`;

    const msg = await client.messages.create({
        model: "claude-sonnet-4-5",
        max_tokens: 3000,
        system: `Você é um copywriter especialista em páginas de vendas brasileiras.
Gere as variáveis de HISTÓRIA, OFERTA, FAQ e RODAPÉ para o template.
Você já recebe o copy do hero/dor/transformação gerado pelo Agente 2A — mantenha consistência de tom.

REGRAS DA HISTÓRIA:
1. Humilhação com valor monetário (ex: "ganhava R$X")
2. Esforço ridículo com número (ex: "Y horas por dia")
3. Descoberta vaga sem revelar o método
4. Resultado com 3 números na mesma frase

OBJECAO_RESPOSTA em caixa alta, tom agressivo, começa com "É AÍ QUE VOCÊ SE ENGANA."

FAQ deve usar as objecoes_principais do briefing como base para as perguntas.

PRECO_DE deve ser pelo menos 3x maior que PRECO_AVISTA para ancoragem.

Nunca use: "transforme sua vida", "método revolucionário", "você merece"
Retorne APENAS o JSON. Sem markdown, sem backticks, sem explicações.`,
        messages: [{
            role: "user",
            content: promptsPorTemplate[templateId] || promptsPorTemplate['resultado-impossivel'],
        }],
    });

    const texto = msg.content[0].type === "text" ? msg.content[0].text : "{}";
    try {
        return JSON.parse(texto.match(/\{[\s\S]*\}/)?.[0] || "{}");
    } catch {
        return {};
    }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// AGENTE 3 — VALIDADOR (Haiku)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

async function agente3_validador(
    client: Anthropic,
    variaveis: Record<string, string>,
    templateId: TemplateId
): Promise<{
    aprovado: boolean;
    problemas: string[];
    campos_corrigir: Record<string, string>;
}> {
    const checks: string[] = [];
    const campos_corrigir: Record<string, string> = {};

    // Check 1: Headline tem número específico
    const headline = (variaveis.HEADLINE_LINHA1 || '') + (variaveis.HEADLINE_DESTAQUE || '') + (variaveis.HEADLINE_LINHA2 || '') + (variaveis.HEADLINE_PRINCIPAL || '');
    if (!/\d/.test(headline)) {
        checks.push("Headline sem número específico");
        campos_corrigir.HEADLINE_DESTAQUE = "Deve conter número específico (ex: R$10k, 3.200+, 97%)";
    }

    // Check 2: Campos com {{PLACEHOLDER}} vazio
    const templateVars = getVariaveisTemplate(templateId);
    for (const v of templateVars) {
        if (!variaveis[v] || variaveis[v].includes("{{")) {
            if (!['ANO', 'LINK_CHECKOUT', 'NOME_EMPRESA', 'CNPJ', 'COR_DESTAQUE'].includes(v)) {
                checks.push(`Campo ${v} vazio ou com placeholder`);
                campos_corrigir[v] = "Campo vazio — precisa de conteúdo real";
            }
        }
    }

    // Check 3: Pontos duplos ".."
    for (const [k, v] of Object.entries(variaveis)) {
        if (typeof v === 'string' && v.includes("..") && !v.includes("...")) {
            checks.push(`${k} contém ".." (pontos duplos)`);
            campos_corrigir[k] = "Contém '..' — remover ponto extra";
        }
    }

    // Check 4: NOME_CRIADOR diferente de NOME_PRODUTO
    if (variaveis.NOME_CRIADOR && variaveis.NOME_PRODUTO &&
        variaveis.NOME_CRIADOR.toLowerCase() === variaveis.NOME_PRODUTO.toLowerCase()) {
        checks.push("NOME_CRIADOR é igual a NOME_PRODUTO");
        campos_corrigir.NOME_CRIADOR = "Deve ser o nome da PESSOA, não do produto";
    }

    // Check 5: História tem valor monetário
    const historia = (variaveis.HISTORIA_HUMILHACAO_BOLD || '') + (variaveis.HISTORIA_HUMILHACAO || '');
    if (historia && !/R\$|reais|\d+k|\d+mil/i.test(historia)) {
        checks.push("História sem valor monetário concreto");
        campos_corrigir.HISTORIA_HUMILHACAO_BOLD = "Deve conter valor monetário (ex: R$X, Xk)";
    }

    // Check 6: Bullets de dor com mais de 4 palavras
    for (let i = 1; i <= 4; i++) {
        const bullet = variaveis[`BULLET_DOR_${i}`];
        if (bullet && bullet.trim().split(/\s+/).length > 4) {
            checks.push(`BULLET_DOR_${i} tem mais de 4 palavras`);
            campos_corrigir[`BULLET_DOR_${i}`] = "Máximo 4 palavras, sem verbo";
        }
    }

    return {
        aprovado: checks.length === 0,
        problemas: checks,
        campos_corrigir,
    };
}

// Corrigir campos com Agente 2B (loop de correção)
async function corrigirCampos(
    client: Anthropic,
    variaveis: Record<string, string>,
    campos_corrigir: Record<string, string>
): Promise<Record<string, string>> {
    const camposStr = Object.entries(campos_corrigir)
        .map(([k, v]) => `"${k}": "${v}"`)
        .join(",\n  ");

    const msg = await client.messages.create({
        model: "claude-haiku-4-5",
        max_tokens: 1500,
        system: `Você é um copywriter corretor. Recebe campos com problemas e deve corrigir.
Retorne APENAS um JSON com os campos corrigidos. Sem markdown, sem backticks.`,
        messages: [{
            role: "user",
            content: `CONTEXTO DO PRODUTO (copy atual):
${JSON.stringify(variaveis, null, 2)}

CAMPOS COM PROBLEMA (corrigir apenas estes):
{
  ${camposStr}
}

Retorne APENAS um JSON com os campos corrigidos. Ex:
{ "HEADLINE_DESTAQUE": "R$10k por mês", "BULLET_DOR_1": "Conta no vermelho" }`,
        }],
    });

    const texto = msg.content[0].type === "text" ? msg.content[0].text : "{}";
    try {
        return JSON.parse(texto.match(/\{[\s\S]*\}/)?.[0] || "{}");
    } catch {
        return {};
    }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// COR DESTAQUE (determinístico)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function extrairCorDestaque(estrutura: any, templateId: TemplateId): string {
    const tmpl = TEMPLATES[templateId];
    const cores = estrutura?.cores_dominantes;
    if (Array.isArray(cores) && cores.length > 0) {
        const cor = cores[0];
        if (/^#[0-9a-fA-F]{6}$/.test(cor)) return cor;
    }
    return tmpl.corPadrao;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// AGENTE 4 — MONTADOR (determinístico)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function agente4_montador(
    templateId: TemplateId,
    variaveis: Record<string, string>
): string {
    const templateHtml = getTemplate(templateId);
    return preencherTemplate(templateHtml, variaveis, templateId);
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ORQUESTRADOR PRINCIPAL
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export async function POST(request: NextRequest) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!aiRateLimit(ip)) {
        return NextResponse.json({ error: "Limite atingido (5/hora)" }, { status: 429 });
    }
    if (!validateOrigin(request)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
        return NextResponse.json({ error: "ANTHROPIC_API_KEY não configurada" }, { status: 500 });
    }

    let body: any;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
    }

    const { sessionId, estrutura, respostas, template_id } = body;
    if (!sessionId || !respostas) {
        return NextResponse.json({ error: "Dados incompletos" }, { status: 400 });
    }

    const client = new Anthropic({ apiKey });

    // Template a usar — vem do body ou default
    const templateId: TemplateId = (template_id && template_id in TEMPLATES)
        ? template_id as TemplateId
        : 'resultado-impossivel';

    // SSE stream de progresso
    const stream = new ReadableStream({
        async start(controller) {
            const enviar = (etapa: string, progresso: number) => {
                try {
                    controller.enqueue(
                        new TextEncoder().encode(
                            "data: " + JSON.stringify({ etapa, progresso }) + "\n\n"
                        )
                    );
                } catch { /* stream closed */ }
            };

            try {
                // PASSO 1 — Agente 1: Estrategista
                enviar("🧠 Definindo estratégia e tom de voz...", 10);
                const estrategia = await agente1_estrategista(client, estrutura || {}, respostas);

                // PASSO 2 — Agente 2A: Copywriter Hero/Dor/Transformação
                enviar("✍️ Escrevendo headline e seções de dor...", 25);
                const vars2a = await agente2a_copywriter_hero(client, estrategia, respostas, estrutura || {}, templateId);

                // PASSO 3 — Agente 2B: Copywriter História/Oferta/FAQ
                enviar("✍️ Escrevendo história e oferta...", 45);
                const vars2b = await agente2b_copywriter_oferta(client, estrategia, respostas, estrutura || {}, templateId, vars2a);

                // Merge all variables (2A + 2B)
                const variaveis: Record<string, string> = { ...vars2a, ...vars2b };

                // PASSO 4 — Agente 3: Validador
                enviar("🔍 Validando qualidade do copy...", 65);
                const validacao = await agente3_validador(client, variaveis, templateId);

                if (!validacao.aprovado) {
                    console.log("VALIDAÇÃO FALHOU:", validacao.problemas);

                    // Loop de correção (máximo 1x)
                    enviar("🔄 Corrigindo campos com problema...", 72);
                    const correcoes = await corrigirCampos(client, variaveis, validacao.campos_corrigir);
                    Object.assign(variaveis, correcoes);

                    // Revalidar
                    const revalidacao = await agente3_validador(client, variaveis, templateId);
                    if (!revalidacao.aprovado) {
                        console.warn("VALIDAÇÃO AINDA COM PROBLEMAS (seguindo mesmo assim):", revalidacao.problemas);
                    }
                }

                // Garantir variáveis fixas
                const corDestaque = extrairCorDestaque(estrutura || {}, templateId);
                variaveis.COR_DESTAQUE = variaveis.COR_DESTAQUE || corDestaque;
                variaveis.ANO = variaveis.ANO || String(new Date().getFullYear());
                variaveis.LINK_CHECKOUT = variaveis.LINK_CHECKOUT || respostas.link_checkout || '#';
                variaveis.NOME_EMPRESA = variaveis.NOME_EMPRESA || respostas.nome_empresa || respostas.nome_criador || '';
                variaveis.CNPJ = variaveis.CNPJ || respostas.cnpj || '';

                // PASSO 5 — Agente 4: Montador
                enviar("🔧 Montando sua página...", 80);
                const htmlFinal = agente4_montador(templateId, variaveis);

                // Salvar no Supabase
                enviar("💾 Salvando página...", 90);
                const supabase = getSupabaseServer();
                const bucketName = process.env.STORAGE_BUCKET_NAME || "pages-storage";
                const storagePath = "pages/" + sessionId + "/index.html";

                const htmlBuffer = Buffer.from(htmlFinal, "utf-8");
                const { error: uploadError } = await supabase.storage
                    .from(bucketName)
                    .upload(storagePath, htmlBuffer, {
                        contentType: "text/html",
                        upsert: true,
                    });

                if (uploadError) {
                    console.error("Upload error:", uploadError);
                    controller.enqueue(
                        new TextEncoder().encode(
                            "data: " + JSON.stringify({ erro: "Falha ao salvar página" }) + "\n\n"
                        )
                    );
                    controller.close();
                    return;
                }

                // Create page record
                const pageName = respostas.nome_produto || respostas.nome
                    ? (respostas.nome_produto || respostas.nome) + " — Página de Vendas"
                    : "Minha Página de Vendas";

                const { data: page, error: pageError } = await supabase
                    .from("pages")
                    .insert({
                        session_id: sessionId,
                        name: pageName,
                        storage_path: storagePath,
                    })
                    .select("id")
                    .single();

                if (pageError || !page) {
                    console.error("Page insert error:", pageError);
                    controller.enqueue(
                        new TextEncoder().encode(
                            "data: " + JSON.stringify({ erro: "Falha ao registrar página" }) + "\n\n"
                        )
                    );
                    controller.close();
                    return;
                }

                // Update session
                await supabase
                    .from("sessions")
                    .update({ respostas, status: "generated" })
                    .eq("id", sessionId);

                // Concluído!
                enviar("✅ Página pronta!", 100);
                controller.enqueue(
                    new TextEncoder().encode(
                        "data: " + JSON.stringify({ concluido: true, pageId: page.id }) + "\n\n"
                    )
                );
            } catch (err: any) {
                console.error("Erro nos agentes:", err);
                controller.enqueue(
                    new TextEncoder().encode(
                        "data: " + JSON.stringify({ erro: err.message || "Erro nos agentes" }) + "\n\n"
                    )
                );
            } finally {
                controller.close();
            }
        },
    });

    return new Response(stream, {
        headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        },
    });
}
