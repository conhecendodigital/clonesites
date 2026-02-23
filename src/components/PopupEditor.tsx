"use client";

import { useState, useEffect, useRef, useCallback } from "react";

// ─── Tipos de Elemento ─────────────────────────────────────────────
type ElementType = "text" | "image" | "link" | "section" | "unknown";

interface PopupState {
    visible: boolean;
    x: number;
    y: number;
    type: ElementType;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    component: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    el: any;
}

const TEXT_TAGS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "SPAN", "LI", "LABEL", "TD", "TH", "BLOCKQUOTE", "PRE", "EM", "STRONG", "B", "I", "U"]);
const FONT_SIZES = ["12px", "14px", "16px", "18px", "20px", "24px", "28px", "32px", "36px", "40px", "48px", "56px", "64px", "72px"];
const FONT_WEIGHTS = [
    { value: "400", label: "Normal" },
    { value: "600", label: "Negrito" },
    { value: "800", label: "Extra Negrito" },
];

function detectType(el: HTMLElement): ElementType {
    const tag = el.tagName?.toUpperCase();
    if (!tag) return "unknown";
    if (tag === "IMG") return "image";
    if (tag === "A" || tag === "BUTTON") return "link";
    if (TEXT_TAGS.has(tag)) return "text";
    if (["DIV", "SECTION", "HEADER", "FOOTER", "NAV", "MAIN", "ARTICLE", "ASIDE", "FORM"].includes(tag)) return "section";
    return "unknown";
}

function getComputedValue(el: HTMLElement, prop: string): string {
    try {
        const win = el.ownerDocument?.defaultView;
        if (!win) return "";
        return win.getComputedStyle(el).getPropertyValue(prop);
    } catch {
        return "";
    }
}

