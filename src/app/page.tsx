"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const TEMPLATES_UI = [
  {
    id: "resultado-impossivel",
    numero: "01",
    nome: "Resultado Impossível",
    descricao: "Para quem quer mostrar que já tentou e descobriu o que realmente funciona.",
    ideal: "Cursos, métodos, infoprodutos de habilidade",
    cor: "#22c55e",
  },
  {
    id: "autoridade-premium",
    numero: "02",
    nome: "Autoridade Premium",
    descricao: "Para quem tem números expressivos e quer vender pelo peso da credibilidade.",
    ideal: "Mentorias, eventos, imersões de alto ticket",
    cor: "#c9a84c",
  },
  {
    id: "vsl-sistema",
    numero: "03",
    nome: "VSL + Prova de Sistema",
    descricao: "Para quem tem um método testado com app ou ferramenta exclusiva.",
    ideal: "Protocolos, sistemas, produtos com diferencial técnico",
    cor: "#e63946",
  },
];

export default function Home() {
  const router = useRouter();
  const [templateSelecionado, setTemplateSelecionado] = useState("resultado-impossivel");
  const [urlConcorrente, setUrlConcorrente] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCriar() {
    setLoading(true);
    setError(null);

    try {
      // 1. Criar sessão com template_id
      const res = await fetch("/api/create-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template_id: templateSelecionado }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Falha ao criar sessão");

      const sessionId = data.sessionId;

      // 2. Se tiver URL, analisar em background (fire-and-forget)
      if (urlConcorrente.trim()) {
        fetch("/api/ai/analyze-structure", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: urlConcorrente.trim(),
            sessionId,
            templateId: templateSelecionado,
          }),
        }).catch(() => { }); // silencia erro — não é crítico
      }

      // 3. Redirecionar pro chat imediatamente
      router.push("/create/" + sessionId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro inesperado");
      setLoading(false);
    }
  }

  return (
    <div className="pageai-home">
      <div className="pageai-glow" />

      <main className="pageai-main">
        <div className="pageai-hero">
          <div className="pageai-badge">✨ Powered by AI</div>
          <h1 className="pageai-title">
            Crie páginas de vendas
            <span className="pageai-gradient-text"> em minutos</span>
          </h1>
          <p className="pageai-subtitle">
            Escolha um template, responda algumas perguntas sobre seu produto
            e nossa IA gera uma página completa e editável.
          </p>

          {/* Template Cards */}
          <div style={{ marginBottom: 32 }}>
            <p style={{
              color: "#9ca3af", fontSize: 14, marginBottom: 16,
              textAlign: "center", fontWeight: 600,
            }}>
              Escolha o estilo da sua página
            </p>
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 16,
            }}>
              {TEMPLATES_UI.map((t) => (
                <div
                  key={t.id}
                  onClick={() => setTemplateSelecionado(t.id)}
                  style={{
                    border: "2px solid " + (templateSelecionado === t.id ? t.cor : "#2a2a4a"),
                    borderRadius: 12,
                    padding: "24px 20px",
                    cursor: "pointer",
                    background: templateSelecionado === t.id
                      ? t.cor + "15"
                      : "#1a1a2e",
                    transition: "all 0.15s ease",
                    position: "relative" as const,
                  }}
                >
                  {/* Número */}
                  <span style={{
                    fontSize: 11, fontWeight: 700,
                    letterSpacing: "0.1em", textTransform: "uppercase" as const,
                    color: t.cor, display: "block", marginBottom: 8,
                  }}>
                    {t.numero}
                  </span>

                  {/* Nome */}
                  <h3 style={{
                    fontSize: 16, fontWeight: 700,
                    marginBottom: 8, color: "#fff",
                  }}>
                    {t.nome}
                  </h3>

                  {/* Descrição */}
                  <p style={{
                    fontSize: 13, color: "#9ca3af",
                    lineHeight: 1.5, marginBottom: 12,
                  }}>
                    {t.descricao}
                  </p>

                  {/* Tag ideal */}
                  <span style={{
                    fontSize: 11, background: "#0f0f1a",
                    borderRadius: 100, padding: "4px 10px",
                    color: "#6b7280", fontWeight: 600,
                  }}>
                    {t.ideal}
                  </span>

                  {/* Checkmark */}
                  {templateSelecionado === t.id && (
                    <div style={{
                      position: "absolute", top: 12, right: 12,
                      width: 22, height: 22,
                      background: t.cor, borderRadius: "50%",
                      display: "flex", alignItems: "center",
                      justifyContent: "center",
                    }}>
                      <svg width="12" height="12" fill="none" stroke="white" strokeWidth="2.5" viewBox="0 0 24 24">
                        <path d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* URL Opcional */}
          <div style={{ marginBottom: 28, textAlign: "left" }}>
            <label style={{
              fontSize: 14, fontWeight: 600, color: "#d1d5db",
              display: "block", marginBottom: 8,
            }}>
              URL de referência{" "}
              <span style={{ fontWeight: 400, color: "#6b7280" }}>(opcional)</span>
            </label>
            <div className="pageai-input-wrap">
              <svg className="pageai-input-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
              <input
                type="url"
                value={urlConcorrente}
                onChange={(e) => setUrlConcorrente(e.target.value)}
                placeholder="https://paginadoconcorrente.com.br"
                className="pageai-input"
                disabled={loading}
              />
            </div>
            <p style={{ fontSize: 12, color: "#6b7280", marginTop: 6 }}>
              Tem uma página que admira? Cole aqui para extrair cores e tom de copy.
              Deixe em branco para usar o estilo padrão do template.
            </p>
          </div>

          {/* CTA */}
          <button
            onClick={handleCriar}
            disabled={loading}
            className="pageai-cta"
            style={{ width: "100%" }}
          >
            {loading ? (
              <>
                <div className="pageai-spinner" />
                Criando sessão...
              </>
            ) : (
              <>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                </svg>
                Criar minha página →
              </>
            )}
          </button>

          {error && <p className="pageai-error">{error}</p>}

          {/* Steps */}
          <div className="pageai-steps">
            <div className="pageai-step">
              <div className="pageai-step-num">1</div>
              <div>
                <strong>Escolha o template</strong>
                <span>e cole uma URL de referência (opcional)</span>
              </div>
            </div>
            <div className="pageai-step-arrow">→</div>
            <div className="pageai-step">
              <div className="pageai-step-num">2</div>
              <div>
                <strong>Responda perguntas</strong>
                <span>sobre seu produto via chat</span>
              </div>
            </div>
            <div className="pageai-step-arrow">→</div>
            <div className="pageai-step">
              <div className="pageai-step-num">3</div>
              <div>
                <strong>Receba sua página</strong>
                <span>pronta e totalmente editável</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      <div className="pageai-mobile-warn">
        📱 Use no desktop para melhor experiência
      </div>
    </div>
  );
}
