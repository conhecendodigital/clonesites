"use client";

import { useState, useEffect, useRef } from "react";

/* ═══════════════════════════════════════════════════
   TYPES
   ═══════════════════════════════════════════════════ */

export interface ElementoSelecionado {
    tagName: string;
    texto: string;
    src: string;
    href: string;
    outerHTML: string;
    xpath: string;
    estilo: {
        color: string;
        backgroundColor: string;
        fontSize: string;
        fontWeight: string;
        textAlign: string;
        padding: string;
    };
}

interface ChatMsg {
    role: "user" | "ai";
    text: string;
}

interface PainelEdicaoProps {
    elementoSelecionado: ElementoSelecionado | null;
    abaAtiva: "editar" | "ia";
    onAbaChange: (aba: "editar" | "ia") => void;
    onAtualizarElemento: (dados: any) => void;
    onDeletarElemento: () => void;
    // Chat IA props
    html: string;
    pageId: string;
}

/* ═══════════════════════════════════════════════════
   UPLOAD HELPER
   ═══════════════════════════════════════════════════ */

async function uploadArquivo(file: File): Promise<string | null> {
    const formData = new FormData();
    formData.append("file", file);
    try {
        const res = await fetch("/api/upload", { method: "POST", body: formData });
        const data = await res.json();
        if (!res.ok) {
            alert("Erro no upload: " + data.error);
            return null;
        }
        return data.url;
    } catch {
        alert("Erro de conexão no upload");
        return null;
    }
}

/* ═══════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════ */

function hexColor(color: string): string {
    if (!color) return "#000000";
    if (color.startsWith("#")) return color.length <= 7 ? color : color.slice(0, 7);
    const m = color.match(/\d+/g);
    if (!m) return "#000000";
    return (
        "#" +
        m.slice(0, 3).map(n => parseInt(n).toString(16).padStart(2, "0")).join("")
    );
}

const inputStyle: React.CSSProperties = {
    width: "100%",
    background: "#1a1a2e",
    border: "1px solid #2a2a4a",
    color: "white",
    borderRadius: 8,
    padding: "8px 12px",
    fontSize: 13,
    boxSizing: "border-box",
    fontFamily: "inherit",
};

const btnStyle: React.CSSProperties = {
    background: "linear-gradient(135deg, #7c3aed, #2563eb)",
    color: "white",
    border: "none",
    borderRadius: 8,
    padding: "8px 16px",
    fontSize: 13,
    cursor: "pointer",
    fontWeight: 600,
    width: "100%",
    fontFamily: "inherit",
};

/* ═══════════════════════════════════════════════════
   CAMPOS DE EDIÇÃO
   ═══════════════════════════════════════════════════ */

