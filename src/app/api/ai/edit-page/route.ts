import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { validateOrigin } from "@/lib/validate-origin";
import { getSupabaseServer } from "@/lib/supabase-server";

export const maxDuration = 60;

// Rate limit: 30/hora
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
function aiRateLimit(ip: string): boolean {
    const now = Date.now();
    const entry = rateLimitMap.get(ip);
    if (!entry || now > entry.resetAt) {
        rateLimitMap.set(ip, { count: 1, resetAt: now + 3600000 });
        return true;
    }
    if (entry.count >= 30) return false;
    entry.count++;
    return true;
}

const SYSTEM_PROMPT = `Você é um editor de páginas HTML de vendas.
Faça APENAS a mudança solicitada pelo usuário, mantendo TODO o resto intacto.

Regras:
- Manter toda estrutura HTML
- Manter todos os estilos inline existentes
- Se mudar estilos, alterar APENAS os estilos mencionados
- Se adicionar seção, usar o mesmo padrão visual do resto da página
- Todo CSS como style="" inline
- Retornar APENAS o HTML completo modificado, começando com <!DOCTYPE html>
- NÃO adicionar explicações, comentários ou blocos de código markdown`;

export async function POST(request: NextRequest) {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    if (!aiRateLimit(ip)) {
        return NextResponse.json({ error: "Limite atingido (30/hora)" }, { status: 429 });
    }
    if (!validateOrigin(request)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
        return NextResponse.json({ error: "ANTHROPIC_API_KEY não configurada" }, { status: 500 });
    }

    try {
        const body = await request.json();
        console.log("EDIT-PAGE RECEBEU:", {
            pageId: body.pageId,
            instrucao: body.instrucao,
            htmlLength: body.html?.length || 0,
        });

        const { pageId, html, instrucao } = body;

        if (!instrucao) {
            return NextResponse.json({ error: "instrucao é obrigatória" }, { status: 400 });
        }
        if (!html) {
            return NextResponse.json({ error: "html é obrigatório" }, { status: 400 });
        }
        if (!pageId) {
            return NextResponse.json({ error: "pageId é obrigatório" }, { status: 400 });
        }

        // Limit HTML size
        const truncatedHtml = html.length > 50000 ? html.substring(0, 50000) : html;

        const client = new Anthropic({ apiKey });
        const message = await client.messages.create({
            model: "claude-haiku-4-5",
            max_tokens: 8000,
            system: SYSTEM_PROMPT,
            messages: [{
                role: "user",
                content: `Instrução: ${instrucao}\n\nHTML atual:\n${truncatedHtml}`,
            }],
        });

        let editedHtml = message.content
            .filter(b => b.type === "text")
            .map(b => b.type === "text" ? b.text : "")
            .join("");

        editedHtml = editedHtml
            .replace(/^```html?\s*/i, "")
            .replace(/\s*```$/i, "")
            .trim();

        // Save updated HTML to Supabase
        const supabase = getSupabaseServer();
        const bucketName = process.env.STORAGE_BUCKET_NAME || "pages-storage";

        const { data: page } = await supabase
            .from("pages")
            .select("storage_path")
            .eq("id", pageId)
            .single();

        if (page?.storage_path) {
            const htmlBuffer = Buffer.from(editedHtml, "utf-8");
            await supabase.storage
                .from(bucketName)
                .upload(page.storage_path, htmlBuffer, {
                    contentType: "text/html",
                    upsert: true,
                });

            await supabase
                .from("pages")
                .update({ updated_at: new Date().toISOString() })
                .eq("id", pageId);
        }

        return NextResponse.json({ html: editedHtml });
    } catch (error) {
        console.error("Edit page error:", error);
        const msg = error instanceof Error ? error.message : "Erro interno";
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
