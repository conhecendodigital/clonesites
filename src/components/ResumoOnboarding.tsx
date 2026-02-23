"use client";
import { useState } from "react";

interface ResumoProduto {
    nome_produto: string;
    headline_sugerida: string;
    transformacao: string;
    preco: string;
    publico: string;
    beneficios: string[];
    diferencial: string;
    depoimentos: string;
    observacoes: string;
}

interface ResumoOnboardingProps {
    dados: ResumoProduto;
    onConfirmar: (dadosEditados: ResumoProduto) => void;
    onVoltar: () => void;
    carregando: boolean;
}

export function ResumoOnboarding({
    dados,
    onConfirmar,
    onVoltar,
    carregando,
}: ResumoOnboardingProps) {
    const [editado, setEditado] = useState<ResumoProduto>({
        nome_produto: dados.nome_produto || "",
        headline_sugerida: dados.headline_sugerida || "",
        transformacao: dados.transformacao || "",
        preco: dados.preco || "",
        publico: dados.publico || "",
        beneficios: Array.isArray(dados.beneficios) ? dados.beneficios : [],
        diferencial: dados.diferencial || "",
        depoimentos: dados.depoimentos || "Nenhum informado",
        observacoes: dados.observacoes || "",
    });

    function atualizar(campo: keyof ResumoProduto, valor: any) {
        setEditado((prev) => ({ ...prev, [campo]: valor }));
    }

    function atualizarBeneficio(idx: number, valor: string) {
        const novos = [...editado.beneficios];
        novos[idx] = valor;
        atualizar("beneficios", novos);
    }

    function adicionarBeneficio() {
        atualizar("beneficios", [...editado.beneficios, ""]);
    }

    function removerBeneficio(idx: number) {
        atualizar(
            "beneficios",
            editado.beneficios.filter((_, i) => i !== idx)
        );
    }

    const campoStyle: React.CSSProperties = {
        width: "100%",
        background: "#0f0f1a",
        border: "1px solid #7c3aed",
        color: "white",
        borderRadius: 6,
        padding: "6px 10px",
        fontSize: 13,
        fontFamily: "Inter, sans-serif",
        outline: "none",
        boxSizing: "border-box",
    };

    const labelStyle: React.CSSProperties = {
        color: "#6b7280",
        fontSize: 11,
        fontWeight: 600,
        textTransform: "uppercase",
        letterSpacing: "0.05em",
        marginBottom: 4,
        display: "block",
    };

    const cardStyle: React.CSSProperties = {
        background: "#1a1a2e",
        border: "1px solid #2a2a4a",
        borderRadius: 10,
        padding: "14px 16px",
        marginBottom: 10,
    };

    return (
        <div
            style={{
                maxWidth: 600,
                margin: "0 auto",
                padding: "24px 16px",
                fontFamily: "Inter, sans-serif",
            }}
        >
            {/* Header */}
            <div style={{ textAlign: "center", marginBottom: 28 }}>
                <div
                    style={{
                        display: "inline-block",
                        background: "linear-gradient(135deg, #7c3aed20, #2563eb20)",
                        border: "1px solid #7c3aed40",
                        borderRadius: 50,
                        padding: "6px 16px",
                        marginBottom: 12,
                    }}
                >
                    <span style={{ color: "#a78bfa", fontSize: 12, fontWeight: 600 }}>
                        ✨ IA organizou suas respostas
                    </span>
                </div>
                <h2
                    style={{
                        color: "white",
                        fontSize: 22,
                        fontWeight: 700,
                        margin: "0 0 8px",
                    }}
                >
                    Revise antes de gerar
                </h2>
                <p style={{ color: "#6b7280", fontSize: 14, margin: 0 }}>
                    Clique em qualquer campo para editar
                </p>
            </div>

            {/* Aviso se tiver observações */}
            {editado.observacoes && (
                <div
                    style={{
                        background: "#2d1b00",
                        border: "1px solid #92400e",
                        borderRadius: 8,
                        padding: "10px 14px",
                        marginBottom: 16,
                        display: "flex",
                        gap: 8,
                        alignItems: "flex-start",
                    }}
                >
                    <span>⚠️</span>
                    <p style={{ color: "#fbbf24", fontSize: 13, margin: 0 }}>
                        {editado.observacoes}
                    </p>
                </div>
            )}

            {/* Nome do produto */}
            <div style={cardStyle}>
                <label style={labelStyle}>Nome do produto</label>
                <input
                    type="text"
                    value={editado.nome_produto}
                    onChange={(e) => atualizar("nome_produto", e.target.value)}
                    style={campoStyle}
                />
            </div>

            {/* Headline sugerida */}
            <div
                style={{
                    ...cardStyle,
                    background: "linear-gradient(135deg, #1a1030, #1a1a2e)",
                    border: "1px solid #7c3aed40",
                }}
            >
                <label style={{ ...labelStyle, color: "#a78bfa" }}>
                    💡 Headline sugerida pela IA
                </label>
                <input
                    type="text"
                    value={editado.headline_sugerida}
                    onChange={(e) => atualizar("headline_sugerida", e.target.value)}
                    style={{ ...campoStyle, fontSize: 15, fontWeight: 600 }}
                />
                <p
                    style={{
                        color: "#4b5563",
                        fontSize: 11,
                        marginTop: 6,
                        marginBottom: 0,
                    }}
                >
                    Esta será a frase principal do hero da página
                </p>
            </div>

            {/* Transformação */}
            <div style={cardStyle}>
                <label style={labelStyle}>Transformação principal</label>
                <textarea
                    value={editado.transformacao}
                    onChange={(e) => atualizar("transformacao", e.target.value)}
                    rows={2}
                    style={{ ...campoStyle, resize: "vertical" }}
                />
            </div>

            {/* Preço + Público — lado a lado */}
            <div
                style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 10,
                    marginBottom: 10,
                }}
            >
                <div style={cardStyle}>
                    <label style={labelStyle}>Preço</label>
                    <input
                        type="text"
                        value={editado.preco}
                        onChange={(e) => atualizar("preco", e.target.value)}
                        style={campoStyle}
                    />
                </div>
                <div style={cardStyle}>
                    <label style={labelStyle}>Público-alvo</label>
                    <input
                        type="text"
                        value={editado.publico}
                        onChange={(e) => atualizar("publico", e.target.value)}
                        style={campoStyle}
                    />
                </div>
            </div>

            {/* Benefícios */}
            <div style={cardStyle}>
                <label style={labelStyle}>Benefícios</label>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {editado.beneficios.map((b, i) => (
                        <div key={i} style={{ display: "flex", gap: 6 }}>
                            <input
                                type="text"
                                value={b}
                                onChange={(e) => atualizarBeneficio(i, e.target.value)}
                                style={{ ...campoStyle, flex: 1 }}
                            />
                            <button
                                onClick={() => removerBeneficio(i)}
                                style={{
                                    background: "#3f1010",
                                    border: "1px solid #7f1d1d",
                                    color: "#fca5a5",
                                    borderRadius: 6,
                                    padding: "4px 8px",
                                    cursor: "pointer",
                                    fontSize: 14,
                                    flexShrink: 0,
                                }}
                            >
                                ×
                            </button>
                        </div>
                    ))}
                    <button
                        onClick={adicionarBeneficio}
                        style={{
                            background: "transparent",
                            border: "1px dashed #2a2a4a",
                            color: "#6b7280",
                            borderRadius: 6,
                            padding: "6px",
                            cursor: "pointer",
                            fontSize: 13,
                            width: "100%",
                            marginTop: 4,
                        }}
                    >
                        + Adicionar benefício
                    </button>
                </div>
            </div>

            {/* Diferencial */}
            <div style={cardStyle}>
                <label style={labelStyle}>Diferencial</label>
                <input
                    type="text"
                    value={editado.diferencial}
                    onChange={(e) => atualizar("diferencial", e.target.value)}
                    style={campoStyle}
                />
            </div>

            {/* Depoimentos */}
            <div style={cardStyle}>
                <label style={labelStyle}>Depoimentos</label>
                <textarea
                    value={editado.depoimentos}
                    onChange={(e) => atualizar("depoimentos", e.target.value)}
                    rows={3}
                    placeholder="Nenhum informado"
                    style={{ ...campoStyle, resize: "vertical" }}
                />
            </div>

            {/* Botões */}
            <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
                <button
                    onClick={onVoltar}
                    disabled={carregando}
                    style={{
                        flex: 1,
                        background: "transparent",
                        border: "1px solid #2a2a4a",
                        color: "#9ca3af",
                        borderRadius: 10,
                        padding: "14px",
                        cursor: "pointer",
                        fontSize: 14,
                    }}
                >
                    ← Refazer perguntas
                </button>
                <button
                    onClick={() => onConfirmar(editado)}
                    disabled={carregando || !editado.nome_produto}
                    style={{
                        flex: 2,
                        background: carregando
                            ? "#374151"
                            : "linear-gradient(135deg, #7c3aed, #2563eb)",
                        border: "none",
                        color: "white",
                        borderRadius: 10,
                        padding: "14px",
                        cursor: carregando ? "not-allowed" : "pointer",
                        fontSize: 15,
                        fontWeight: 700,
                        transition: "opacity 150ms",
                    }}
                >
                    {carregando ? "⏳ Gerando sua página..." : "🚀 Gerar página agora"}
                </button>
            </div>
        </div>
    );
}
