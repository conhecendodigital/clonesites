// API Route: Upload de assets (imagens) para Supabase Storage
// Usado pelo Asset Manager do GrapesJS para upload de imagens

import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { validateOrigin } from "@/lib/validate-origin";
import { getSupabaseServer } from "@/lib/supabase-server";
import { v4 as uuidv4 } from "uuid";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp", "image/svg+xml"];
const BUCKET_NAME = "assets";

export async function POST(request: NextRequest) {
    // Rate limiting
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!rateLimit(ip).success) {
        return NextResponse.json({ error: "Muitas requisições" }, { status: 429 });
    }

    // Validação de origem
    if (!validateOrigin(request)) {
        return NextResponse.json({ error: "Proibido" }, { status: 403 });
    }

    try {
        const formData = await request.formData();
        const file = formData.get("file") as File | null;

        if (!file) {
            return NextResponse.json({ error: "Nenhum arquivo enviado" }, { status: 400 });
        }

        // Validar tipo
        if (!ALLOWED_TYPES.includes(file.type)) {
            return NextResponse.json(
                { error: `Tipo não permitido: ${file.type}. Use: JPEG, PNG, GIF, WebP, SVG` },
                { status: 400 }
            );
        }

        // Validar tamanho
        if (file.size > MAX_FILE_SIZE) {
            return NextResponse.json(
                { error: `Arquivo muito grande. Máximo: ${MAX_FILE_SIZE / 1024 / 1024}MB` },
                { status: 413 }
            );
        }

        // Gerar nome único
        const ext = file.name.split(".").pop() || "jpg";
        const fileName = `${uuidv4()}.${ext}`;
        const storagePath = `uploads/${fileName}`;

        // Converter para buffer
        const buffer = Buffer.from(await file.arrayBuffer());

        const supabase = getSupabaseServer();

        // Criar bucket se não existir (ignora erro se já existe)
        await supabase.storage.createBucket(BUCKET_NAME, {
            public: true,
            fileSizeLimit: MAX_FILE_SIZE,
            allowedMimeTypes: ALLOWED_TYPES,
        });

        // Upload
        const { error: uploadError } = await supabase.storage
            .from(BUCKET_NAME)
            .upload(storagePath, buffer, {
                contentType: file.type,
                upsert: false,
            });

        if (uploadError) {
            console.error("Erro no upload:", uploadError);
            return NextResponse.json({ error: "Falha no upload" }, { status: 500 });
        }

        // Obter URL pública
        const { data: urlData } = supabase.storage
            .from(BUCKET_NAME)
            .getPublicUrl(storagePath);

        return NextResponse.json({
            url: urlData.publicUrl,
            name: file.name,
            size: file.size,
            type: file.type,
        }, { status: 201 });

    } catch (error) {
        console.error("Erro no upload de asset:", error);
        return NextResponse.json({ error: "Erro interno" }, { status: 500 });
    }
}
