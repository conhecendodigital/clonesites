"use client";

import { useEffect, useRef, useCallback } from "react";
import grapesjs, { Editor } from "grapesjs";
import "grapesjs/dist/css/grapes.min.css";
// @ts-ignore
import presetWebpage from "grapesjs-preset-webpage";
// @ts-ignore
import pluginExport from "grapesjs-plugin-export";
// @ts-ignore
import blocksBasic from "grapesjs-blocks-basic";
// @ts-ignore
import pluginForms from "grapesjs-plugin-forms";

interface GrapesEditorProps {
    initialHtml: string;
    initialCss: string;
    onSave: (html: string, css: string) => void;
}

export default function GrapesEditor({ initialHtml, initialCss, onSave }: GrapesEditorProps) {
    const editorRef = useRef<Editor | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    const handleSave = useCallback(() => {
        if (!editorRef.current) return;
        const html = editorRef.current.getHtml();
        const css = editorRef.current.getCss() || "";
        onSave(html, css);
    }, [onSave]);

    useEffect(() => {
        if (!containerRef.current || editorRef.current) return;

        const editor = grapesjs.init({
            container: containerRef.current,
            fromElement: false,
            height: "100%",
            width: "auto",
            components: initialHtml,
            style: initialCss,
            storageManager: false,
            noticeOnUnload: false,
            protectedCss: "",
            undoManager: { trackSelection: false },

            selectorManager: {
                escapeName: (name: string) => name.replace(/([^a-z0-9\-_])/gi, "\\$1"),
                appendTo: "#selectors-panel",
            },

            canvas: { styles: [], scripts: [] },

            deviceManager: {
                devices: [
                    { name: "Desktop", width: "" },
                    { name: "Tablet", width: "768px", widthMedia: "992px" },
                    { name: "Mobile portrait", width: "375px", widthMedia: "480px" },
                ],
            },

            panels: { defaults: [] },
            blockManager: { appendTo: "#blocks-panel" },
            layerManager: { appendTo: "#layers-panel" },

            styleManager: {
                appendTo: "#styles-panel",
                showComputed: true,
                sectors: [
                    {
                        name: "Layout",
                        open: true,
                        buildProps: [
                            "display", "flex-direction", "justify-content", "align-items",
                            "flex-wrap", "gap", "width", "max-width", "min-width",
                            "height", "max-height", "min-height", "overflow",
                        ],
                    },
                    {
                        name: "Espaçamento",
                        open: true,
                        buildProps: [
                            "margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
                            "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
                        ],
                    },
                    {
                        name: "Tipografia",
                        open: true,
                        buildProps: [
                            "font-family", "font-size", "font-weight", "letter-spacing",
                            "line-height", "text-align", "text-decoration",
                            "text-transform", "color",
                        ],
                    },
                    {
                        name: "Fundo e Bordas",
                        open: false,
                        buildProps: [
                            "background-color", "background-image", "background-repeat",
                            "background-position", "background-size",
                            "border", "border-radius", "box-shadow",
                        ],
                    },
                    {
                        name: "Posicionamento",
                        open: false,
                        buildProps: ["position", "top", "right", "bottom", "left", "z-index", "opacity"],
                    },
                ],
            } as any,

            traitManager: { appendTo: "#traits-panel" },

            assetManager: {
                upload: "/api/upload-asset",
                uploadName: "file",
                multiUpload: false,
                autoAdd: true,
            },

            plugins: [presetWebpage, blocksBasic, pluginForms, pluginExport],
            pluginsOpts: {
                "grapesjs-preset-webpage": {
                    modalImportTitle: "Importar HTML",
                    modalImportButton: "Importar",
                    modalImportLabel: "Cole seu HTML aqui",
                    filestackOpts: null,
                    aviaryOpts: false,
                    blocksBasicOpts: { flexGrid: true },
                },
                "grapesjs-blocks-basic": { flexGrid: true },
                "grapesjs-plugin-forms": {},
                "grapesjs-plugin-export": {},
            } as any,
        });

        // Tipos customizados para links e imagens
        editor.on("load", () => {
            editor.DomComponents.addType("link", {
                isComponent: (el: HTMLElement) => el.tagName === "A",
                model: {
                    defaults: {
                        traits: [
                            { type: "text", label: "Texto", name: "content" },
                            { type: "text", label: "URL", name: "href" },
                            {
                                type: "select", label: "Target", name: "target",
                                options: [
                                    { id: "", name: "Mesma aba" },
                                    { id: "_blank", name: "Nova aba" },
                                ],
                            },
                        ],
                    },
                },
            });

            editor.DomComponents.addType("image", {
                isComponent: (el: HTMLElement) => el.tagName === "IMG",
                model: {
                    defaults: {
                        traits: [
                            { type: "text", label: "URL da imagem", name: "src" },
                            { type: "text", label: "Alt text", name: "alt" },
                            { type: "text", label: "Largura", name: "width" },
                        ],
                    },
                },
            });

            // Bloquear navegação e submits no canvas
            const iframeDoc = editor.Canvas.getDocument();
            if (iframeDoc) {
                iframeDoc.addEventListener("click", (e: MouseEvent) => {
                    if ((e.target as HTMLElement).closest("a")) {
                        e.preventDefault();
                        e.stopPropagation();
                    }
                }, true);
                iframeDoc.addEventListener("submit", (e: Event) => {
                    e.preventDefault();
                }, true);
            }
        });

        editor.Commands.add("save-page", { run: () => handleSave() });
        editor.Commands.add("core:undo", { run: (e: Editor) => e.UndoManager.undo() });
        editor.Commands.add("core:redo", { run: (e: Editor) => e.UndoManager.redo() });

        editorRef.current = editor;
        (window as any).__grapesEditor = editor;

        const onSaveEvent = () => handleSave();
        window.addEventListener("grapes-save", onSaveEvent);

        return () => {
            window.removeEventListener("grapes-save", onSaveEvent);
            (window as any).__grapesEditor = null;
            if (editorRef.current) {
                editorRef.current.destroy();
                editorRef.current = null;
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return <div ref={containerRef} className="grapes-editor-container" />;
}
