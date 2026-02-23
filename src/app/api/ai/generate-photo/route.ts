import { NextRequest, NextResponse } from "next/server";
import { validateOrigin } from "@/lib/validate-origin";
import { getSupabaseServer } from "@/lib/supabase-server";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
    if (!validateOrigin(req)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const apiKey = process.env.GOOGLE_AI_API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return NextResponse.json(
            { error: "GOOGLE_AI_API_KEY ou GEMINI_API_KEY não configurada" },
            { status: 500 }
        );
    }

    try {
        const { fotos, prompt, promptId, pageId } = await req.json();

        if (!fotos || fotos.length < 2) {
            return NextResponse.json(
                { error: "Envie pelo menos 2 fotos do rosto" },
                { status: 400 }
            );
        }

        if (!prompt) {
            return NextResponse.json(
                { error: "Prompt é obrigatório" },
                { status: 400 }
            );
        }

        const promptFinal = `${prompt}

IMPORTANT: Maintain the exact facial features, face shape, hair, and identity of the person in the reference photos. Generate a photorealistic image. Do not add any text or watermarks.`;

        // Tentar Gemini 2.0 Flash primeiro (suporta referência de rosto)
        let imageBase64: string | null = null;
        let imageMime = "image/jpeg";

        const geminiResult = await tentarGeminiFlash(apiKey, fotos, promptFinal);
        if (geminiResult.success) {
            imageBase64 = geminiResult.data!;
            imageMime = geminiResult.mime || "image/jpeg";
        } else {
            // Fallback para Imagen 3 se Gemini retornar 404 ou 403
            console.log(`Gemini Flash falhou (${geminiResult.status}), tentando Imagen 3...`);
            const imagenResult = await tentarImagen3(apiKey, promptFinal);
            if (imagenResult.success) {
                imageBase64 = imagenResult.data!;
            } else {
                return NextResponse.json(
                    { error: `Erro na geração de imagem. Gemini: ${geminiResult.status}, Imagen: ${imagenResult.status}` },
                    { status: 500 }
                );
            }
        }

        if (!imageBase64) {
            return NextResponse.json(
                { error: "Nenhum modelo retornou imagem. Tente novamente." },
                { status: 500 }
            );
        }

        // Salvar no Supabase Storage
        const buffer = Buffer.from(imageBase64, "base64");
        const fileName = `fotos-geradas/${pageId || "geral"}/${promptId || "foto"}-${Date.now()}.jpg`;

        const supabase = getSupabaseServer();
        const { error: uploadError } = await supabase.storage
            .from("pageai-assets")
            .upload(fileName, buffer, {
                contentType: imageMime,
                upsert: true,
            });

        if (uploadError) {
            console.error("Supabase upload error:", uploadError);
            return NextResponse.json(
                { error: "Erro ao salvar imagem gerada" },
                { status: 500 }
            );
        }

        const { data: urlData } = supabase.storage
            .from("pageai-assets")
            .getPublicUrl(fileName);

        return NextResponse.json({
            url: urlData.publicUrl,
            promptId: promptId || "foto",
        });
    } catch (error) {
        console.error("Generate photo error:", error);
        const msg = error instanceof Error ? error.message : "Erro interno";
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}

// ── Gemini 3 Pro Image Preview (com referência de rosto) ──────────
async function tentarGeminiFlash(
    apiKey: string,
    fotos: string[],
    prompt: string
): Promise<{ success: boolean; data?: string; mime?: string; status?: number }> {
    try {
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image-preview:generateContent?key=${apiKey}`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    contents: [
                        {
                            parts: [
                                ...fotos.map((base64: string) => ({
                                    inline_data: {
                                        mime_type: "image/jpeg",
                                        data: base64.replace(
                                            /^data:image\/\w+;base64,/,
                                            ""
                                        ),
                                    },
                                })),
                                { text: prompt },
                            ],
                        },
                    ],
                    generationConfig: {
                        responseModalities: ["IMAGE", "TEXT"],
                        temperature: 0.6,
                    },
                }),
            }
        );

        if (response.status === 404 || response.status === 403) {
            return { success: false, status: response.status };
        }

        if (!response.ok) {
            return { success: false, status: response.status };
        }

        const data = await response.json();
        const imagePart = data?.candidates?.[0]?.content?.parts?.find(
            (p: any) => p.inline_data?.mime_type?.startsWith("image/")
        );

        if (!imagePart) {
            return { success: false, status: 200 };
        }

        return {
            success: true,
            data: imagePart.inline_data.data,
            mime: imagePart.inline_data.mime_type,
        };
    } catch (err) {
        console.error("Gemini Flash error:", err);
        return { success: false, status: 0 };
    }
}

// ── Imagen 3 (fallback, text-to-image) ───────────────
async function tentarImagen3(
    apiKey: string,
    prompt: string
): Promise<{ success: boolean; data?: string; status?: number }> {
    try {
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-001:predict?key=${apiKey}`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    instances: [{ prompt }],
                    parameters: {
                        sampleCount: 1,
                        aspectRatio: "3:4",
                    },
                }),
            }
        );

        if (!response.ok) {
            return { success: false, status: response.status };
        }

        const data = await response.json();
        const prediction = data?.predictions?.[0];

        if (!prediction?.bytesBase64Encoded) {
            return { success: false, status: 200 };
        }

        return {
            success: true,
            data: prediction.bytesBase64Encoded,
        };
    } catch (err) {
        console.error("Imagen 3 error:", err);
        return { success: false, status: 0 };
    }
}
