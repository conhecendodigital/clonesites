import { NextRequest, NextResponse } from "next/server";
import { validateOrigin } from "@/lib/validate-origin";
import { getSupabaseServer } from "@/lib/supabase-server";

const VALID_TEMPLATES = ["resultado-impossivel", "autoridade-premium", "vsl-sistema"];

export async function POST(request: NextRequest) {
    if (!validateOrigin(request)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    let body: any;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
    }

    const templateId = VALID_TEMPLATES.includes(body.template_id)
        ? body.template_id
        : "resultado-impossivel";

    const supabase = getSupabaseServer();
    const { data: session, error: dbError } = await supabase
        .from("sessions")
        .insert({
            template_id: templateId,
            status: "onboarding",
        })
        .select("id")
        .single();

    if (dbError || !session) {
        console.error("DB error:", dbError);
        return NextResponse.json({ error: "Falha ao criar sessão" }, { status: 500 });
    }

    return NextResponse.json({ sessionId: session.id });
}
