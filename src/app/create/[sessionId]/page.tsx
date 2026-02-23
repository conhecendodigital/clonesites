"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { ResumoOnboarding } from "@/components/ResumoOnboarding";
import { LoadingAgentes } from "@/components/LoadingAgentes";

interface ChatMessage {
    role: "ai" | "user";
    text: string;
}

type Etapa = "chat" | "organizando" | "revisao" | "gerando";

export default function CreatePage() {
    const params = useParams();
    const router = useRouter();
    const sessionId = params.sessionId as string;

    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [input, setInput] = useState("");
    const [respostas, setRespostas] = useState<Record<string, string>>({});
    const [estrutura, setEstrutura] = useState<any>(null);
    const [templateId, setTemplateId] = useState("resultado-impossivel");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [streaming, setStreaming] = useState(false);
    const [streamingText, setStreamingText] = useState("");

    // Novas etapas
    const [etapa, setEtapa] = useState<Etapa>("chat");
    const [dadosOrganizados, setDadosOrganizados] = useState<any>(null);
    const [genStatus, setGenStatus] = useState("");
    const [progresso, setProgresso] = useState(0);

    const chatEndRef = useRef<HTMLDivElement>(null);

    // Load session data
    useEffect(() => {
        async function loadSession() {
            try {
                const res = await fetch(`/api/get-session/${sessionId}`);
                const data = await res.json();
                if (!res.ok) throw new Error(data.error);
                setEstrutura(data.estrutura || null);
                if (data.template_id) setTemplateId(data.template_id);

                // Mensagem inicial — a IA começa a conversa
                const initialMessages: ChatMessage[] = [];
                if (data.estrutura && data.estrutura.secoes) {
                    initialMessages.push({
                        role: "ai",
                        text: "Analisei a página de referência! Encontrei " + (data.estrutura.num_secoes || "várias") + " seções com estilo " + (data.estrutura.estilo || "moderno") + ". Agora me conta — qual é o nome do seu produto?",
                    });
                } else {
                    initialMessages.push({
                        role: "ai",
                        text: "E aí! Vou te ajudar a montar uma página de vendas profissional. Pra começar — qual é o nome do seu produto ou curso?",
                    });
                }
                setMessages(initialMessages);
            } catch (err) {
                setError(err instanceof Error ? err.message : "Sessão não encontrada");
            } finally {
                setLoading(false);
            }
        }
        loadSession();
    }, [sessionId]);

    // Auto-scroll
    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, streamingText]);

    // Parsing de dados da resposta da IA
    const parseDados = useCallback((textoCompleto: string): Record<string, string> | null => {
        const match = textoCompleto.match(/\[DADOS\]([\s\S]*?)\[\/DADOS\]/);
        if (!match) return null;

        const dados: Record<string, string> = {};
        const pares = match[1].split("|");
        for (const par of pares) {
            const [chave, ...valorParts] = par.split("=");
            if (chave && valorParts.length > 0) {
                dados[chave.trim()] = valorParts.join("=").trim();
            }
        }
        return dados;
    }, []);

    // Limpar tags do texto exibido
    const limparTexto = useCallback((texto: string): string => {
        return texto
            .replace(/\[DADOS\][\s\S]*?\[\/DADOS\]/, "")
            .replace(/<pronto>/g, "")
            .replace(/<continua>/g, "")
            .trim();
    }, []);

    // Enviar mensagem com streaming
    const sendMessage = useCallback(async (userText: string) => {
        if (streaming) return;

        const userMsg: ChatMessage = { role: "user", text: userText };
        const newHistory = [...messages, userMsg];
        setMessages(newHistory);
        setInput("");
        setStreaming(true);
        setStreamingText("");

        try {
            const res = await fetch("/api/ai/onboarding-chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    historico: newHistory,
                    template_id: templateId,
                }),
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({ error: "Erro desconhecido" }));
                throw new Error(errData.error || `HTTP ${res.status}`);
            }

            const reader = res.body?.getReader();
            if (!reader) throw new Error("Stream não disponível");

            const decoder = new TextDecoder();
            let fullText = "";

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                const chunk = decoder.decode(value, { stream: true });
                fullText += chunk;

                // Exibir texto limpo (sem tags) em tempo real
                setStreamingText(limparTexto(fullText));
            }

            // Stream terminou — processar resultado
            const textoLimpo = limparTexto(fullText);
            const isPronto = fullText.includes("<pronto>");

            // Adicionar mensagem da IA ao histórico
            const aiMsg: ChatMessage = { role: "ai", text: textoLimpo };
            const updatedHistory = [...newHistory, aiMsg];
            setMessages(updatedHistory);
            setStreamingText("");

            if (isPronto) {
                // Extrair dados da resposta
                const dados = parseDados(fullText);
                if (dados) {
                    setRespostas(dados);
                    // Formatar para o organizador
                    setDadosOrganizados({
                        nome_produto: dados.nome_produto || "",
                        headline_sugerida: "",
                        transformacao: dados.transformacao || "",
                        preco: dados.preco || "",
                        publico: dados.publico || "",
                        beneficios: (dados.beneficios || "").split(",").map(b => b.trim()).filter(Boolean),
                        diferencial: dados.diferencial || "",
                        depoimentos: dados.depoimentos || "Nenhum informado",
                        observacoes: "",
                    });
                    setEtapa("revisao");
                }
            }
        } catch (err) {
            console.error("Erro no chat:", err);
            const errorMsg: ChatMessage = {
                role: "ai",
                text: "Ops, tive um problema aqui. Pode tentar de novo?",
            };
            setMessages(prev => [...prev, errorMsg]);
            setStreamingText("");
        } finally {
            setStreaming(false);
        }
    }, [messages, streaming, templateId, limparTexto, parseDados]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || streaming) return;
        sendMessage(input.trim());
    };

    // Gerar página com SSE (Server-Sent Events)
    const handleGenerate = async (dadosFinais: any) => {
        setEtapa("gerando");
        setProgresso(0);
        setGenStatus("Iniciando agentes...");

        try {
            const res = await fetch("/api/ai/generate-page", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    sessionId,
                    estrutura: estrutura || {},
                    respostas: dadosFinais,
                    template_id: templateId,
                }),
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
                throw new Error(errData.error || `HTTP ${res.status}`);
            }

            // Ler SSE stream
            const reader = res.body?.getReader();
            const decoder = new TextDecoder();

            if (!reader) throw new Error("Stream não disponível");

            let buffer = "";
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const linhas = buffer.split("\n");
                buffer = linhas.pop() || "";

                for (const linha of linhas) {
                    if (!linha.startsWith("data: ")) continue;
                    try {
                        const data = JSON.parse(linha.slice(6));

                        if (data.etapa) {
                            setGenStatus(data.etapa);
                            setProgresso(data.progresso);
                        }

                        if (data.concluido && data.pageId) {
                            setProgresso(100);
                            setGenStatus("✅ Página pronta! Abrindo editor...");
                            setTimeout(() => router.push(`/editor/${data.pageId}`), 800);
                            return;
                        }

                        if (data.erro) {
                            throw new Error(data.erro);
                        }
                    } catch (parseErr) {
                        if (parseErr instanceof Error && parseErr.message !== "Unexpected end of JSON input") {
                            throw parseErr;
                        }
                    }
                }
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "Erro ao gerar página");
            setEtapa("revisao");
            setGenStatus("");
            setProgresso(0);
        }
    };

    if (loading) {
        return (
            <div className="chat-page">
                <div className="chat-loading">
                    <div className="pageai-spinner" />
                    <p>Carregando sessão...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="chat-page">
                <div className="chat-loading">
                    <p className="pageai-error">{error}</p>
                    <button onClick={() => router.push("/")} className="pageai-cta" style={{ marginTop: 16, maxWidth: 200 }}>
                        Voltar ao início
                    </button>
                </div>
            </div>
        );
    }

    // Tela de "organizando"
    if (etapa === "organizando") {
        return (
            <div className="chat-page">
                <div style={{
                    display: "flex", flexDirection: "column",
                    alignItems: "center", justifyContent: "center",
                    minHeight: "60vh", gap: 16,
                }}>
                    <div style={{
                        width: 48, height: 48, borderRadius: "50%",
                        border: "3px solid #2a2a4a",
                        borderTop: "3px solid #7c3aed",
                        animation: "spin 0.8s linear infinite",
                    }} />
                    <p style={{ color: "#9ca3af", fontSize: 15 }}>
                        ✨ IA organizando suas respostas...
                    </p>
                    <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                </div>
            </div>
        );
    }

    // Tela de revisão
    if (etapa === "revisao" && dadosOrganizados) {
        return (
            <div className="chat-page">
                <ResumoOnboarding
                    dados={dadosOrganizados}
                    carregando={etapa === ("gerando" as any)}
                    onVoltar={() => {
                        setEtapa("chat");
                        setRespostas({});
                        setDadosOrganizados(null);
                        setMessages([{
                            role: "ai",
                            text: "Vamos recomeçar! Me conta — qual é o nome do seu produto?",
                        }]);
                    }}
                    onConfirmar={async (dadosEditados) => {
                        await handleGenerate(dadosEditados);
                    }}
                />
            </div>
        );
    }

    // Tela de gerando — com progresso dos agentes
    if (etapa === "gerando") {
        return <LoadingAgentes progresso={progresso} mensagem={genStatus} />;
    }

    // Chat streaming em tempo real
    return (
        <div className="chat-page">
            {/* Header */}
            <div className="chat-header">
                <button onClick={() => router.push("/")} className="chat-back">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="15,18 9,12 15,6" />
                    </svg>
                </button>
                <div className="chat-header-info">
                    <span className="chat-header-title">PageAI</span>
                    <span className="chat-header-sub">
                        {streaming ? "Digitando..." : "Chat com IA"}
                    </span>
                </div>
            </div>

            {/* Messages */}
            <div className="chat-messages">
                {messages.map((msg, i) => (
                    <div key={i} className={`chat-msg chat-msg-${msg.role}`}>
                        {msg.role === "ai" && (
                            <div className="chat-avatar">🤖</div>
                        )}
                        <div className={`chat-bubble chat-bubble-${msg.role}`}>
                            {msg.text}
                        </div>
                    </div>
                ))}

                {/* Streaming message (typing in real-time) */}
                {streaming && streamingText && (
                    <div className="chat-msg chat-msg-ai">
                        <div className="chat-avatar">🤖</div>
                        <div className="chat-bubble chat-bubble-ai">
                            {streamingText}
                            <span className="chat-cursor">▊</span>
                        </div>
                    </div>
                )}

                {/* Typing indicator when streaming but no text yet */}
                {streaming && !streamingText && (
                    <div className="chat-msg chat-msg-ai">
                        <div className="chat-avatar">🤖</div>
                        <div className="chat-bubble chat-bubble-ai">
                            <span className="chat-typing">
                                <span>●</span><span>●</span><span>●</span>
                            </span>
                        </div>
                    </div>
                )}

                <div ref={chatEndRef} />
            </div>

            {/* Input */}
            <div className="chat-input-area">
                <form onSubmit={handleSubmit} className="chat-input-form">
                    <input
                        value={input}
                        onChange={e => setInput(e.target.value)}
                        placeholder="Sua resposta..."
                        className="chat-input"
                        autoFocus
                        disabled={streaming}
                    />
                    <button type="submit" className="chat-send" disabled={!input.trim() || streaming}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <line x1="22" y1="2" x2="11" y2="13" />
                            <polygon points="22 2 15 22 11 13 2 9 22 2" />
                        </svg>
                    </button>
                </form>
            </div>

            {/* Cursor animation CSS */}
            <style>{`
                .chat-cursor {
                    animation: blink 0.8s infinite;
                    opacity: 1;
                    margin-left: 2px;
                    color: #7c3aed;
                }
                @keyframes blink {
                    0%, 100% { opacity: 1; }
                    50% { opacity: 0; }
                }
                .chat-typing span {
                    animation: typing-dot 1.4s infinite;
                    opacity: 0.3;
                    font-size: 18px;
                    margin: 0 2px;
                    color: #9ca3af;
                }
                .chat-typing span:nth-child(2) { animation-delay: 0.2s; }
                .chat-typing span:nth-child(3) { animation-delay: 0.4s; }
                @keyframes typing-dot {
                    0%, 100% { opacity: 0.3; }
                    50% { opacity: 1; }
                }
            `}</style>
        </div>
    );
}