function CamposEdicao({
    el,
    onChange,
    onDelete,
}: {
    el: ElementoSelecionado;
    onChange: (dados: any) => void;
    onDelete: () => void;
}) {
    const [texto, setTexto] = useState(el.texto);
    const [cor, setCor] = useState(el.estilo.color);
    const [bgCor, setBgCor] = useState(el.estilo.backgroundColor);
    const [fontSize, setFontSize] = useState(parseInt(el.estilo.fontSize) || 16);
    const [href, setHref] = useState(el.href);
    const [imagemUrl, setImagemUrl] = useState(el.src);

    // Reset fields when selected element changes
    useEffect(() => {
        setTexto(el.texto);
        setCor(el.estilo.color);
        setBgCor(el.estilo.backgroundColor);
        setFontSize(parseInt(el.estilo.fontSize) || 16);
        setHref(el.href);
        setImagemUrl(el.src);
    }, [el]);

    const isTexto = ["P", "H1", "H2", "H3", "H4", "H5", "H6", "SPAN", "LI", "BUTTON", "A", "LABEL", "STRONG", "EM", "B", "I"].includes(el.tagName);
    const isImagem = el.tagName === "IMG";
    const isLink = el.tagName === "A";

    return (
        <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ color: "#7c3aed", fontSize: 12, fontWeight: 600, fontFamily: "monospace" }}>
                    &lt;{el.tagName.toLowerCase()}&gt;
                </span>
                <button
                    onClick={onDelete}
                    style={{
                        background: "#3f1010",
                        border: "1px solid #7f1d1d",
                        color: "#fca5a5",
                        padding: "4px 10px",
                        borderRadius: 6,
                        fontSize: 12,
                        cursor: "pointer",
                        fontFamily: "inherit",
                    }}
                >
                    🗑 Excluir
                </button>
            </div>

            {/* Text */}
            {isTexto && (
                <div>
                    <label style={{ color: "#9ca3af", fontSize: 12, display: "block", marginBottom: 6 }}>
                        Texto
                    </label>
                    <textarea
                        value={texto}
                        onChange={e => setTexto(e.target.value)}
                        style={{
                            ...inputStyle,
                            resize: "vertical",
                            minHeight: 80,
                        }}
                    />
                    <button
                        onClick={() => onChange({ texto })}
                        style={{ ...btnStyle, marginTop: 8 }}
                    >
                        Aplicar texto
                    </button>
                </div>
            )}

            {/* Image */}
            {isImagem && (
                <div>
                    <label style={{ color: "#9ca3af", fontSize: 12, display: "block", marginBottom: 6 }}>
                        Imagem
                    </label>
                    <img
                        src={imagemUrl || "https://placehold.co/300x200/1a1a2e/ffffff"}
                        alt="Preview"
                        style={{
                            width: "100%",
                            borderRadius: 8,
                            marginBottom: 8,
                            maxHeight: 150,
                            objectFit: "cover",
                        }}
                    />
                    <label
                        style={{
                            display: "block",
                            background: "#1a1a2e",
                            border: "2px dashed #2a2a4a",
                            borderRadius: 8,
                            padding: 12,
                            textAlign: "center",
                            cursor: "pointer",
                            color: "#9ca3af",
                            fontSize: 13,
                            marginBottom: 8,
                        }}
                    >
                        📁 Clique para fazer upload
                        <input
                            type="file"
                            accept="image/*,video/*"
                            style={{ display: "none" }}
                            onChange={async e => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const url = await uploadArquivo(file);
                                if (url) {
                                    setImagemUrl(url);
                                    onChange({ src: url });
                                }
                            }}
                        />
                    </label>
                    <input
                        type="text"
                        value={imagemUrl}
                        onChange={e => setImagemUrl(e.target.value)}
                        placeholder="Ou cole uma URL de imagem/vídeo"
                        style={{ ...inputStyle, marginBottom: 8 }}
                    />
                    <button onClick={() => onChange({ src: imagemUrl })} style={btnStyle}>
                        Aplicar imagem
                    </button>
                </div>
            )}

            {/* Link */}
            {isLink && (
                <div>
                    <label style={{ color: "#9ca3af", fontSize: 12, display: "block", marginBottom: 6 }}>
                        Link (href)
                    </label>
                    <input
                        type="text"
                        value={href}
                        onChange={e => setHref(e.target.value)}
                        placeholder="https://..."
                        style={{ ...inputStyle, marginBottom: 8 }}
                    />
                    <button onClick={() => onChange({ href })} style={btnStyle}>
                        Aplicar link
                    </button>
                </div>
            )}

            {/* Styles */}
            <div>
                <label style={{ color: "#9ca3af", fontSize: 12, display: "block", marginBottom: 10 }}>
                    Estilos
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    {/* Text color */}
                    {isTexto && (
                        <div>
                            <label style={{ color: "#6b7280", fontSize: 11, display: "block", marginBottom: 4 }}>
                                Cor do texto
                            </label>
                            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                                <input
                                    type="color"
                                    value={hexColor(cor)}
                                    onChange={e => setCor(e.target.value)}
                                    style={{
                                        width: 32, height: 32, border: "none",
                                        borderRadius: 6, cursor: "pointer", padding: 0,
                                    }}
                                />
                                <input
                                    type="text"
                                    value={cor}
                                    onChange={e => setCor(e.target.value)}
                                    style={{ ...inputStyle, flex: 1, fontSize: 12 }}
                                />
                            </div>
                        </div>
                    )}

                    {/* Background color */}
                    <div>
                        <label style={{ color: "#6b7280", fontSize: 11, display: "block", marginBottom: 4 }}>
                            Cor de fundo
                        </label>
                        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                            <input
                                type="color"
                                value={hexColor(bgCor)}
                                onChange={e => setBgCor(e.target.value)}
                                style={{
                                    width: 32, height: 32, border: "none",
                                    borderRadius: 6, cursor: "pointer", padding: 0,
                                }}
                            />
                            <input
                                type="text"
                                value={bgCor}
                                onChange={e => setBgCor(e.target.value)}
                                style={{ ...inputStyle, flex: 1, fontSize: 12 }}
                            />
                        </div>
                    </div>

                    {/* Font size */}
                    {isTexto && (
                        <div>
                            <label style={{ color: "#6b7280", fontSize: 11, display: "block", marginBottom: 4 }}>
                                Tamanho ({fontSize}px)
                            </label>
                            <input
                                type="range"
                                min={10}
                                max={96}
                                value={fontSize}
                                onChange={e => setFontSize(Number(e.target.value))}
                                style={{ width: "100%", accentColor: "#7c3aed" }}
                            />
                        </div>
                    )}

                    {/* Alignment */}
                    {isTexto && (
                        <div>
                            <label style={{ color: "#6b7280", fontSize: 11, display: "block", marginBottom: 4 }}>
                                Alinhamento
                            </label>
                            <div style={{ display: "flex", gap: 4 }}>
                                {(["left", "center", "right"] as const).map(a => (
                                    <button
                                        key={a}
                                        onClick={() => onChange({ estilos: { textAlign: a } })}
                                        style={{
                                            flex: 1,
                                            background: "#1a1a2e",
                                            border: "1px solid #2a2a4a",
                                            color: "white",
                                            borderRadius: 6,
                                            padding: "6px 0",
                                            cursor: "pointer",
                                            fontSize: 14,
                                        }}
                                    >
                                        {a === "left" ? "⬅" : a === "center" ? "↔" : "➡"}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <button
                    onClick={() =>
                        onChange({
                            estilos: {
                                color: cor,
                                backgroundColor: bgCor,
                                fontSize: fontSize + "px",
                            },
                        })
                    }
                    style={{ ...btnStyle, marginTop: 12 }}
                >
                    Aplicar estilos
                </button>
            </div>
        </div>
    );
}

/* ═══════════════════════════════════════════════════
   CHAT IA (self-contained)
   ═══════════════════════════════════════════════════ */

function ChatIA({ html, pageId, onHtmlUpdate }: {
    html: string;
    pageId: string;
    onHtmlUpdate: (novoHtml: string) => void;
}) {
    const [msgs, setMsgs] = useState<ChatMsg[]>([]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const endRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        endRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [msgs]);

    const quickActions = [
        "Melhorar headline",
        "Mudar cores do CTA",
        "Adicionar mais urgência",
        "Melhorar prova social",
    ];

    const enviar = async (text: string) => {
        if (!text.trim() || loading) return;
        const novaMsgs: ChatMsg[] = [...msgs, { role: "user", text }];
        setMsgs(novaMsgs);
        setInput("");
        setLoading(true);

        try {
            const res = await fetch("/api/ai/edit-page", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ pageId, html, instrucao: text }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            if (data.html) {
                onHtmlUpdate(data.html);
                setMsgs([...novaMsgs, { role: "ai", text: "✅ Alteração aplicada!" }]);
            } else {
                setMsgs([...novaMsgs, { role: "ai", text: data.message || "Feito!" }]);
            }
        } catch (err) {
            setMsgs([
                ...novaMsgs,
                { role: "ai", text: `❌ ${err instanceof Error ? err.message : "Erro"}` },
            ]);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
            {/* Messages */}
            <div style={{ flex: 1, overflowY: "auto", padding: 16 }}>
                {msgs.length === 0 && (
                    <div style={{ textAlign: "center", padding: "40px 16px" }}>
                        <div style={{ fontSize: 28, marginBottom: 8 }}>🤖</div>
                        <p style={{ color: "#9ca3af", fontSize: 14, marginBottom: 16 }}>
                            Peça mudanças em linguagem natural
                        </p>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center" }}>
                            {quickActions.map(a => (
                                <button
                                    key={a}
                                    onClick={() => enviar(a)}
                                    style={{
                                        background: "#1a1a2e",
                                        border: "1px solid #2a2a4a",
                                        color: "#d1d5db",
                                        borderRadius: 20,
                                        padding: "6px 12px",
                                        fontSize: 12,
                                        cursor: "pointer",
                                        fontFamily: "inherit",
                                    }}
                                >
                                    {a}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
                {msgs.map((m, i) => (
                    <div
                        key={i}
                        style={{
                            marginBottom: 12,
                            display: "flex",
                            justifyContent: m.role === "user" ? "flex-end" : "flex-start",
                        }}
                    >
                        <div
                            style={{
                                maxWidth: "85%",
                                padding: "10px 14px",
                                borderRadius: 12,
                                fontSize: 13,
                                lineHeight: 1.5,
                                background: m.role === "user" ? "#7c3aed" : "#1a1a2e",
                                color: "white",
                            }}
                        >
                            {m.text}
                        </div>
                    </div>
                ))}
                {loading && (
                    <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 12 }}>
                        <div style={{
                            padding: "10px 14px", borderRadius: 12,
                            background: "#1a1a2e", color: "#9ca3af", fontSize: 13,
                        }}>
                            Gerando...
                        </div>
                    </div>
                )}
                <div ref={endRef} />
            </div>

            {/* Input */}
            <div style={{
                padding: 12, borderTop: "1px solid #2a2a4a",
                display: "flex", gap: 8,
            }}>
                <input
                    type="text"
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && enviar(input)}
                    placeholder="Ex: Mude a headline para..."
                    style={{ ...inputStyle, flex: 1 }}
                    disabled={loading}
                />
                <button
                    onClick={() => enviar(input)}
                    disabled={loading || !input.trim()}
                    style={{
                        ...btnStyle,
                        width: "auto",
                        padding: "8px 14px",
                        opacity: loading || !input.trim() ? 0.5 : 1,
                    }}
                >
                    ↑
                </button>
            </div>
        </div>
    );
}

/* ═══════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════ */

export default function PainelEdicao({
    elementoSelecionado,
    abaAtiva,
    onAbaChange,
    onAtualizarElemento,
    onDeletarElemento,
    html,
    pageId,
    onHtmlUpdate,
}: PainelEdicaoProps & { onHtmlUpdate: (h: string) => void }) {
    return (
        <div style={{
            display: "flex", flexDirection: "column", height: "100%",
            background: "#111118", borderLeft: "1px solid #2a2a4a",
        }}>
            {/* Tabs */}
            <div style={{
                display: "flex", borderBottom: "1px solid #2a2a4a",
            }}>
                <button
                    onClick={() => onAbaChange("editar")}
                    style={{
                        flex: 1,
                        padding: "12px 0",
                        background: "transparent",
                        border: "none",
                        color: abaAtiva === "editar" ? "#7c3aed" : "#6b7280",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                        borderBottom: abaAtiva === "editar" ? "2px solid #7c3aed" : "2px solid transparent",
                        fontFamily: "inherit",
                    }}
                >
                    ✏️ Editar
                </button>
                <button
                    onClick={() => onAbaChange("ia")}
                    style={{
                        flex: 1,
                        padding: "12px 0",
                        background: "transparent",
                        border: "none",
                        color: abaAtiva === "ia" ? "#7c3aed" : "#6b7280",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                        borderBottom: abaAtiva === "ia" ? "2px solid #7c3aed" : "2px solid transparent",
                        fontFamily: "inherit",
                    }}
                >
                    🤖 Chat IA
                </button>
            </div>

            {/* Tab content */}
            <div style={{ flex: 1, overflowY: "auto" }}>
                {abaAtiva === "editar" ? (
                    elementoSelecionado ? (
                        <CamposEdicao
                            el={elementoSelecionado}
                            onChange={onAtualizarElemento}
                            onDelete={onDeletarElemento}
                        />
                    ) : (
                        <div style={{
                            padding: "60px 24px",
                            textAlign: "center",
                        }}>
                            <div style={{ fontSize: 40, marginBottom: 12 }}>👆</div>
                            <p style={{ color: "#9ca3af", fontSize: 14, lineHeight: 1.5 }}>
                                Clique em qualquer elemento da página para editar
                            </p>
                            <p style={{ color: "#4b5563", fontSize: 12, marginTop: 8 }}>
                                Textos, imagens, botões, cores, links...
                            </p>
                        </div>
                    )
                ) : (
                    <ChatIA
                        html={html}
                        pageId={pageId}
                        onHtmlUpdate={onHtmlUpdate}
                    />
                )}
            </div>
        </div>
    );
}
