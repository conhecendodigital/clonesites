import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/supabase-server";
import { validateOrigin } from "@/lib/validate-origin";

export const maxDuration = 60;

// Limites por tipo (em bytes)
const LIMITES: Record<string, number> = {
    video: 200 * 1024 * 1024,       // 200MB
    imagem: 10 * 1024 * 1024,       // 10MB
    depoimento: 5 * 1024 * 1024,    // 5MB
};

const TIPOS_PERMITIDOS: Record<string, string[]> = {
    video: ["video/mp4", "video/webm"],
    imagem: ["image/jpeg", "image/png", "image/webp", "image/gif"],
    depoimento: ["image/jpeg", "image/png", "image/webp"],
};

// Todos os tipos aceitos (fallback quando 'tipo' não é informado)
const TODOS_TIPOS = [
    "image/jpeg", "image/png", "image/webp", "image/gif",
    "video/mp4", "video/webm",
];

export async function POST(req: NextRequest) {
    if (!validateOrigin(req)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const formData = await req.formData();
        const file = formData.get("file") as File;
        const tipo = (formData.get("tipo") as string) || "";

        if (!file) {
            return NextResponse.json({ error: "Arquivo não enviado" }, { status: 400 });
        }

        // Determinar tipo efetivo
        const tipoEfetivo = tipo && LIMITES[tipo] ? tipo : (
            file.type.startsWith("video") ? "video" : "imagem"
        );

        // Validar tipo de arquivo
        const tiposAceitos = TIPOS_PERMITIDOS[tipoEfetivo] || TODOS_TIPOS;
        if (!tiposAceitos.includes(file.type)) {
            return NextResponse.json(
                { error: `Tipo de arquivo não permitido para ${tipoEfetivo}. Aceitos: ${tiposAceitos.join(", ")}` },
                { status: 400 }
            );
        }

        // Validar tamanho
        const limiteBytes = LIMITES[tipoEfetivo] || LIMITES.imagem;
        const limiteMB = Math.round(limiteBytes / (1024 * 1024));
        if (file.size > limiteBytes) {
            return NextResponse.json(
                { error: `Arquivo muito grande (máx ${limiteMB}MB para ${tipoEfetivo})` },
                { status: 400 }
            );
        }

        const ext = file.name.split(".").pop();
        const nome = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

        // Pasta por tipo
        const pastas: Record<string, string> = {
            video: "videos",
            imagem: "imagens",
            depoimento: "depoimentos",
        };
        const pasta = pastas[tipoEfetivo] || "imagens";
        const caminho = `${pasta}/${nome}`;

        const bytes = await file.arrayBuffer();
        const supabase = getSupabaseServer();
        const { error } = await supabase.storage
            .from("pageai-assets")
            .upload(caminho, Buffer.from(bytes), { contentType: file.type });

        if (error) throw error;

        const { data } = supabase.storage
            .from("pageai-assets")
            .getPublicUrl(caminho);

        return NextResponse.json({ url: data.publicUrl });
    } catch (err: any) {
        console.error("Upload error:", err);
        return NextResponse.json({ error: err.message || "Erro no upload" }, { status: 500 });
    }
}
