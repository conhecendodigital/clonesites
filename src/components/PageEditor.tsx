"use client";

import { useState, useRef, useCallback, useEffect } from "react";

/* ──────────────────────────────────────────────────────────
   Tipos
   ────────────────────────────────────────────────────────── */
interface MappedTextElement {
    selector: string;
    text: string;
    type: "text";
}
interface MappedButtonElement {
    selector: string;
    text: string;
    href?: string;
    bg_color?: string;
    text_color?: string;
    type: "button";
}
interface MappedImageElement {
    selector: string;
    src: string;
    alt?: string;
    type: "image";
}
type MappedElement = MappedTextElement | MappedButtonElement | MappedImageElement;

interface MappedElements {
    headline?: MappedTextElement;
    subheadline?: MappedTextElement;
    cta_primary?: MappedButtonElement;
    hero_image?: MappedImageElement;
    benefits?: MappedTextElement[];
    cta_secondary?: MappedButtonElement;
    [key: string]: MappedElement | MappedElement[] | undefined;
}

interface PageEditorProps {
    initialHtml: string;
    pageId: string;
    onSave: (html: string) => void;
}

/* ──────────────────────────────────────────────────────────
   Componente Principal
   ────────────────────────────────────────────────────────── */
export default function PageEditor({ initialHtml, pageId, onSave }: PageEditorProps) {
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [elements, setElements] = useState<MappedElements | null>(null);
    const [analyzing, setAnalyzing] = useState(false);
    const [analyzeError, setAnalyzeError] = useState<string | null>(null);

    // Campos editáveis — espelhados do mapeamento
    const [headline, setHeadline] = useState("");
    const [subheadline, setSubheadline] = useState("");
    const [ctaText, setCtaText] = useState("");
    const [ctaHref, setCtaHref] = useState("");
    const [ctaBgColor, setCtaBgColor] = useState("#000000");
    const [ctaTextColor, setCtaTextColor] = useState("#ffffff");
    const [heroSrc, setHeroSrc] = useState("");
    const [heroAlt, setHeroAlt] = useState("");
    const [benefits, setBenefits] = useState<string[]>([]);
    const [cta2Text, setCta2Text] = useState("");
    const [cta2Href, setCta2Href] = useState("");

    // Modal de reescrita
    const [rewriteOpen, setRewriteOpen] = useState(false);
    const [oferta, setOferta] = useState("");
    const [rewriting, setRewriting] = useState(false);

    const [uploading, setUploading] = useState(false);

    // Seções colapsáveis
    const [openSections, setOpenSections] = useState<Record<string, boolean>>({
        headline: true, subheadline: true, cta_primary: true,
        hero_image: true, benefits: true, cta_secondary: false,
    });

    const toggleSection = (key: string) => {
        setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    /* ── Injetar highlight script no iframe ──────────────── */
    const injectHighlightScript = useCallback((mappedEls: MappedElements) => {
        const doc = iframeRef.current?.contentDocument;
        if (!doc) return;

        // Highlight nos elementos mapeados
        const selectors = Object.values(mappedEls)
            .flat()
            .filter((el): el is MappedElement => !!el && typeof el === "object" && "selector" in el)
            .map((el) => el.selector);

        selectors.forEach((sel) => {
            try {
                const el = doc.querySelector(sel);
                if (el) {
                    (el as HTMLElement).style.outline = "2px solid #22c55e";
                    (el as HTMLElement).style.outlineOffset = "2px";
                }
            } catch { /* seletor inválido */ }
        });

        // Hover effect em todos os elementos
        const style = doc.createElement("style");
        style.textContent = `
            *:hover { outline: 2px dashed rgba(108, 99, 255, 0.25) !important; }
        `;
        doc.head.appendChild(style);
    }, []);

    /* ── Atualizar elemento no iframe ────────────────────── */
    const updateIframeElement = useCallback((selector: string, updates: Record<string, string>) => {
        const doc = iframeRef.current?.contentDocument;
        if (!doc) return;
        try {
            const el = doc.querySelector(selector) as HTMLElement | null;
            if (!el) return;
            if (updates.text !== undefined) el.innerText = updates.text;
            if (updates.src !== undefined) (el as HTMLImageElement).src = updates.src;
            if (updates.alt !== undefined) (el as HTMLImageElement).alt = updates.alt;
            if (updates.href !== undefined) (el as HTMLAnchorElement).href = updates.href;
            if (updates.backgroundColor) el.style.backgroundColor = updates.backgroundColor;
            if (updates.color) el.style.color = updates.color;
        } catch { /* seletor inválido */ }
    }, []);

    /* ── Analisar com IA ─────────────────────────────────── */
    const handleAnalyze = async () => {
        setAnalyzing(true);
        setAnalyzeError(null);
        try {
            const res = await fetch("/api/ai/map-elements", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ html: initialHtml }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Falha na análise");

            const mapped = data.elements as MappedElements;
            setElements(mapped);

            // Preencher campos
            if (mapped.headline) setHeadline(mapped.headline.text || "");
            if (mapped.subheadline) setSubheadline(mapped.subheadline.text || "");
            if (mapped.cta_primary) {
                setCtaText(mapped.cta_primary.text || "");
                setCtaHref(mapped.cta_primary.href || "");
                setCtaBgColor(mapped.cta_primary.bg_color || "#000000");
                setCtaTextColor(mapped.cta_primary.text_color || "#ffffff");
            }
            if (mapped.hero_image) {
                setHeroSrc(mapped.hero_image.src || "");
                setHeroAlt(mapped.hero_image.alt || "");
            }
            if (mapped.benefits) {
                setBenefits(mapped.benefits.map((b) => b.text || ""));
            }
            if (mapped.cta_secondary) {
                setCta2Text(mapped.cta_secondary.text || "");
                setCta2Href(mapped.cta_secondary.href || "");
            }

            // Injetar highlights
            setTimeout(() => injectHighlightScript(mapped), 500);
        } catch (err) {
            setAnalyzeError(err instanceof Error ? err.message : "Erro ao analisar");
        } finally {
            setAnalyzing(false);
        }
    };

    /* ── Reescrever com IA ───────────────────────────────── */
    const handleRewrite = async () => {
        if (!elements || !oferta.trim()) return;
        setRewriting(true);
        try {
            const res = await fetch("/api/ai/rewrite-texts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ elements, oferta }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Falha na reescrita");

            const rewritten = data.elements as MappedElements;

            // Aplicar tudo
            if (rewritten.headline) {
                setHeadline(rewritten.headline.text);
                if (elements.headline) updateIframeElement(elements.headline.selector, { text: rewritten.headline.text });
            }
            if (rewritten.subheadline) {
                setSubheadline(rewritten.subheadline.text);
                if (elements.subheadline) updateIframeElement(elements.subheadline.selector, { text: rewritten.subheadline.text });
            }
            if (rewritten.cta_primary) {
                setCtaText(rewritten.cta_primary.text);
                if (rewritten.cta_primary.href) setCtaHref(rewritten.cta_primary.href);
                if (elements.cta_primary) {
                    updateIframeElement(elements.cta_primary.selector, {
                        text: rewritten.cta_primary.text,
                        ...(rewritten.cta_primary.href ? { href: rewritten.cta_primary.href } : {}),
                    });
                }
            }
            if (rewritten.benefits && elements.benefits) {
                const newBenefits = rewritten.benefits.map((b) => b.text);
                setBenefits(newBenefits);
                rewritten.benefits.forEach((b, i) => {
                    if (elements.benefits?.[i]) {
                        updateIframeElement(elements.benefits[i].selector, { text: b.text });
                    }
                });
            }
            if (rewritten.cta_secondary) {
                setCta2Text(rewritten.cta_secondary.text);
                if (rewritten.cta_secondary.href) setCta2Href(rewritten.cta_secondary.href);
                if (elements.cta_secondary) {
                    updateIframeElement(elements.cta_secondary.selector, {
                        text: rewritten.cta_secondary.text,
                        ...(rewritten.cta_secondary.href ? { href: rewritten.cta_secondary.href } : {}),
                    });
                }
            }

            setRewriteOpen(false);
            setOferta("");
        } catch (err) {
            alert(err instanceof Error ? err.message : "Erro ao reescrever");
        } finally {
            setRewriting(false);
        }
    };

    /* ── Upload de imagem ────────────────────────────────── */
    const handleImageUpload = async (file: File) => {
        setUploading(true);
        try {
            const formData = new FormData();
            formData.append("file", file);
            const res = await fetch("/api/upload-asset", { method: "POST", body: formData });
            const data = await res.json();
            const url = data.url || (data.data && data.data[0]) || "";
            if (url) {
                setHeroSrc(url);
                if (elements?.hero_image) {
                    updateIframeElement(elements.hero_image.selector, { src: url });
                }
            }
        } catch (err) {
            console.error("Upload failed:", err);
        } finally {
            setUploading(false);
        }
    };

    /* ── Serializar HTML modificado ──────────────────────── */
    const getModifiedHtml = useCallback((): string => {
        const doc = iframeRef.current?.contentDocument;
        if (!doc) return initialHtml;
        return "<!DOCTYPE html>\n" + doc.documentElement.outerHTML;
    }, [initialHtml]);

    /* ── Salvar ──────────────────────────────────────────── */
    const handleSaveClick = useCallback(() => {
        onSave(getModifiedHtml());
    }, [onSave, getModifiedHtml]);

    // Escutar Ctrl+S / grapes-save
    useEffect(() => {
        const onSaveEvent = () => handleSaveClick();
        window.addEventListener("grapes-save", onSaveEvent);
        return () => window.removeEventListener("grapes-save", onSaveEvent);
    }, [handleSaveClick]);

    /* ── RENDER ───────────────────────────────────────────── */
    return (
        <div className="page-editor-container">
            {/* ═══ IFRAME ═══ */}
            <div className="page-editor-iframe-wrap">
                <iframe
                    ref={iframeRef}
                    srcDoc={initialHtml}
                    className="page-editor-iframe"
                    sandbox="allow-same-origin allow-scripts"
                    title="Prévia da página"
                />
            </div>

            {/* ═══ PAINEL DIREITO ═══ */}
            <div className="page-editor-panel">
                <div className="page-editor-panel-scroll">
                    {!elements && !analyzing && (
                        /* Estado inicial */
                        <div className="page-editor-initial">
                            <div className="page-editor-initial-icon">✨</div>
                            <h3 className="page-editor-initial-title">Analisar página com IA</h3>
                            <p className="page-editor-initial-desc">
                                A IA vai identificar os elementos editáveis da página: títulos, botões, imagens e textos.
                            </p>
                            <button
                                className="page-editor-analyze-btn"
                                onClick={handleAnalyze}
                            >
                                ✨ Analisar página com IA
                            </button>
                            {analyzeError && (
                                <p className="page-editor-error">{analyzeError}</p>
                            )}
                        </div>
                    )}

                    {analyzing && (
                        <div className="page-editor-loading">
                            <div className="spinner" style={{ width: 32, height: 32, borderWidth: 3 }} />
                            <p>Analisando página...</p>
                            <p className="page-editor-loading-sub">Isso pode levar alguns segundos</p>
                        </div>
                    )}

                    {elements && !analyzing && (
                        <>
                            {/* ─── HEADLINE ─── */}
                            {elements.headline && (
                                <div className="pe-section">
                                    <button className="pe-section-header" onClick={() => toggleSection("headline")}>
                                        <span>📝 Título Principal</span>
                                        <span className="pe-chevron">{openSections.headline ? "▾" : "▸"}</span>
                                    </button>
                                    {openSections.headline && (
                                        <div className="pe-section-body">
                                            <label className="pe-label">Texto</label>
                                            <textarea
                                                className="pe-textarea"
                                                value={headline}
                                                onChange={(e) => {
                                                    setHeadline(e.target.value);
                                                    updateIframeElement(elements.headline!.selector, { text: e.target.value });
                                                }}
                                                rows={3}
                                            />
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ─── SUBTÍTULO ─── */}
                            {elements.subheadline && (
                                <div className="pe-section">
                                    <button className="pe-section-header" onClick={() => toggleSection("subheadline")}>
                                        <span>📄 Subtítulo</span>
                                        <span className="pe-chevron">{openSections.subheadline ? "▾" : "▸"}</span>
                                    </button>
                                    {openSections.subheadline && (
                                        <div className="pe-section-body">
                                            <label className="pe-label">Texto</label>
                                            <textarea
                                                className="pe-textarea"
                                                value={subheadline}
                                                onChange={(e) => {
                                                    setSubheadline(e.target.value);
                                                    updateIframeElement(elements.subheadline!.selector, { text: e.target.value });
                                                }}
                                                rows={3}
                                            />
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ─── BOTÃO PRINCIPAL ─── */}
                            {elements.cta_primary && (
                                <div className="pe-section">
                                    <button className="pe-section-header" onClick={() => toggleSection("cta_primary")}>
                                        <span>🔘 Botão Principal</span>
                                        <span className="pe-chevron">{openSections.cta_primary ? "▾" : "▸"}</span>
                                    </button>
                                    {openSections.cta_primary && (
                                        <div className="pe-section-body">
                                            <label className="pe-label">Texto do Botão</label>
                                            <input
                                                className="pe-input"
                                                value={ctaText}
                                                onChange={(e) => {
                                                    setCtaText(e.target.value);
                                                    updateIframeElement(elements.cta_primary!.selector, { text: e.target.value });
                                                }}
                                            />

                                            <label className="pe-label">URL (href)</label>
                                            <input
                                                className="pe-input"
                                                value={ctaHref}
                                                onChange={(e) => {
                                                    setCtaHref(e.target.value);
                                                    updateIframeElement(elements.cta_primary!.selector, { href: e.target.value });
                                                }}
                                                placeholder="https://..."
                                            />

                                            <div className="pe-row">
                                                <div className="pe-field">
                                                    <label className="pe-label">Cor de Fundo</label>
                                                    <div className="pe-color-wrap">
                                                        <input
                                                            type="color"
                                                            className="pe-color"
                                                            value={ctaBgColor}
                                                            onChange={(e) => {
                                                                setCtaBgColor(e.target.value);
                                                                updateIframeElement(elements.cta_primary!.selector, { backgroundColor: e.target.value });
                                                            }}
                                                        />
                                                        <span className="pe-color-hex">{ctaBgColor}</span>
                                                    </div>
                                                </div>
                                                <div className="pe-field">
                                                    <label className="pe-label">Cor do Texto</label>
                                                    <div className="pe-color-wrap">
                                                        <input
                                                            type="color"
                                                            className="pe-color"
                                                            value={ctaTextColor}
                                                            onChange={(e) => {
                                                                setCtaTextColor(e.target.value);
                                                                updateIframeElement(elements.cta_primary!.selector, { color: e.target.value });
                                                            }}
                                                        />
                                                        <span className="pe-color-hex">{ctaTextColor}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ─── IMAGEM HERO ─── */}
                            {elements.hero_image && (
                                <div className="pe-section">
                                    <button className="pe-section-header" onClick={() => toggleSection("hero_image")}>
                                        <span>🖼️ Imagem Principal</span>
                                        <span className="pe-chevron">{openSections.hero_image ? "▾" : "▸"}</span>
                                    </button>
                                    {openSections.hero_image && (
                                        <div className="pe-section-body">
                                            {heroSrc && (
                                                <div className="pe-image-preview">
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img src={heroSrc} alt="Preview" />
                                                </div>
                                            )}

                                            <label className="pe-label">URL da Imagem</label>
                                            <input
                                                className="pe-input"
                                                value={heroSrc}
                                                onChange={(e) => {
                                                    setHeroSrc(e.target.value);
                                                    updateIframeElement(elements.hero_image!.selector, { src: e.target.value });
                                                }}
                                                placeholder="https://..."
                                            />

                                            <div className="pe-row" style={{ marginTop: 8 }}>
                                                <button
                                                    className="pe-upload-btn"
                                                    onClick={() => fileInputRef.current?.click()}
                                                    disabled={uploading}
                                                >
                                                    {uploading ? "Enviando..." : "📁 Upload"}
                                                </button>
                                                <input
                                                    ref={fileInputRef}
                                                    type="file"
                                                    accept="image/*"
                                                    style={{ display: "none" }}
                                                    onChange={(e) => {
                                                        const file = e.target.files?.[0];
                                                        if (file) handleImageUpload(file);
                                                    }}
                                                />
                                            </div>

                                            <label className="pe-label">Alt Text</label>
                                            <input
                                                className="pe-input"
                                                value={heroAlt}
                                                onChange={(e) => {
                                                    setHeroAlt(e.target.value);
                                                    updateIframeElement(elements.hero_image!.selector, { alt: e.target.value });
                                                }}
                                                placeholder="Descrição da imagem"
                                            />
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ─── BENEFÍCIOS ─── */}
                            {elements.benefits && elements.benefits.length > 0 && (
                                <div className="pe-section">
                                    <button className="pe-section-header" onClick={() => toggleSection("benefits")}>
                                        <span>✅ Benefícios ({elements.benefits.length})</span>
                                        <span className="pe-chevron">{openSections.benefits ? "▾" : "▸"}</span>
                                    </button>
                                    {openSections.benefits && (
                                        <div className="pe-section-body">
                                            {benefits.map((b, i) => (
                                                <div key={i} style={{ marginBottom: 8 }}>
                                                    <label className="pe-label">Benefício {i + 1}</label>
                                                    <textarea
                                                        className="pe-textarea"
                                                        value={b}
                                                        rows={2}
                                                        onChange={(e) => {
                                                            const newBenefits = [...benefits];
                                                            newBenefits[i] = e.target.value;
                                                            setBenefits(newBenefits);
                                                            if (elements.benefits?.[i]) {
                                                                updateIframeElement(elements.benefits[i].selector, { text: e.target.value });
                                                            }
                                                        }}
                                                    />
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ─── BOTÃO SECUNDÁRIO ─── */}
                            {elements.cta_secondary && (
                                <div className="pe-section">
                                    <button className="pe-section-header" onClick={() => toggleSection("cta_secondary")}>
                                        <span>🔗 Botão Secundário</span>
                                        <span className="pe-chevron">{openSections.cta_secondary ? "▾" : "▸"}</span>
                                    </button>
                                    {openSections.cta_secondary && (
                                        <div className="pe-section-body">
                                            <label className="pe-label">Texto</label>
                                            <input
                                                className="pe-input"
                                                value={cta2Text}
                                                onChange={(e) => {
                                                    setCta2Text(e.target.value);
                                                    updateIframeElement(elements.cta_secondary!.selector, { text: e.target.value });
                                                }}
                                            />
                                            <label className="pe-label">URL (href)</label>
                                            <input
                                                className="pe-input"
                                                value={cta2Href}
                                                onChange={(e) => {
                                                    setCta2Href(e.target.value);
                                                    updateIframeElement(elements.cta_secondary!.selector, { href: e.target.value });
                                                }}
                                                placeholder="https://..."
                                            />
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ─── REESCREVER COM IA ─── */}
                            <div className="pe-rewrite-section">
                                <button
                                    className="pe-rewrite-btn"
                                    onClick={() => setRewriteOpen(true)}
                                >
                                    ✨ Reescrever com IA
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* ═══ MODAL REESCRITA ═══ */}
            {rewriteOpen && (
                <div className="pe-modal-overlay" onClick={() => !rewriting && setRewriteOpen(false)}>
                    <div className="pe-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="pe-modal-header">
                            <h3>✨ Reescrever textos com IA</h3>
                            <button className="pe-modal-close" onClick={() => !rewriting && setRewriteOpen(false)}>✕</button>
                        </div>
                        <div className="pe-modal-body">
                            <label className="pe-label">Descreva sua oferta</label>
                            <textarea
                                className="pe-textarea"
                                value={oferta}
                                onChange={(e) => setOferta(e.target.value)}
                                rows={5}
                                placeholder="Ex: Curso de Marketing Digital com 50% de desconto. Inclui 40 aulas, certificado e acesso vitalício..."
                            />
                            <button
                                className="pe-rewrite-confirm"
                                onClick={handleRewrite}
                                disabled={rewriting || !oferta.trim()}
                            >
                                {rewriting ? (
                                    <>
                                        <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                                        Reescrevendo...
                                    </>
                                ) : (
                                    "✨ Reescrever tudo"
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Hidden file input */}
            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleImageUpload(file);
                }}
            />
        </div>
    );
}
