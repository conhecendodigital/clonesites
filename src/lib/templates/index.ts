export const TEMPLATES = {
    'resultado-impossivel': {
        id: 'resultado-impossivel',
        nome: 'Resultado Impossível',
        descricao: 'Para produtos que ensinam uma habilidade onde o público já tentou e não conseguiu.',
        arquivo: 'template-resultado-impossivel.html',
        corPadrao: '#22c55e',
        corHoverPadrao: '#16a34a',
        variaveis: [
            'NOME_PRODUTO', 'NOME_CRIADOR',
            'BADGE_TEXTO', 'HEADLINE_LINHA1', 'HEADLINE_DESTAQUE', 'HEADLINE_LINHA2',
            'SUBHEADLINE', 'SUBHEADLINE_BOLD',
            'CTA_HERO', 'CTA_SUB',
            'NUM1_VALOR', 'NUM1_LABEL', 'NUM2_VALOR', 'NUM2_LABEL', 'NUM3_VALOR', 'NUM3_LABEL',
            'DOR_INTRO', 'DOR_INTRO_DESTAQUE', 'DOR_CONTEXTO',
            'BULLET_DOR_1', 'BULLET_DOR_2', 'BULLET_DOR_3', 'BULLET_DOR_4',
            'PENSAMENTO_LEITOR', 'PENSAMENTO_LEITOR_2',
            'TRANSFORMACAO_TITULO',
            'AQUI_1', 'AQUI_2', 'AQUI_3', 'AQUI_4', 'AQUI_5',
            'LA_1', 'LA_2', 'LA_3', 'LA_4', 'LA_5',
            'HISTORIA_TITULO', 'CREDENCIAL_1', 'CREDENCIAL_2', 'CREDENCIAL_3',
            'HISTORIA_HUMILHACAO_BOLD', 'HISTORIA_HUMILHACAO',
            'HISTORIA_VIRADA', 'HISTORIA_VIRADA_DESTAQUE', 'HISTORIA_DESCOBERTA',
            'RES_VALOR_1', 'RES_LABEL_1', 'RES_VALOR_2', 'RES_LABEL_2', 'RES_VALOR_3', 'RES_LABEL_3',
            'HISTORIA_PROVA_FINAL',
            'PROVA_TITULO', 'OBJECAO_PENSAMENTO', 'OBJECAO_RESPOSTA',
            'OFERTA_TITULO', 'PRECO_DE', 'PRECO_PARCELADO', 'PRECO_AVISTA',
            'CTA_OFERTA', 'CTA_OFERTA_SUB', 'LINK_CHECKOUT',
            'GARANTIA_DIAS', 'GARANTIA_TEXTO',
            'ESCOLHA_TITULO', 'OPCAO_A', 'OPCAO_B',
            'DECISAO', 'URGENCIA_BOLD', 'URGENCIA', 'CTA_FINAL',
            'FAQ_TITULO',
            'FAQ_1_PERGUNTA', 'FAQ_1_RESPOSTA',
            'FAQ_2_PERGUNTA', 'FAQ_2_RESPOSTA',
            'FAQ_3_PERGUNTA', 'FAQ_3_RESPOSTA',
            'FAQ_4_PERGUNTA', 'FAQ_4_RESPOSTA',
            'ANO', 'NOME_EMPRESA', 'CNPJ',
            'COR_DESTAQUE'
        ]
    },
    'autoridade-premium': {
        id: 'autoridade-premium',
        nome: 'Autoridade Premium Dark',
        descricao: 'Para evento presencial ou imersão de alto ticket. Criador é a autoridade central. Fundo escuro, detalhes dourados.',
        arquivo: 'template-autoridade-premium.html',
        corPadrao: '#c9a84c',
        corHoverPadrao: '#e8c97a',
        variaveis: [
            'NOME_PRODUTO', 'NOME_CRIADOR', 'HEADLINE_PRINCIPAL', 'TEXTO_CTA',
            'BADGE_TOPO', 'NUMERO_EDICAO', 'DATA_EVENTO',
            'SUBHEADLINE', 'SUBHEADLINE_DESTAQUE',
            'PARA_QUEM_1', 'PARA_QUEM_2', 'PARA_QUEM_3', 'PARA_QUEM_4',
            'TITULO_VSL', 'TITULO_OFERTA', 'NOTA_PAGAMENTO',
            'SUBTITULO_CRIADOR', 'NOME_CRIADOR_PRIMEIRO', 'NOME_CRIADOR_SOBRENOME',
            'NC_VALOR_1', 'NC_LABEL_1', 'NC_VALOR_2', 'NC_LABEL_2', 'NC_VALOR_3', 'NC_LABEL_3',
            'BIO_CRIADOR',
            'CONQUISTA_1', 'CONQUISTA_2', 'CONQUISTA_3', 'CONQUISTA_4', 'CONQUISTA_5',
            'FAQ_P_1', 'FAQ_R_1', 'FAQ_P_2', 'FAQ_R_2', 'FAQ_P_3', 'FAQ_R_3',
            'FAQ_P_4', 'FAQ_R_4', 'FAQ_P_5', 'FAQ_R_5', 'FAQ_P_6', 'FAQ_R_6',
            'TITULO_CTA_FINAL', 'SUBTITULO_CTA_FINAL',
            'PRECO_PARCELADO', 'PRECO_AVISTA', 'LINK_CHECKOUT',
            'ANO', 'NOME_EMPRESA', 'CNPJ',
            'COR_DESTAQUE'
        ]
    },
    'vsl-sistema': {
        id: 'vsl-sistema',
        nome: 'VSL + Prova de Sistema',
        descricao: 'Para produto digital (curso, método, app) com história de sistema testado. Tom direto e técnico. "Não é sorte, é ciência."',
        arquivo: 'template-vsl-sistema.html',
        corPadrao: '#e63946',
        corHoverPadrao: '#c1121f',
        variaveis: [
            'NOME_PRODUTO', 'NOME_CRIADOR', 'HEADLINE_PRINCIPAL', 'SUBHEADLINE', 'TEXTO_CTA',
            'NOME_PRODUTO_LOGO', 'NOME_PRODUTO_LOGO_DESTAQUE',
            'HEADLINE_DOR', 'INTRO_DOR',
            'METRICA_NEGATIVA_1_VALOR', 'METRICA_NEGATIVA_1_LABEL',
            'METRICA_NEGATIVA_2_VALOR', 'METRICA_NEGATIVA_2_LABEL',
            'HEADLINE_TRAVAMENTO', 'TEXTO_TRAVAMENTO',
            'ANOS_NUMERO', 'HEADLINE_HISTORIA', 'TEXTO_HISTORIA',
            'VIRADA_FRASE', 'VIRADA_CONTEXTO',
            'DESCOBERTA_1', 'DESCOBERTA_2', 'DESCOBERTA_3', 'DESCOBERTA_4',
            'RESULTADO_FRASE_1', 'RESULTADO_DESTAQUE', 'RESULTADO_FRASE_2', 'RESULTADO_SUB',
            'HEADLINE_PROVA', 'SUB_PROVA',
            'HEADLINE_RECEBE', 'RECEBE_1', 'RECEBE_2', 'RECEBE_3', 'RECEBE_4', 'RECEBE_5',
            'HEADLINE_APP', 'HEADLINE_APP_DESTAQUE', 'TEXTO_APP',
            'HEADLINE_PARA_QUEM',
            'PUBLICO_1', 'PUBLICO_2', 'PUBLICO_3', 'PUBLICO_4',
            'PUBLICO_5', 'PUBLICO_6', 'PUBLICO_7',
            'PARA_QUEM_FINAL',
            'PRECO_PARCELA', 'PRECO_AVISTA', 'PERIODO_ACESSO', 'TIPO_ACESSO',
            'LINK_CHECKOUT',
            'GARANTIA_DIAS', 'HEADLINE_GARANTIA', 'TEXTO_GARANTIA',
            'FAQ_P_1', 'FAQ_R_1', 'FAQ_P_2', 'FAQ_R_2', 'FAQ_P_3', 'FAQ_R_3', 'FAQ_P_4', 'FAQ_R_4',
            'ANO', 'NOME_EMPRESA', 'CNPJ',
            'COR_DESTAQUE'
        ]
    }
}

