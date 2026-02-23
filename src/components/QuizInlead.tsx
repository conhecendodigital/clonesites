"use client";

import { useState, useRef, useCallback, useEffect } from "react";

/* ═══════════════════════════════════════════════════
   TYPES
   ═══════════════════════════════════════════════════ */

interface OpcaoQuiz {
    texto: string;
}

interface SlideIntermediario {
    tipo: "beneficios" | "antes_depois" | "texto_destaque";
    conteudo: any;
}

interface PerguntaQuiz {
    texto: string;
    imagem?: string;
    opcoes: OpcaoQuiz[];
    slides_intermediarios?: SlideIntermediario[];
}

interface DepoimentoAntesDepois {
    nome: string;
    nicho: string;
    foto_perfil?: string;
    seguidores_antes: string;
    seguidores_depois: string;
    imagem_antes?: string;
    imagem_depois?: string;
    audio_url?: string;
}

interface QuizInleadProps {
    perguntas: PerguntaQuiz[];
    oferta: {
        headline: string;
        subheadline?: string;
        screenshot_produto?: string;
        beneficios_produto: string[];
        timeline: Array<{
            mes: string;
            descricao: string[];
            cor_barra: string;
            altura_percentual: number;
        }>;
        bonus: string[];
        depoimentos_antes_depois: DepoimentoAntesDepois[];
        depoimentos_dm: Array<{
            texto: string;
            autor: string;
            screenshot?: string;
        }>;
        preco_de: string;
        preco_por: string;
        preco_parcelado: string;
        desconto_percentual: string;
        vagas_desconto: number;
        cta_texto: string;
        cta_url: string;
        garantia_dias: number;
    };
    pageId: string;
}

/* ═══════════════════════════════════════════════════
   COLORS / TOKENS
   ═══════════════════════════════════════════════════ */

const C = {
    bg: "#ffffff",
    text: "#111111",
    red: "#e63329",
    green: "#22c55e",
    greenLight: "#f0fdf4",
    gray: "#6b7280",
    grayLight: "#f3f4f6",
    border: "#e5e7eb",
    dark: "#111111",
    white: "#ffffff",
} as const;

/* ═══════════════════════════════════════════════════
   AUDIO PLAYER
   ═══════════════════════════════════════════════════ */

