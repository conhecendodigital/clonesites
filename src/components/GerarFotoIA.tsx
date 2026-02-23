'use client'
import { useState, useRef, useCallback } from 'react'

// ── Tipos ──────────────────────────────────────────────
interface PromptGerado {
    id: string
    titulo: string
    descricao: string
    prompt_pt: string
    prompt_en: string
}

interface ImagemGerada {
    url: string
    promptId: string
    titulo: string
}

interface GerarFotoIAProps {
    pageId: string
    onInserirImagem: (url: string) => void
    contextoProduto?: string
    publicoAlvo?: string
    nicho?: string
    nomeCriador?: string
    transformacao?: string
}

// ── Estilos ────────────────────────────────────────────
const s = {
    card: {
        background: '#1a1a2e', border: '1px solid #2a2a4a',
        borderRadius: 10, padding: 14, marginBottom: 10,
    } as React.CSSProperties,
    label: {
        color: '#6b7280', fontSize: 11, fontWeight: 600,
        textTransform: 'uppercase' as const, display: 'block', marginBottom: 6,
    } as React.CSSProperties,
    input: {
        width: '100%', background: '#0f0f1a', border: '1px solid #2a2a4a',
        color: 'white', borderRadius: 6, padding: '7px 10px', fontSize: 13,
        fontFamily: 'Inter', boxSizing: 'border-box' as const, outline: 'none',
    } as React.CSSProperties,
    btn: {
        width: '100%', background: 'linear-gradient(135deg,#7c3aed,#2563eb)',
        border: 'none', color: 'white', borderRadius: 8, padding: '10px',
        cursor: 'pointer', fontSize: 13, fontWeight: 600,
    } as React.CSSProperties,
    btnSecondary: {
        width: '100%', background: '#1a1a2e', border: '1px solid #2a2a4a',
        color: '#9ca3af', borderRadius: 8, padding: '8px',
        cursor: 'pointer', fontSize: 12,
    } as React.CSSProperties,
    btnDisabled: {
        opacity: 0.5, cursor: 'not-allowed',
    } as React.CSSProperties,
}

