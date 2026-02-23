import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/supabase-server";

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ sessionId: string }> }
) {
    try {
        const { sessionId } = await params;
        const supabase = getSupabaseServer();

        const { data, error } = await supabase
            .from("sessions")
            .select("id, competitor_url, estrutura, respostas, status, template_id")
            .eq("id", sessionId)
            .single();

        if (error || !data) {
            return NextResponse.json({ error: "Sessão não encontrada" }, { status: 404 });
        }

        return NextResponse.json(data);
    } catch (error) {
        console.error("Get session error:", error);
        return NextResponse.json({ error: "Erro interno" }, { status: 500 });
    }
}