function AudioPlayer({ url }: { url: string }) {
    const [playing, setPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const audioRef = useRef<HTMLAudioElement>(null);

    const toggle = () => {
        if (playing) {
            audioRef.current?.pause();
        } else {
            audioRef.current?.play();
        }
        setPlaying(!playing);
    };

    const fmt = (s: number) =>
        `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

    return (
        <div style={{
            background: C.dark, borderRadius: 12, padding: "12px 16px",
            display: "flex", alignItems: "center", gap: 12,
        }}>
            <audio
                ref={audioRef}
                src={url}
                onTimeUpdate={e => setCurrentTime(e.currentTarget.currentTime)}
                onLoadedMetadata={e => setDuration(e.currentTarget.duration)}
                onEnded={() => setPlaying(false)}
            />
            {/* Avatar */}
            <div style={{
                width: 36, height: 36, borderRadius: "50%",
                background: "#333", flexShrink: 0,
            }} />
            {/* Play */}
            <button onClick={toggle} style={{
                width: 32, height: 32, borderRadius: "50%",
                background: "white", border: "none", cursor: "pointer",
                display: "flex", alignItems: "center", justifyContent: "center",
                flexShrink: 0,
            }}>
                {playing ? (
                    <svg width="10" height="12" viewBox="0 0 10 12" fill="#111">
                        <rect x="0" y="0" width="3" height="12" />
                        <rect x="7" y="0" width="3" height="12" />
                    </svg>
                ) : (
                    <svg width="10" height="12" viewBox="0 0 12 12" fill="#111">
                        <polygon points="2,1 11,6 2,11" />
                    </svg>
                )}
            </button>
            {/* Waveform */}
            <div style={{ flex: 1, display: "flex", gap: 2, alignItems: "center" }}>
                {Array.from({ length: 30 }).map((_, i) => {
                    const h = 8 + Math.sin(i * 0.8) * 6 + (i % 3) * 2;
                    const prog = duration > 0 ? currentTime / duration : 0;
                    return (
                        <div key={i} style={{
                            width: 3, height: h, borderRadius: 2,
                            background: playing && (i / 30) < prog ? C.green : "#555",
                            transition: "background 0.1s",
                        }} />
                    );
                })}
            </div>
            {/* Duration */}
            <span style={{ color: "white", fontSize: 12, flexShrink: 0 }}>
                {fmt(playing ? currentTime : duration)}
            </span>
        </div>
    );
}

/* ═══════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════ */

type Screen = "quiz" | "slide" | "whatsapp" | "loading" | "oferta";

export default function QuizInlead({ perguntas, oferta, pageId }: QuizInleadProps) {
    const [screen, setScreen] = useState<Screen>("quiz");
    const [qIndex, setQIndex] = useState(0);
    const [slideIndex, setSlideIndex] = useState(0);
    const [fade, setFade] = useState(true);
    const [whatsapp, setWhatsapp] = useState("");
    const [carouselIdx, setCarouselIdx] = useState(0);
    const carouselRef = useRef<HTMLDivElement>(null);

    // API helpers
    const api = useCallback(async (endpoint: string, body: any) => {
        try {
            await fetch(`/api/quiz/${endpoint}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ pageId, ...body }),
            });
        } catch (e) {
            console.error(`Quiz API ${endpoint}:`, e);
        }
    }, [pageId]);

    // Start tracking
    useEffect(() => {
        api("start", {});
    }, [api]);

    // Transition helper
    const transition = (cb: () => void) => {
        setFade(false);
        setTimeout(() => { cb(); setFade(true); }, 150);
    };

    // Handle answer
    const handleAnswer = (opcao: string) => {
        api("answer", { pergunta: qIndex, resposta: opcao });

        const pergunta = perguntas[qIndex];
        const slides = pergunta.slides_intermediarios;

        if (slides && slides.length > 0) {
            transition(() => {
                setSlideIndex(0);
                setScreen("slide");
            });
        } else {
            advanceQuestion();
        }
    };

    // Advance from slide or question
    const advanceSlide = () => {
        const slides = perguntas[qIndex].slides_intermediarios!;
        if (slideIndex + 1 < slides.length) {
            transition(() => setSlideIndex(slideIndex + 1));
        } else {
            advanceQuestion();
        }
    };

    const advanceQuestion = () => {
        if (qIndex + 1 < perguntas.length) {
            transition(() => {
                setQIndex(qIndex + 1);
                setSlideIndex(0);
                setScreen("quiz");
            });
        } else {
            transition(() => setScreen("whatsapp"));
        }
    };

    // WhatsApp mask
    const maskPhone = (val: string) => {
        const digits = val.replace(/\D/g, "").slice(0, 11);
        if (digits.length <= 2) return `(${digits}`;
        if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
        return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
    };

    const handleCaptureWhatsapp = () => {
        const digits = whatsapp.replace(/\D/g, "");
        if (digits.length < 10) return;
        api("capture-lead", { whatsapp: digits });
        transition(() => setScreen("loading"));
        setTimeout(() => {
            transition(() => {
                setScreen("oferta");
                api("complete", {});
            });
        }, 2000);
    };

    const handleCtaClick = () => {
        api("cta-click", {});
        window.open(oferta.cta_url, "_blank");
    };

    // Progress
    const progress = ((qIndex + 1) / perguntas.length) * 100;

    /* ═══ WRAPPER ═══ */
    const Wrapper = ({ children }: { children: React.ReactNode }) => (
        <div style={{
            minHeight: "100vh", background: C.bg,
            fontFamily: "'Inter', 'Segoe UI', sans-serif",
            color: C.text,
        }}>
            <div style={{
                maxWidth: 480, margin: "0 auto", padding: "0 16px",
                opacity: fade ? 1 : 0,
                transition: "opacity 150ms ease",
            }}>
                {children}
            </div>
        </div>
    );

    /* ═══════════════════════════════════════════════
       SCREEN: QUIZ
       ═══════════════════════════════════════════════ */
    if (screen === "quiz") {
        const q = perguntas[qIndex];
        return (
            <Wrapper>
                {/* Progress bar */}
                <div style={{
                    position: "fixed", top: 0, left: 0, right: 0,
                    height: 4, background: C.grayLight, zIndex: 99,
                }}>
                    <div style={{
                        height: "100%", background: C.dark,
                        width: `${progress}%`,
                        transition: "width 0.4s ease",
                    }} />
                </div>

                <div style={{ paddingTop: 32, paddingBottom: 40 }}>
                    {/* Image */}
                    {q.imagem && (
                        <img
                            src={q.imagem}
                            alt=""
                            style={{
                                width: "100%", borderRadius: 16,
                                marginBottom: 16, display: "block",
                            }}
                        />
                    )}

                    {/* Question text */}
                    <h2 style={{
                        fontSize: 18, fontWeight: 700,
                        textAlign: "center", margin: "16px 0 24px",
                        lineHeight: 1.4,
                    }}>
                        {q.texto}
                    </h2>

                    {/* Options */}
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                        {q.opcoes.map((op, i) => (
                            <QuizOption
                                key={i}
                                texto={op.texto}
                                onClick={() => handleAnswer(op.texto)}
                            />
                        ))}
                    </div>
                </div>
            </Wrapper>
        );
    }

    /* ═══════════════════════════════════════════════
       SCREEN: SLIDE INTERMEDIÁRIO
       ═══════════════════════════════════════════════ */
    if (screen === "slide") {
        const slides = perguntas[qIndex].slides_intermediarios!;
        const slide = slides[slideIndex];

        return (
            <Wrapper>
                {/* Progress bar */}
                <div style={{
                    position: "fixed", top: 0, left: 0, right: 0,
                    height: 4, background: C.grayLight, zIndex: 99,
                }}>
                    <div style={{
                        height: "100%", background: C.dark,
                        width: `${progress}%`, transition: "width 0.4s ease",
                    }} />
                </div>

                <div style={{ paddingTop: 32, paddingBottom: 40 }}>
                    {slide.tipo === "texto_destaque" && (
                        <>
                            {slide.conteudo.imagem && (
                                <img
                                    src={slide.conteudo.imagem}
                                    alt=""
                                    style={{ width: "100%", borderRadius: 16, marginBottom: 16 }}
                                />
                            )}
                            <h2 style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.3, marginBottom: 8 }}>
                                {slide.conteudo.headline_preto && (
                                    <span style={{ color: C.text }}>{slide.conteudo.headline_preto} </span>
                                )}
                                {slide.conteudo.headline_vermelho && (
                                    <span style={{ color: C.red }}>{slide.conteudo.headline_vermelho}</span>
                                )}
                                {slide.conteudo.headline && (
                                    <span>{slide.conteudo.headline}</span>
                                )}
                            </h2>
                            {slide.conteudo.subtitulo && (
                                <p style={{ color: C.gray, fontSize: 14, marginBottom: 20, lineHeight: 1.5 }}>
                                    {slide.conteudo.subtitulo}
                                </p>
                            )}
                            {slide.conteudo.items && (
                                <ul style={{ listStyle: "none", padding: 0, margin: "0 0 24px" }}>
                                    {slide.conteudo.items.map((item: string, i: number) => (
                                        <li key={i} style={{
                                            display: "flex", gap: 10, alignItems: "flex-start",
                                            padding: "8px 0", fontSize: 15, lineHeight: 1.4,
                                        }}>
                                            <span style={{ color: C.green, fontSize: 18, flexShrink: 0 }}>✅</span>
                                            <span>{item}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            <GreenButton onClick={advanceSlide}>Continuar</GreenButton>
                        </>
                    )}

                    {slide.tipo === "beneficios" && (
                        <>
                            {slide.conteudo.titulo && (
                                <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 20, textAlign: "center" }}>
                                    {slide.conteudo.titulo}
                                </h2>
                            )}
                            <ul style={{ listStyle: "none", padding: 0, margin: "0 0 24px" }}>
                                {(slide.conteudo.items || []).map((item: string, i: number) => (
                                    <li key={i} style={{
                                        display: "flex", gap: 10, alignItems: "flex-start",
                                        padding: "10px 0", fontSize: 15,
                                        borderBottom: `1px solid ${C.border}`,
                                    }}>
                                        <span style={{ color: C.green, fontSize: 18, flexShrink: 0 }}>✅</span>
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                            <GreenButton onClick={advanceSlide}>Continuar</GreenButton>
                        </>
                    )}

                    {slide.tipo === "antes_depois" && (
                        <>
                            {slide.conteudo.titulo && (
                                <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 16, textAlign: "center" }}>
                                    {slide.conteudo.titulo}
                                </h2>
                            )}
                            <div style={{
                                background: "#1a1a2e", borderRadius: 16, padding: 16,
                                marginBottom: 16,
                            }}>
                                {slide.conteudo.perfil_nome && (
                                    <div style={{
                                        display: "flex", alignItems: "center", gap: 10,
                                        marginBottom: 12,
                                    }}>
                                        <div style={{
                                            width: 40, height: 40, borderRadius: "50%",
                                            background: "#333",
                                        }} />
                                        <div>
                                            <div style={{ color: "white", fontWeight: 700, fontSize: 14 }}>
                                                {slide.conteudo.perfil_nome}
                                            </div>
                                            <div style={{ color: "#9ca3af", fontSize: 12 }}>
                                                {slide.conteudo.seguidores || ""}
                                            </div>
                                        </div>
                                    </div>
                                )}
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                                    <div>
                                        <div style={{
                                            color: "white", fontWeight: 800, fontSize: 13,
                                            textAlign: "center", marginBottom: 6,
                                        }}>ANTES</div>
                                        {slide.conteudo.imagem_antes ? (
                                            <img src={slide.conteudo.imagem_antes} alt="Antes" style={{
                                                width: "100%", borderRadius: 8,
                                            }} />
                                        ) : (
                                            <div style={{
                                                background: "#333", borderRadius: 8,
                                                height: 160, display: "flex", alignItems: "center",
                                                justifyContent: "center", color: "#666",
                                            }}>Antes</div>
                                        )}
                                    </div>
                                    <div>
                                        <div style={{
                                            color: "white", fontWeight: 800, fontSize: 13,
                                            textAlign: "center", marginBottom: 6,
                                        }}>DEPOIS</div>
                                        {slide.conteudo.imagem_depois ? (
                                            <img src={slide.conteudo.imagem_depois} alt="Depois" style={{
                                                width: "100%", borderRadius: 8,
                                            }} />
                                        ) : (
                                            <div style={{
                                                background: "#333", borderRadius: 8,
                                                height: 160, display: "flex", alignItems: "center",
                                                justifyContent: "center", color: "#666",
                                            }}>Depois</div>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <GreenButton onClick={advanceSlide}>Continuar</GreenButton>
                        </>
                    )}
                </div>
            </Wrapper>
        );
    }

    /* ═══════════════════════════════════════════════
       SCREEN: WHATSAPP CAPTURE
       ═══════════════════════════════════════════════ */
    if (screen === "whatsapp") {
        return (
            <Wrapper>
                <div style={{
                    paddingTop: 80, display: "flex", flexDirection: "column",
                    alignItems: "center", gap: 20, textAlign: "center",
                }}>
                    <h2 style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.3 }}>
                        Quase lá! Coloca seu WhatsApp para ver o resultado
                    </h2>

                    <input
                        type="tel"
                        value={whatsapp}
                        onChange={e => setWhatsapp(maskPhone(e.target.value))}
                        placeholder="(XX) XXXXX-XXXX"
                        style={{
                            width: "100%", maxWidth: 320, padding: "16px 20px",
                            border: `2px solid ${C.border}`, borderRadius: 50,
                            fontSize: 16, textAlign: "center", outline: "none",
                            fontFamily: "inherit",
                        }}
                        onFocus={e => { e.target.style.borderColor = C.green; }}
                        onBlur={e => { e.target.style.borderColor = C.border; }}
                    />

                    <GreenButton
                        onClick={handleCaptureWhatsapp}
                        disabled={whatsapp.replace(/\D/g, "").length < 10}
                        style={{ maxWidth: 320, width: "100%" }}
                    >
                        Ver resultado →
                    </GreenButton>

                    <p style={{ color: C.gray, fontSize: 13 }}>
                        🔒 Não enviamos spam
                    </p>
                </div>
            </Wrapper>
        );
    }

    /* ═══════════════════════════════════════════════
       SCREEN: LOADING
       ═══════════════════════════════════════════════ */
    if (screen === "loading") {
        return (
            <Wrapper>
                <div style={{
                    paddingTop: 120, display: "flex", flexDirection: "column",
                    alignItems: "center", gap: 20,
                }}>
                    <div style={{
                        width: 40, height: 40, border: `4px solid ${C.grayLight}`,
                        borderTopColor: C.green, borderRadius: "50%",
                        animation: "quizSpin 0.7s linear infinite",
                    }} />
                    <p style={{ fontSize: 16, fontWeight: 600, color: C.gray }}>
                        Analisando suas respostas...
                    </p>
                    <style>{`@keyframes quizSpin { to { transform: rotate(360deg); } }`}</style>
                </div>
            </Wrapper>
        );
    }

    /* ═══════════════════════════════════════════════
       SCREEN: OFERTA COMPLETA
       ═══════════════════════════════════════════════ */
    return (
        <Wrapper>
            <div style={{ paddingTop: 24, paddingBottom: 60 }}>

                {/* ── BLOCO 1: Headline ── */}
                <div style={{ textAlign: "center", marginBottom: 32 }}>
                    <h1 style={{
                        fontSize: 24, fontWeight: 800, lineHeight: 1.3,
                        marginBottom: 12,
                    }}>
                        {oferta.headline}
                    </h1>
                    {oferta.subheadline && (
                        <p style={{ color: C.red, fontSize: 16, fontWeight: 700 }}>
                            ⚠️ {oferta.subheadline}
                        </p>
                    )}
                </div>

                {/* ── BLOCO 2: Screenshot + Benefícios ── */}
                {oferta.screenshot_produto && (
                    <img
                        src={oferta.screenshot_produto}
                        alt="Produto"
                        style={{ width: "100%", borderRadius: 12, marginBottom: 20 }}
                    />
                )}
                <ul style={{ listStyle: "none", padding: 0, margin: "0 0 32px" }}>
                    {oferta.beneficios_produto.map((b, i) => (
                        <li key={i} style={{
                            display: "flex", gap: 10, alignItems: "flex-start",
                            padding: "8px 0", fontSize: 15, lineHeight: 1.4,
                        }}>
                            <span style={{ color: C.green, fontSize: 18, flexShrink: 0 }}>✅</span>
                            <span dangerouslySetInnerHTML={{ __html: b }} />
                        </li>
                    ))}
                </ul>

                {/* ── BLOCO 3: Timeline ── */}
                <h3 style={{ fontSize: 18, fontWeight: 800, marginBottom: 16, textAlign: "center" }}>
                    Sua evolução mês a mês
                </h3>
                <div style={{
                    display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12,
                    marginBottom: 32,
                }}>
                    {oferta.timeline.map((t, i) => (
                        <div key={i} style={{
                            border: `1px solid ${C.border}`, borderRadius: 8,
                            padding: 14, display: "flex", gap: 10, alignItems: "flex-end",
                        }}>
                            <div style={{
                                width: 8, borderRadius: 4,
                                background: t.cor_barra,
                                height: `${Math.max(t.altura_percentual * 0.8, 16)}px`,
                                flexShrink: 0,
                            }} />
                            <div>
                                <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 4 }}>
                                    {t.mes}
                                </div>
                                {t.descricao.map((d, j) => (
                                    <div key={j} style={{ fontSize: 12, color: C.gray, lineHeight: 1.4 }}>
                                        {d}
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>

                {/* ── BLOCO 4: Bônus ── */}
                <div style={{
                    background: C.greenLight, borderRadius: 12, padding: 20,
                    marginBottom: 32,
                }}>
                    <h3 style={{ fontSize: 18, fontWeight: 800, marginBottom: 16 }}>
                        Bônus que você vai ter 🎁
                    </h3>
                    <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                        {oferta.bonus.map((b, i) => (
                            <li key={i} style={{
                                padding: "8px 0", fontSize: 14, lineHeight: 1.5,
                                display: "flex", gap: 8, alignItems: "flex-start",
                            }}>
                                <span style={{ flexShrink: 0 }}>🎁</span>
                                <span dangerouslySetInnerHTML={{ __html: b }} />
                            </li>
                        ))}
                    </ul>
                </div>

                {/* ── BLOCO 5: Depoimentos DM ── */}
                {oferta.depoimentos_dm.length > 0 && (
                    <div style={{ marginBottom: 32 }}>
                        <h3 style={{ fontSize: 18, fontWeight: 800, marginBottom: 16, textAlign: "center" }}>
                            O que os alunos estão dizendo 💬
                        </h3>
                        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                            {oferta.depoimentos_dm.map((d, i) => (
                                d.screenshot ? (
                                    <img
                                        key={i}
                                        src={d.screenshot}
                                        alt={`Depoimento de ${d.autor}`}
                                        style={{ width: "100%", borderRadius: 12 }}
                                    />
                                ) : (
                                    <div key={i} style={{
                                        background: C.grayLight, borderRadius: 12, padding: 16,
                                        position: "relative",
                                    }}>
                                        <p style={{ fontSize: 14, lineHeight: 1.5, marginBottom: 8, fontStyle: "italic" }}>
                                            &ldquo;{d.texto}&rdquo;
                                        </p>
                                        <p style={{ fontSize: 13, fontWeight: 700, color: C.gray }}>
                                            — {d.autor}
                                        </p>
                                    </div>
                                )
                            ))}
                        </div>
                    </div>
                )}

                {/* ── BLOCO 6: Antes/Depois com Áudio ── */}
                {oferta.depoimentos_antes_depois.map((dep, i) => (
                    <div key={i} style={{ marginBottom: 40 }}>
                        {/* Audio */}
                        {dep.audio_url && (
                            <>
                                <h4 style={{
                                    color: C.red, fontSize: 16, fontWeight: 800,
                                    textAlign: "center", marginBottom: 12, lineHeight: 1.3,
                                }}>
                                    CLIQUE NO AUDIO E ESCUTE O QUE {dep.nome.toUpperCase()} ME DISSE 😱
                                </h4>
                                <div style={{ marginBottom: 16 }}>
                                    <AudioPlayer url={dep.audio_url} />
                                </div>
                            </>
                        )}

                        {/* Profile mockup */}
                        <div style={{
                            background: "#1a1a2e", borderRadius: 16, padding: 16,
                            marginBottom: 4,
                        }}>
                            <div style={{
                                display: "flex", alignItems: "center", gap: 10,
                                marginBottom: 12,
                            }}>
                                {dep.foto_perfil ? (
                                    <img src={dep.foto_perfil} alt="" style={{
                                        width: 40, height: 40, borderRadius: "50%",
                                    }} />
                                ) : (
                                    <div style={{
                                        width: 40, height: 40, borderRadius: "50%",
                                        background: "#333",
                                    }} />
                                )}
                                <div>
                                    <div style={{ color: "white", fontWeight: 700, fontSize: 14 }}>
                                        {dep.nome}
                                    </div>
                                    <div style={{ color: "#9ca3af", fontSize: 12 }}>
                                        {dep.nicho} • <strong style={{ color: C.green }}>
                                            {dep.seguidores_depois} seguidores
                                        </strong>
                                    </div>
                                </div>
                            </div>

                            {/* Before/After grid */}
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                                <div>
                                    <div style={{
                                        color: "white", fontWeight: 800, fontSize: 13,
                                        textAlign: "center", marginBottom: 6,
                                    }}>ANTES</div>
                                    {dep.imagem_antes ? (
                                        <div style={{ position: "relative" }}>
                                            <img src={dep.imagem_antes} alt="Antes" style={{
                                                width: "100%", borderRadius: 8,
                                            }} />
                                            <span style={{
                                                position: "absolute", bottom: 6, right: 6,
                                                background: "rgba(0,0,0,0.7)", color: "white",
                                                fontSize: 10, padding: "2px 6px", borderRadius: 4,
                                            }}>{dep.seguidores_antes}</span>
                                        </div>
                                    ) : (
                                        <div style={{
                                            background: "#333", borderRadius: 8, height: 160,
                                            display: "flex", alignItems: "center", justifyContent: "center",
                                            color: "#666", fontSize: 24,
                                        }}>{dep.seguidores_antes}</div>
                                    )}
                                </div>
                                <div>
                                    <div style={{
                                        color: "white", fontWeight: 800, fontSize: 13,
                                        textAlign: "center", marginBottom: 6,
                                    }}>DEPOIS</div>
                                    {dep.imagem_depois ? (
                                        <div style={{ position: "relative" }}>
                                            <img src={dep.imagem_depois} alt="Depois" style={{
                                                width: "100%", borderRadius: 8,
                                            }} />
                                            <span style={{
                                                position: "absolute", bottom: 6, right: 6,
                                                background: "rgba(0,0,0,0.7)", color: "white",
                                                fontSize: 10, padding: "2px 6px", borderRadius: 4,
                                            }}>{dep.seguidores_depois}</span>
                                        </div>
                                    ) : (
                                        <div style={{
                                            background: "#333", borderRadius: 8, height: 160,
                                            display: "flex", alignItems: "center", justifyContent: "center",
                                            color: C.green, fontSize: 24, fontWeight: 700,
                                        }}>{dep.seguidores_depois}</div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <GreenButton onClick={handleCtaClick} style={{ marginTop: 12 }}>
                            Eu quero isso também
                        </GreenButton>
                    </div>
                ))}

                {/* ── BLOCO 7: Nichos Carrossel ── */}
                {oferta.depoimentos_antes_depois.length > 1 && (
                    <div style={{ marginBottom: 40 }}>
                        <h3 style={{
                            color: C.red, fontSize: 18, fontWeight: 800,
                            textAlign: "center", marginBottom: 4,
                        }}>
                            SERÁ QUE FUNCIONA PRO MEU NICHO?
                        </h3>
                        <p style={{
                            textAlign: "center", color: C.gray, fontSize: 14,
                            marginBottom: 16,
                        }}>
                            Funciona para qualquer nicho. Veja exemplos reais:
                        </p>

                        {/* Carousel */}
                        <div
                            ref={carouselRef}
                            style={{
                                display: "flex", gap: 12, overflowX: "auto",
                                scrollSnapType: "x mandatory", scrollBehavior: "smooth",
                                paddingBottom: 8,
                                msOverflowStyle: "none", scrollbarWidth: "none",
                            }}
                            onScroll={() => {
                                if (!carouselRef.current) return;
                                const el = carouselRef.current;
                                const idx = Math.round(el.scrollLeft / (el.offsetWidth * 0.8));
                                setCarouselIdx(idx);
                            }}
                        >
                            {oferta.depoimentos_antes_depois.map((dep, i) => (
                                <div key={i} style={{
                                    minWidth: "80%", scrollSnapAlign: "start",
                                    border: `1px solid ${C.border}`, borderRadius: 12,
                                    padding: 16, flexShrink: 0,
                                }}>
                                    <div style={{
                                        fontWeight: 800, fontSize: 14, marginBottom: 8,
                                        color: C.text,
                                    }}>
                                        {dep.nicho}
                                    </div>
                                    <div style={{ display: "flex", gap: 8 }}>
                                        <div style={{ flex: 1, textAlign: "center" }}>
                                            <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 4 }}>ANTES</div>
                                            <div style={{
                                                background: C.grayLight, borderRadius: 8,
                                                padding: "20px 0", fontSize: 18, fontWeight: 700,
                                            }}>{dep.seguidores_antes}</div>
                                        </div>
                                        <div style={{
                                            display: "flex", alignItems: "center",
                                            fontSize: 20,
                                        }}>→</div>
                                        <div style={{ flex: 1, textAlign: "center" }}>
                                            <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 4 }}>DEPOIS</div>
                                            <div style={{
                                                background: C.greenLight, borderRadius: 8,
                                                padding: "20px 0", fontSize: 18, fontWeight: 700,
                                                color: C.green,
                                            }}>{dep.seguidores_depois}</div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Dots */}
                        <div style={{
                            display: "flex", justifyContent: "center", gap: 6,
                            marginTop: 12, marginBottom: 16,
                        }}>
                            {oferta.depoimentos_antes_depois.map((_, i) => (
                                <div key={i} style={{
                                    width: 8, height: 8, borderRadius: "50%",
                                    background: i === carouselIdx ? C.dark : C.border,
                                    transition: "background 0.2s",
                                }} />
                            ))}
                        </div>

                        <GreenButton onClick={handleCtaClick}>
                            {oferta.cta_texto}
                        </GreenButton>
                    </div>
                )}

                {/* ── BLOCO 8: OFERTA RELÂMPAGO ── */}
                <div style={{
                    textAlign: "center", marginBottom: 40, padding: "0 8px",
                }}>
                    <p style={{
                        color: C.green, fontWeight: 800, fontSize: 18, marginBottom: 12,
                    }}>
                        ⚡ OFERTA RELÂMPAGO
                    </p>

                    <p style={{
                        color: C.red, fontSize: 28, fontWeight: 700,
                        textDecoration: "line-through", marginBottom: 8,
                    }}>
                        De: {oferta.preco_de}
                    </p>

                    <div style={{
                        border: `2px solid ${C.border}`, borderRadius: 12,
                        padding: "20px 16px", marginBottom: 12,
                    }}>
                        <div style={{ fontSize: 14, color: C.gray, marginBottom: 4 }}>APENAS</div>
                        <div style={{
                            fontSize: 56, fontWeight: 900, color: C.green,
                            lineHeight: 1,
                        }}>
                            {oferta.preco_por}
                        </div>
                    </div>

                    <p style={{
                        fontSize: 20, fontWeight: 700,
                        color: "#f59e0b", marginBottom: 12,
                    }}>
                        OU {oferta.preco_parcelado}
                    </p>

                    <p style={{ fontSize: 15, marginBottom: 20, lineHeight: 1.5 }}>
                        <strong style={{ color: C.green }}>{oferta.desconto_percentual}</strong> de{" "}
                        <strong style={{ color: C.green }}>DESCONTO</strong> para os próximos{" "}
                        <strong>{oferta.vagas_desconto}</strong> alunos
                    </p>

                    <p style={{
                        fontSize: 13, color: C.gray, marginBottom: 16,
                        fontStyle: "italic",
                    }}>
                        Isso aqui não é gatilho mental, olhe no link da minha bio...
                    </p>

                    <a
                        href={oferta.cta_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                            color: C.red, fontSize: 13, fontWeight: 600,
                            display: "block", marginBottom: 16,
                        }}
                    >
                        Clica no link e aproveita o desconto 👇
                    </a>

                    <GreenButton onClick={handleCtaClick} style={{ fontSize: 18, padding: "18px 24px" }}>
                        {oferta.cta_texto}
                    </GreenButton>
                </div>

                {/* ── BLOCO 9: Mais depoimentos ── */}
                {oferta.depoimentos_dm.length > 2 && (
                    <div style={{ marginBottom: 40 }}>
                        <h3 style={{
                            fontSize: 16, fontWeight: 800, textAlign: "center",
                            marginBottom: 16,
                        }}>
                            Mais resultados reais 📲
                        </h3>
                        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                            {oferta.depoimentos_dm.slice(2).map((d, i) => (
                                d.screenshot ? (
                                    <img
                                        key={i}
                                        src={d.screenshot}
                                        alt={d.autor}
                                        style={{ width: "100%", borderRadius: 12 }}
                                    />
                                ) : (
                                    <div key={i} style={{
                                        background: C.grayLight, borderRadius: 12, padding: 16,
                                    }}>
                                        <p style={{ fontSize: 14, lineHeight: 1.5, marginBottom: 8, fontStyle: "italic" }}>
                                            &ldquo;{d.texto}&rdquo;
                                        </p>
                                        <p style={{ fontSize: 13, fontWeight: 700, color: C.gray }}>
                                            — {d.autor}
                                        </p>
                                    </div>
                                )
                            ))}
                        </div>
                    </div>
                )}

                {/* ── BLOCO 10: Garantia ── */}
                <div style={{
                    textAlign: "center", padding: 24,
                    border: `1px solid ${C.border}`, borderRadius: 12,
                    marginBottom: 32,
                }}>
                    <div style={{ fontSize: 48, marginBottom: 8 }}>🛡️</div>
                    <h3 style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>
                        Garantia de {oferta.garantia_dias} dias
                    </h3>
                    <p style={{ fontSize: 14, color: C.gray, lineHeight: 1.5 }}>
                        Se em até {oferta.garantia_dias} dias você não estiver satisfeito, devolvemos 100% do
                        seu investimento. Sem perguntas, sem burocracia.
                    </p>
                </div>

                {/* CTA final */}
                <GreenButton onClick={handleCtaClick} style={{ fontSize: 18, padding: "18px 24px" }}>
                    {oferta.cta_texto}
                </GreenButton>
            </div>
        </Wrapper>
    );
}

/* ═══════════════════════════════════════════════════
   SUB-COMPONENTS
   ═══════════════════════════════════════════════════ */

function QuizOption({ texto, onClick }: { texto: string; onClick: () => void }) {
    const [selected, setSelected] = useState(false);

    const handleClick = () => {
        setSelected(true);
        setTimeout(onClick, 300);
    };

    return (
        <button
            onClick={handleClick}
            style={{
                width: "100%",
                background: C.dark,
                color: C.white,
                border: "none",
                borderRadius: 50,
                padding: "16px 20px",
                display: "flex",
                alignItems: "center",
                gap: 12,
                cursor: "pointer",
                fontSize: 15,
                fontWeight: 500,
                fontFamily: "inherit",
                transition: "transform 100ms ease",
                transform: selected ? "scale(0.97)" : "scale(1)",
            }}
        >
            {/* Radio */}
            <div style={{
                width: 20, height: 20, borderRadius: "50%",
                border: "2px solid white", flexShrink: 0,
                display: "flex", alignItems: "center", justifyContent: "center",
                transition: "background 150ms",
            }}>
                {selected && (
                    <div style={{
                        width: 10, height: 10, borderRadius: "50%",
                        background: "white",
                    }} />
                )}
            </div>
            <span>{texto}</span>
        </button>
    );
}

function GreenButton({
    children, onClick, disabled, style,
}: {
    children: React.ReactNode;
    onClick: () => void;
    disabled?: boolean;
    style?: React.CSSProperties;
}) {
    return (
        <button
            onClick={onClick}
            disabled={disabled}
            style={{
                width: "100%",
                padding: "16px 24px",
                background: disabled ? "#9ca3af" : C.green,
                color: "white",
                border: "none",
                borderRadius: 50,
                fontSize: 16,
                fontWeight: 700,
                fontFamily: "inherit",
                cursor: disabled ? "not-allowed" : "pointer",
                transition: "opacity 150ms, transform 150ms",
                ...style,
            }}
            onMouseEnter={e => { if (!disabled) (e.target as HTMLElement).style.opacity = "0.9"; }}
            onMouseLeave={e => { (e.target as HTMLElement).style.opacity = "1"; }}
        >
            {children}
        </button>
    );
}