// ── Componente principal ───────────────────────────────
export default function GerarFotoIA({
    pageId, onInserirImagem,
    contextoProduto = '', publicoAlvo = '', nicho = '',
    nomeCriador = '', transformacao = '',
}: GerarFotoIAProps) {
    // Etapa 1: Fotos do rosto
    const [fotosBase64, setFotosBase64] = useState<string[]>([])
    const [fotosPreviews, setFotosPreviews] = useState<string[]>([])
    const fileInputRef = useRef<HTMLInputElement>(null)

    // Etapa 2: Prompts gerados
    const [prompts, setPrompts] = useState<PromptGerado[]>([])
    const [gerandoPrompts, setGerandoPrompts] = useState(false)
    const [promptExpandido, setPromptExpandido] = useState<string | null>(null)

    // Contexto editável
    const [produto, setProduto] = useState(contextoProduto)
    const [publico, setPublico] = useState(publicoAlvo)
    const [nichoInput, setNichoInput] = useState(nicho)
    const [estilo, setEstilo] = useState<string>('autoridade')

    // Etapa 3: Geração de imagem
    const [gerandoImagem, setGerandoImagem] = useState<string | null>(null) // promptId sendo gerado
    const [imagensGeradas, setImagensGeradas] = useState<ImagemGerada[]>([])
    const [erro, setErro] = useState('')

    // ── Upload de fotos do rosto ─────────────────────────
    const handleFotoUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files
        if (!files) return

        Array.from(files).forEach(file => {
            if (fotosBase64.length >= 8) return
            const reader = new FileReader()
            reader.onload = () => {
                const result = reader.result as string
                setFotosBase64(prev => [...prev, result])
                setFotosPreviews(prev => [...prev, result])
            }
            reader.readAsDataURL(file)
        })

        // Reset input
        if (fileInputRef.current) fileInputRef.current.value = ''
    }, [fotosBase64.length])

    const removerFoto = (idx: number) => {
        setFotosBase64(prev => prev.filter((_, i) => i !== idx))
        setFotosPreviews(prev => prev.filter((_, i) => i !== idx))
    }

    // ── Gerar prompts via Claude ─────────────────────────
    async function gerarPrompts() {
        if (!produto || !nichoInput) {
            setErro('Preencha produto e nicho antes de gerar prompts.')
            return
        }
        setErro('')
        setGerandoPrompts(true)

        try {
            const res = await fetch('/api/ai/generate-photo-prompts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nomeCriador,
                    produto,
                    nicho: nichoInput,
                    publicoAlvo: publico,
                    transformacao,
                    estilo,
                }),
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error)
            setPrompts(data.prompts || [])
        } catch (err: any) {
            setErro('Erro ao gerar prompts: ' + err.message)
        } finally {
            setGerandoPrompts(false)
        }
    }

    // ── Gerar imagem via Gemini/Imagen ───────────────────
    async function gerarImagem(prompt: PromptGerado) {
        if (fotosBase64.length < 2) {
            setErro('Envie pelo menos 2 fotos do rosto.')
            return
        }
        setErro('')
        setGerandoImagem(prompt.id)

        try {
            const res = await fetch('/api/ai/generate-photo', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    fotos: fotosBase64,
                    prompt: prompt.prompt_en, // inglês para melhor resultado
                    promptId: prompt.id,
                    pageId,
                }),
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error)
            setImagensGeradas(prev => [...prev, {
                url: data.url,
                promptId: prompt.id,
                titulo: prompt.titulo,
            }])
        } catch (err: any) {
            setErro('Erro ao gerar imagem: ' + err.message)
        } finally {
            setGerandoImagem(null)
        }
    }

    // ── Ícones dos prompts ───────────────────────────────
    const icones: Record<string, string> = {
        autoridade: '📌',
        resultado: '🏆',
        conexao: '🤝',
        bastidores: '🎬',
    }

    // ── Render ─────────────────────────────────────────
    return (
        <div style={{ padding: 0 }}>

            {/* ETAPA 1 — Fotos do rosto */}
            <div style={s.card}>
                <label style={s.label}>Etapa 1 — Suas fotos</label>
                <p style={{ color: '#9ca3af', fontSize: 12, marginBottom: 10 }}>
                    Envie 2-8 fotos do rosto (ângulos diferentes, boa luz)
                </p>

                {/* Grid de previews */}
                {fotosPreviews.length > 0 && (
                    <div style={{
                        display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
                        gap: 6, marginBottom: 10
                    }}>
                        {fotosPreviews.map((preview, i) => (
                            <div key={i} style={{
                                position: 'relative', aspectRatio: '1',
                                borderRadius: 8, overflow: 'hidden'
                            }}>
                                <img src={preview} alt={`Foto ${i + 1}`}
                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                <button onClick={() => removerFoto(i)}
                                    style={{
                                        position: 'absolute', top: 2, right: 2,
                                        background: '#000000aa', border: 'none', color: 'white',
                                        borderRadius: '50%', width: 18, height: 18, fontSize: 10,
                                        cursor: 'pointer', display: 'flex', alignItems: 'center',
                                        justifyContent: 'center', lineHeight: 1
                                    }}>✕</button>
                            </div>
                        ))}
                    </div>
                )}

                {fotosBase64.length < 8 && (
                    <label style={{
                        display: 'block', border: '2px dashed #2a2a4a',
                        borderRadius: 8, padding: 16, textAlign: 'center', cursor: 'pointer',
                        color: '#7c3aed', fontSize: 12
                    }}>
                        📁 {fotosBase64.length === 0 ? 'Adicionar fotos do rosto' : `+ Adicionar mais (${fotosBase64.length}/8)`}
                        <input ref={fileInputRef} type="file" accept="image/*" multiple
                            style={{ display: 'none' }} onChange={handleFotoUpload} />
                    </label>
                )}

                <p style={{ color: '#4b5563', fontSize: 11, marginTop: 6, textAlign: 'center' }}>
                    Mín: 2 fotos · Máx: 8 fotos
                </p>
            </div>

            {/* CONTEXTO DO PRODUTO */}
            <div style={s.card}>
                <label style={s.label}>Contexto do produto</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <input value={produto} onChange={e => setProduto(e.target.value)}
                        placeholder="Ex: Curso de copywriting" style={s.input} />
                    <input value={nichoInput} onChange={e => setNichoInput(e.target.value)}
                        placeholder="Nicho (ex: marketing digital)" style={s.input} />
                    <input value={publico} onChange={e => setPublico(e.target.value)}
                        placeholder="Público-alvo (ex: empreendedores)" style={s.input} />
                </div>

                <label style={{ ...s.label, marginTop: 12 }}>Estilo principal</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    {[
                        { id: 'autoridade', label: '📌 Autoridade' },
                        { id: 'resultado', label: '🏆 Resultado' },
                        { id: 'conexao', label: '🤝 Conexão' },
                        { id: 'bastidores', label: '🎬 Bastidores' },
                    ].map(opt => (
                        <button key={opt.id} onClick={() => setEstilo(opt.id)}
                            style={{
                                background: estilo === opt.id ? '#2a1a5e' : '#0f0f1a',
                                border: `1px solid ${estilo === opt.id ? '#7c3aed' : '#2a2a4a'}`,
                                color: estilo === opt.id ? '#a78bfa' : '#6b7280',
                                borderRadius: 6, padding: '6px 8px', fontSize: 12,
                                cursor: 'pointer', textAlign: 'center',
                            }}>
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* ETAPA 2 — Gerar prompts */}
            <div style={s.card}>
                <label style={s.label}>Etapa 2 — Prompts gerados pela IA</label>

                <button onClick={gerarPrompts}
                    disabled={gerandoPrompts || !produto || !nichoInput}
                    style={{
                        ...s.btn,
                        ...(gerandoPrompts || !produto || !nichoInput ? s.btnDisabled : {}),
                        marginBottom: prompts.length > 0 ? 12 : 0,
                    }}>
                    {gerandoPrompts ? '⏳ Gerando prompts...' : '⚡ Gerar prompts'}
                </button>

                {/* Lista de prompts */}
                {prompts.map(p => (
                    <div key={p.id} style={{
                        background: '#0f0f1a', border: '1px solid #2a2a4a',
                        borderRadius: 8, padding: 10, marginTop: 8,
                    }}>
                        <div style={{
                            display: 'flex', justifyContent: 'space-between',
                            alignItems: 'center', marginBottom: 6
                        }}>
                            <span style={{ color: 'white', fontSize: 13, fontWeight: 600 }}>
                                {icones[p.id] || '📌'} {p.titulo}
                            </span>
                        </div>
                        <p style={{ color: '#9ca3af', fontSize: 11, marginBottom: 8 }}>
                            {p.descricao}
                        </p>

                        {/* Expandir/colapsar prompt */}
                        <button onClick={() => setPromptExpandido(promptExpandido === p.id ? null : p.id)}
                            style={{ ...s.btnSecondary, marginBottom: 6, fontSize: 11 }}>
                            {promptExpandido === p.id ? '▲ Ocultar prompt' : '▼ Ver prompt completo'}
                        </button>

                        {promptExpandido === p.id && (
                            <p style={{
                                color: '#6b7280', fontSize: 11, background: '#050510',
                                padding: 8, borderRadius: 6, marginBottom: 8, lineHeight: 1.5
                            }}>
                                {p.prompt_pt}
                            </p>
                        )}

                        <button onClick={() => gerarImagem(p)}
                            disabled={gerandoImagem !== null || fotosBase64.length < 2}
                            style={{
                                ...s.btn,
                                fontSize: 12, padding: '7px',
                                ...(gerandoImagem !== null || fotosBase64.length < 2 ? s.btnDisabled : {}),
                            }}>
                            {gerandoImagem === p.id ? '⏳ Gerando imagem...' : '🎨 Gerar foto'}
                        </button>
                    </div>
                ))}
            </div>

            {/* ETAPA 3 — Resultados */}
            {imagensGeradas.length > 0 && (
                <div style={s.card}>
                    <label style={s.label}>Etapa 3 — Fotos geradas</label>
                    <p style={{ color: '#9ca3af', fontSize: 11, marginBottom: 10 }}>
                        Clique numa imagem para inserir na página
                    </p>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        {imagensGeradas.map((img, i) => (
                            <div key={i} style={{
                                position: 'relative', cursor: 'pointer',
                                borderRadius: 8, overflow: 'hidden', border: '2px solid transparent',
                                transition: 'border-color 150ms'
                            }}
                                onClick={() => onInserirImagem(img.url)}
                                onMouseEnter={e => (e.currentTarget.style.borderColor = '#7c3aed')}
                                onMouseLeave={e => (e.currentTarget.style.borderColor = 'transparent')}>
                                <img src={img.url} alt={img.titulo}
                                    style={{ width: '100%', aspectRatio: '3/4', objectFit: 'cover' }} />
                                <div style={{
                                    position: 'absolute', bottom: 0, left: 0, right: 0,
                                    background: 'linear-gradient(transparent, #000000cc)',
                                    padding: '12px 6px 6px', fontSize: 10, color: 'white'
                                }}>
                                    {img.titulo}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Erro */}
            {erro && (
                <div style={{
                    background: '#3f1010', border: '1px solid #7f1d1d',
                    borderRadius: 8, padding: '8px 12px', color: '#fca5a5',
                    fontSize: 12, marginTop: 8
                }}>
                    ❌ {erro}
                </div>
            )}
        </div>
    )
}
