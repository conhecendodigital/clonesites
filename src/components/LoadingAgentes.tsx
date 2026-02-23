"use client";

interface LoadingAgentesProps {
    progresso: number;
    mensagem: string;
}

const AGENTES = [
    { nome: "Estrategista", emoji: "🧠", progresso_inicio: 0, progresso_fim: 25 },
    { nome: "Copywriter", emoji: "✍️", progresso_inicio: 25, progresso_fim: 40 },
    { nome: "Designer", emoji: "🎨", progresso_inicio: 40, progresso_fim: 55 },
    { nome: "Dev Frontend (topo)", emoji: "⚡", progresso_inicio: 55, progresso_fim: 70 },
    { nome: "Dev Frontend (fundo)", emoji: "⚡", progresso_inicio: 55, progresso_fim: 85 },
    { nome: "Montador", emoji: "🔧", progresso_inicio: 85, progresso_fim: 100 },
];

export function LoadingAgentes({ progresso, mensagem }: LoadingAgentesProps) {
    return (
        <div
            style={{
                minHeight: "100vh",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                background: "#0a0a0f",
                padding: 24,
                fontFamily: "Inter, sans-serif",
            }}
        >
            {/* Título */}
            <h2
                style={{
                    color: "white",
                    fontSize: 24,
                    fontWeight: 700,
                    marginBottom: 8,
                }}
            >
                Seus agentes estão trabalhando
            </h2>
            <p style={{ color: "#6b7280", fontSize: 14, marginBottom: 40 }}>
                {mensagem}
            </p>

            {/* Barra de progresso geral */}
            <div
                style={{
                    width: "100%",
                    maxWidth: 480,
                    background: "#1a1a2e",
                    borderRadius: 50,
                    height: 8,
                    marginBottom: 40,
                    overflow: "hidden",
                }}
            >
                <div
                    style={{
                        height: "100%",
                        borderRadius: 50,
                        background: "linear-gradient(90deg, #7c3aed, #2563eb)",
                        width: `${progresso}%`,
                        transition: "width 500ms ease",
                    }}
                />
            </div>

            {/* Cards dos agentes */}
            <div
                style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 10,
                    width: "100%",
                    maxWidth: 480,
                }}
            >
                {AGENTES.map((ag, i) => {
                    const ativo =
                        progresso >= ag.progresso_inicio &&
                        progresso < ag.progresso_fim;
                    const concluido = progresso >= ag.progresso_fim;

                    return (
                        <div
                            key={i}
                            style={{
                                background: concluido
                                    ? "#0f2d1a"
                                    : ativo
                                        ? "#1a1030"
                                        : "#1a1a2e",
                                border: `1px solid ${concluido ? "#166534" : ativo ? "#7c3aed" : "#2a2a4a"}`,
                                borderRadius: 10,
                                padding: "12px 14px",
                                transition: "all 300ms ease",
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                            }}
                        >
                            <span style={{ fontSize: 20 }}>
                                {concluido ? "✅" : ativo ? ag.emoji : "⏳"}
                            </span>
                            <div>
                                <p
                                    style={{
                                        color: concluido
                                            ? "#4ade80"
                                            : ativo
                                                ? "white"
                                                : "#4b5563",
                                        fontSize: 12,
                                        fontWeight: 600,
                                        margin: 0,
                                    }}
                                >
                                    {ag.nome}
                                </p>
                                <p
                                    style={{
                                        color: "#4b5563",
                                        fontSize: 10,
                                        margin: 0,
                                    }}
                                >
                                    {concluido
                                        ? "Concluído"
                                        : ativo
                                            ? "Trabalhando..."
                                            : "Aguardando"}
                                </p>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Percentual */}
            <p
                style={{
                    color: "#7c3aed",
                    fontSize: 28,
                    fontWeight: 900,
                    marginTop: 32,
                }}
            >
                {progresso}%
            </p>
        </div>
    );
}