export type TemplateId = keyof typeof TEMPLATES

export function getTemplate(id: TemplateId): string {
    const fs = require('fs')
    const path = require('path')
    const filePath = path.join(process.cwd(), 'src/lib/templates', TEMPLATES[id].arquivo)
    return fs.readFileSync(filePath, 'utf-8')
}

export function getVariaveisTemplate(id: TemplateId): string[] {
    return TEMPLATES[id].variaveis
}

export function preencherTemplate(html: string, variaveis: Record<string, string>, templateId: TemplateId): string {
    let resultado = html
    const tmpl = TEMPLATES[templateId]
    // Preencher cor de destaque primeiro (afeta CSS)
    if (variaveis.COR_DESTAQUE) {
        resultado = resultado.replace(new RegExp(escapeRegex(tmpl.corPadrao), 'g'), variaveis.COR_DESTAQUE)
        resultado = resultado.replace(new RegExp(escapeRegex(tmpl.corHoverPadrao), 'g'), ajustarHover(variaveis.COR_DESTAQUE))
    }
    // Preencher todas as variáveis {{PLACEHOLDER}}
    Object.entries(variaveis).forEach(([chave, valor]) => {
        const regex = new RegExp(`\\{\\{${chave}\\}\\}`, 'g')
        resultado = resultado.replace(regex, valor || '')
    })

    // Verificação final: detectar campos vazios restantes
    const camposVazios = resultado.match(/\{\{[A-Z0-9_]+\}\}/g)
    if (camposVazios && camposVazios.length > 0) {
        const unicos = [...new Set(camposVazios)]
        console.log("CAMPOS VAZIOS:", unicos)
        // Substituir por string vazia para não aparecer na página final
        resultado = resultado.replace(/\{\{[A-Z0-9_]+\}\}/g, '')
    }

    return resultado
}

function escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function ajustarHover(hex: string): string {
    // Escurece 15% a cor para o hover
    try {
        const r = parseInt(hex.slice(1, 3), 16)
        const g = parseInt(hex.slice(3, 5), 16)
        const b = parseInt(hex.slice(5, 7), 16)
        const darken = (v: number) => Math.max(0, Math.round(v * 0.85))
        return `#${darken(r).toString(16).padStart(2, '0')}${darken(g).toString(16).padStart(2, '0')}${darken(b).toString(16).padStart(2, '0')}`
    } catch {
        return hex
    }
}