// ─── Componente Principal ───────────────────────────────────────────
export default function PopupEditor() {
    const [popup, setPopup] = useState<PopupState>({
        visible: false, x: 0, y: 0, type: "unknown", component: null, el: null,
    });

    // Campos do form
    const [textContent, setTextContent] = useState("");
    const [textColor, setTextColor] = useState("#000000");
    const [fontSize, setFontSize] = useState("16px");
    const [fontWeight, setFontWeight] = useState("400");
    const [bgColor, setBgColor] = useState("#ffffff");

    const [imgSrc, setImgSrc] = useState("");
    const [imgAlt, setImgAlt] = useState("");

    const [linkText, setLinkText] = useState("");
    const [linkHref, setLinkHref] = useState("");
    const [linkTarget, setLinkTarget] = useState("");
    const [linkBgColor, setLinkBgColor] = useState("#000000");
    const [linkTextColor, setLinkTextColor] = useState("#ffffff");

    const [sectionBgColor, setSectionBgColor] = useState("#ffffff");
    const [sectionPadding, setSectionPadding] = useState("0");
    const [sectionBorderRadius, setSectionBorderRadius] = useState("0");

    const popupRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);

    // ─── Abrir popup ao selecionar componente ──────────────────────
    const handleSelection = useCallback((component: any) => {
        if (!component) {
            setPopup((p) => ({ ...p, visible: false }));
            return;
        }

        const el = component.getEl();
        if (!el) return;

        const type = detectType(el);
        if (type === "unknown") return;

        // Posicionar popup perto do elemento
        const rect = el.getBoundingClientRect();
        const iframe = document.querySelector(".gjs-frame") as HTMLIFrameElement;
        const iframeRect = iframe?.getBoundingClientRect() || { left: 0, top: 0 };

        let x = iframeRect.left + rect.right + 12;
        let y = iframeRect.top + rect.top;

        // Se ultrapassa a tela, posicionar à esquerda
        if (x + 320 > window.innerWidth) {
            x = iframeRect.left + rect.left - 320 - 12;
        }
        if (x < 0) x = 12;

        // Se ultrapassa verticalmente
        if (y + 400 > window.innerHeight) {
            y = window.innerHeight - 420;
        }
        if (y < 60) y = 60;

        // Preencher campos conforme tipo
        if (type === "text") {
            setTextContent(el.innerText || "");
            setTextColor(rgbToHex(getComputedValue(el, "color")));
            setFontSize(getComputedValue(el, "font-size") || "16px");
            setFontWeight(getComputedValue(el, "font-weight") || "400");
        } else if (type === "image") {
            setImgSrc(el.getAttribute("src") || "");
            setImgAlt(el.getAttribute("alt") || "");
        } else if (type === "link") {
            setLinkText(el.innerText || "");
            setLinkHref(el.getAttribute("href") || "");
            setLinkTarget(el.getAttribute("target") || "");
            setLinkBgColor(rgbToHex(getComputedValue(el, "background-color")));
            setLinkTextColor(rgbToHex(getComputedValue(el, "color")));
        } else if (type === "section") {
            setSectionBgColor(rgbToHex(getComputedValue(el, "background-color")));
            setSectionPadding(parseInt(getComputedValue(el, "padding-top") || "0", 10).toString());
            setSectionBorderRadius(parseInt(getComputedValue(el, "border-radius") || "0", 10).toString());
        }

        setPopup({ visible: true, x, y, type, component, el });
    }, []);

    // ─── Listener do editor ────────────────────────────────────────
    useEffect(() => {
        const onSelected = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            handleSelection(detail);
        };
        const onDeselected = () => {
            setPopup((p) => ({ ...p, visible: false }));
        };

        window.addEventListener("popup-editor:selected", onSelected);
        window.addEventListener("popup-editor:deselected", onDeselected);

        return () => {
            window.removeEventListener("popup-editor:selected", onSelected);
            window.removeEventListener("popup-editor:deselected", onDeselected);
        };
    }, [handleSelection]);

    // ─── Fechar com ESC ────────────────────────────────────────────
    useEffect(() => {
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === "Escape") setPopup((p) => ({ ...p, visible: false }));
        };
        window.addEventListener("keydown", handleEsc);
        return () => window.removeEventListener("keydown", handleEsc);
    }, []);

    // ─── Fechar ao clicar fora ─────────────────────────────────────
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
                setPopup((p) => ({ ...p, visible: false }));
            }
        };
        if (popup.visible) {
            document.addEventListener("mousedown", handleClickOutside);
            return () => document.removeEventListener("mousedown", handleClickOutside);
        }
    }, [popup.visible]);

    // ─── Aplicar TEXTO ─────────────────────────────────────────────
    const applyText = () => {
        const { component } = popup;
        if (!component) return;
        component.set("content", textContent);
        component.addStyle({
            color: textColor,
            "font-size": fontSize,
            "font-weight": fontWeight,
        });
        setPopup((p) => ({ ...p, visible: false }));
    };

    // ─── Aplicar IMAGEM ────────────────────────────────────────────
    const applyImage = () => {
        const { component } = popup;
        if (!component) return;
        component.set("src", imgSrc);
        component.addAttributes({ src: imgSrc, alt: imgAlt });
        setPopup((p) => ({ ...p, visible: false }));
    };

    // ─── Upload de imagem ──────────────────────────────────────────
    const handleImageUpload = async (file: File) => {
        setUploading(true);
        try {
            const formData = new FormData();
            formData.append("file", file);
            const res = await fetch("/api/upload-asset", { method: "POST", body: formData });
            const data = await res.json();
            if (data.url) {
                setImgSrc(data.url);
            } else if (data.data && data.data[0]) {
                setImgSrc(data.data[0]);
            }
        } catch (err) {
            console.error("Upload failed:", err);
        } finally {
            setUploading(false);
        }
    };

    // ─── Aplicar LINK/BOTÃO ───────────────────────────────────────
    const applyLink = () => {
        const { component } = popup;
        if (!component) return;
        component.set("content", linkText);
        component.addAttributes({ href: linkHref, target: linkTarget || null });
        component.addStyle({
            "background-color": linkBgColor,
            color: linkTextColor,
        });
        setPopup((p) => ({ ...p, visible: false }));
    };

    // ─── Aplicar SEÇÃO ─────────────────────────────────────────────
    const applySection = () => {
        const { component } = popup;
        if (!component) return;
        component.addStyle({
            "background-color": sectionBgColor,
            padding: `${sectionPadding}px`,
            "border-radius": `${sectionBorderRadius}px`,
        });
        setPopup((p) => ({ ...p, visible: false }));
    };

    if (!popup.visible) return null;

    // ─── RENDER ────────────────────────────────────────────────────
    return (
        <div
            ref={popupRef}
            className="popup-editor"
            style={{ left: popup.x, top: popup.y }}
        >
            {/* Header */}
            <div className="popup-editor-header">
                <span className="popup-editor-type">
                    {popup.type === "text" && "✏️ Texto"}
                    {popup.type === "image" && "🖼️ Imagem"}
                    {popup.type === "link" && "🔗 Link / Botão"}
                    {popup.type === "section" && "📦 Seção"}
                </span>
                <button
                    className="popup-editor-close"
                    onClick={() => setPopup((p) => ({ ...p, visible: false }))}
                >
                    ✕
                </button>
            </div>

            <div className="popup-editor-body">
                {/* ═══ TEXTO ═══ */}
                {popup.type === "text" && (
                    <>
                        <label className="popup-label">Conteúdo</label>
                        <textarea
                            className="popup-textarea"
                            value={textContent}
                            onChange={(e) => setTextContent(e.target.value)}
                            rows={3}
                        />

                        <div className="popup-row">
                            <div className="popup-field">
                                <label className="popup-label">Cor do Texto</label>
                                <div className="popup-color-wrap">
                                    <input
                                        type="color"
                                        value={textColor}
                                        onChange={(e) => setTextColor(e.target.value)}
                                        className="popup-color"
                                    />
                                    <span className="popup-color-hex">{textColor}</span>
                                </div>
                            </div>
                        </div>

                        <div className="popup-row">
                            <div className="popup-field">
                                <label className="popup-label">Tamanho</label>
                                <select
                                    className="popup-select"
                                    value={fontSize}
                                    onChange={(e) => setFontSize(e.target.value)}
                                >
                                    {FONT_SIZES.map((s) => (
                                        <option key={s} value={s}>{s}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="popup-field">
                                <label className="popup-label">Peso</label>
                                <select
                                    className="popup-select"
                                    value={fontWeight}
                                    onChange={(e) => setFontWeight(e.target.value)}
                                >
                                    {FONT_WEIGHTS.map((w) => (
                                        <option key={w.value} value={w.value}>{w.label}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <button className="popup-apply" onClick={applyText}>
                            Aplicar
                        </button>
                    </>
                )}

                {/* ═══ IMAGEM ═══ */}
                {popup.type === "image" && (
                    <>
                        <label className="popup-label">URL da Imagem</label>
                        <input
                            type="text"
                            className="popup-input"
                            value={imgSrc}
                            onChange={(e) => setImgSrc(e.target.value)}
                            placeholder="https://..."
                        />

                        <div className="popup-row" style={{ marginTop: 8 }}>
                            <button
                                className="popup-upload-btn"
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

                        <label className="popup-label" style={{ marginTop: 8 }}>Alt Text</label>
                        <input
                            type="text"
                            className="popup-input"
                            value={imgAlt}
                            onChange={(e) => setImgAlt(e.target.value)}
                            placeholder="Descrição da imagem"
                        />

                        <button className="popup-apply" onClick={applyImage}>
                            Aplicar
                        </button>
                    </>
                )}

                {/* ═══ LINK / BOTÃO ═══ */}
                {popup.type === "link" && (
                    <>
                        <label className="popup-label">Texto</label>
                        <input
                            type="text"
                            className="popup-input"
                            value={linkText}
                            onChange={(e) => setLinkText(e.target.value)}
                        />

                        <label className="popup-label">URL (href)</label>
                        <input
                            type="text"
                            className="popup-input"
                            value={linkHref}
                            onChange={(e) => setLinkHref(e.target.value)}
                            placeholder="https://..."
                        />

                        <label className="popup-label">Abrir em</label>
                        <select
                            className="popup-select"
                            value={linkTarget}
                            onChange={(e) => setLinkTarget(e.target.value)}
                        >
                            <option value="">Mesma aba</option>
                            <option value="_blank">Nova aba</option>
                        </select>

                        <div className="popup-row" style={{ marginTop: 8 }}>
                            <div className="popup-field">
                                <label className="popup-label">Cor de Fundo</label>
                                <div className="popup-color-wrap">
                                    <input
                                        type="color"
                                        value={linkBgColor}
                                        onChange={(e) => setLinkBgColor(e.target.value)}
                                        className="popup-color"
                                    />
                                    <span className="popup-color-hex">{linkBgColor}</span>
                                </div>
                            </div>
                            <div className="popup-field">
                                <label className="popup-label">Cor do Texto</label>
                                <div className="popup-color-wrap">
                                    <input
                                        type="color"
                                        value={linkTextColor}
                                        onChange={(e) => setLinkTextColor(e.target.value)}
                                        className="popup-color"
                                    />
                                    <span className="popup-color-hex">{linkTextColor}</span>
                                </div>
                            </div>
                        </div>

                        <button className="popup-apply" onClick={applyLink}>
                            Aplicar
                        </button>
                    </>
                )}

                {/* ═══ SEÇÃO ═══ */}
                {popup.type === "section" && (
                    <>
                        <div className="popup-field">
                            <label className="popup-label">Cor de Fundo</label>
                            <div className="popup-color-wrap">
                                <input
                                    type="color"
                                    value={sectionBgColor}
                                    onChange={(e) => setSectionBgColor(e.target.value)}
                                    className="popup-color"
                                />
                                <span className="popup-color-hex">{sectionBgColor}</span>
                            </div>
                        </div>

                        <div className="popup-row" style={{ marginTop: 8 }}>
                            <div className="popup-field">
                                <label className="popup-label">Padding (px)</label>
                                <input
                                    type="number"
                                    className="popup-input"
                                    value={sectionPadding}
                                    onChange={(e) => setSectionPadding(e.target.value)}
                                    min="0"
                                />
                            </div>
                            <div className="popup-field">
                                <label className="popup-label">Border Radius (px)</label>
                                <input
                                    type="number"
                                    className="popup-input"
                                    value={sectionBorderRadius}
                                    onChange={(e) => setSectionBorderRadius(e.target.value)}
                                    min="0"
                                />
                            </div>
                        </div>

                        <button className="popup-apply" onClick={applySection}>
                            Aplicar
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}

// ─── Utilitários ──────────────────────────────────────────────────
function rgbToHex(rgb: string): string {
    if (!rgb || rgb === "transparent" || rgb === "rgba(0, 0, 0, 0)") return "#00000000";
    const match = rgb.match(/\d+/g);
    if (!match || match.length < 3) return "#000000";
    const r = parseInt(match[0]);
    const g = parseInt(match[1]);
    const b = parseInt(match[2]);
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}
