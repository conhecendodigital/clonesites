'use client'
import { useEffect, useState, useRef, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import GerarFotoIA from '@/components/GerarFotoIA'

// ── Tipos ──────────────────────────────────────────────
interface ElementoSelecionado {
    tagName: string
    texto: string
    src: string
    href: string
    xpath: string
    className: string
    estilo: {
        color: string
        backgroundColor: string
        fontSize: string
        fontWeight: string
    }
}

// ── Componente principal ───────────────────────────────
export default function EditorPage() {
    const { pageId } = useParams<{ pageId: string }>()
    const router = useRouter()
    const iframeRef = useRef<HTMLIFrameElement>(null)

    const [html, setHtml] = useState('')
    const [carregando, setCarregando] = useState(true)
    const [nomePagina, setNomePagina] = useState('Minha página')
    const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop')
    const [aba, setAba] = useState<'editar' | 'ia' | 'foto'>('editar')
    const [modoEdicao, setModoEdicao] = useState(false)
    const [elementoSelecionado, setElementoSelecionado] = useState<ElementoSelecionado | null>(null)
    const [historico, setHistorico] = useState<string[]>([])
    const [historicoIdx, setHistoricoIdx] = useState(-1)
    const [salvando, setSalvando] = useState(false)

    // Chat IA
    const [mensagens, setMensagens] = useState<Array<{ role: 'user' | 'ai', texto: string }>>([])
    const [inputIA, setInputIA] = useState('')
    const [carregandoIA, setCarregandoIA] = useState(false)

    // ── Carregar página ────────────────────────────────
    useEffect(() => {
        async function carregar() {
            try {
                const res = await fetch(`/api/get-page/${pageId}`)
                const data = await res.json()
                if (!res.ok) { router.push('/'); return }

                setNomePagina(data.name || 'Minha página')

                if (data.html) {
                    setHtml(data.html)
                    setHistorico([data.html])
                    setHistoricoIdx(0)
                }
            } catch (err) {
                console.error('Erro ao carregar página:', err)
            } finally {
                setCarregando(false)
            }
        }
        if (pageId) carregar()
    }, [pageId, router])

    // ── Salvar histórico ───────────────────────────────
    const salvarHistorico = useCallback((novoHtml: string) => {
        setHistorico(prev => {
            const novo = prev.slice(0, historicoIdx + 1)
            novo.push(novoHtml)
            return novo.slice(-20) // máx 20 estados
        })
        setHistoricoIdx(prev => Math.min(prev + 1, 19))
        setHtml(novoHtml)
    }, [historicoIdx])

    const desfazer = () => {
        if (historicoIdx > 0) {
            setHistoricoIdx(i => i - 1)
            setHtml(historico[historicoIdx - 1])
        }
    }

    const refazer = () => {
        if (historicoIdx < historico.length - 1) {
            setHistoricoIdx(i => i + 1)
            setHtml(historico[historicoIdx + 1])
        }
    }

    // ── Script de edição injetado no iframe ────────────
    const SCRIPT_EDICAO = `
<script>
(function() {
  var selected = null;

  function getXPath(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '//*[@id="' + el.id + '"]';
    var parts = [];
    var node = el;
    while (node && node.nodeType === 1) {
      var idx = 1;
      var sib = node.previousSibling;
      while (sib) {
        if (sib.nodeType === 1 && sib.tagName === node.tagName) idx++;
        sib = sib.previousSibling;
      }
      parts.unshift(node.tagName.toLowerCase() + '[' + idx + ']');
      node = node.parentNode;
    }
    return '/' + parts.join('/');
  }

  function getEl(xpath) {
    try {
      var r = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
      return r.singleNodeValue;
    } catch(e) { return null; }
  }

  document.addEventListener('click', function(e) {
    e.preventDefault();
    e.stopPropagation();
    if (selected) selected.style.outline = '';
    selected = e.target;
    selected.style.outline = '2px solid #7c3aed';
    selected.style.outlineOffset = '2px';

    var cs = window.getComputedStyle(selected);
    window.parent.postMessage({
      tipo: 'elemento-selecionado',
      tagName: selected.tagName,
      texto: selected.innerText || selected.textContent || '',
      src: selected.src || selected.getAttribute('src') || '',
      href: selected.href || selected.getAttribute('href') || '',
      xpath: getXPath(selected),
      className: selected.className || '',
      estilo: {
        color: selected.style.color || cs.color || '',
        backgroundColor: selected.style.backgroundColor || cs.backgroundColor || '',
        fontSize: selected.style.fontSize || cs.fontSize || '',
        fontWeight: selected.style.fontWeight || cs.fontWeight || ''
      }
    }, '*');
  }, true);

  window.addEventListener('message', function(e) {
    if (!e.data || !e.data.tipo) return;

    if (e.data.tipo === 'atualizar-elemento') {
      var el = getEl(e.data.xpath);
      if (!el) return;
      if (e.data.texto !== undefined && e.data.texto !== null) {
        el.innerText = e.data.texto;
      }
      if (e.data.src) {
        if (el.tagName === 'IMG') el.src = e.data.src;
        else el.style.backgroundImage = 'url(' + e.data.src + ')';
      }
      if (e.data.href) el.setAttribute('href', e.data.href);
      if (e.data.estilos) {
        Object.keys(e.data.estilos).forEach(function(k) {
          el.style[k] = e.data.estilos[k];
        });
      }
      window.parent.postMessage({
        tipo: 'html-atualizado',
        html: '<!DOCTYPE html>' + document.documentElement.outerHTML
      }, '*');
    }

    if (e.data.tipo === 'deletar-elemento') {
      var el = getEl(e.data.xpath);
      if (el) {
        el.remove();
        window.parent.postMessage({
          tipo: 'html-atualizado',
          html: '<!DOCTYPE html>' + document.documentElement.outerHTML
        }, '*');
      }
    }

    if (e.data.tipo === 'substituir-html') {
      document.open();
      document.write(e.data.html);
      document.close();
    }
  });
})();
<\/script>`

    // ── Montar srcdoc ──────────────────────────────────
    const srcdoc = modoEdicao && html
        ? html.replace('</body>', SCRIPT_EDICAO + '</body>')
        : html

    // ── Ouvir postMessages do iframe ───────────────────
    useEffect(() => {
        function onMessage(e: MessageEvent) {
            if (!e.data?.tipo) return
            if (e.data.tipo === 'elemento-selecionado') {
                setElementoSelecionado(e.data)
                setAba('editar')
            }
            if (e.data.tipo === 'html-atualizado') {
                salvarHistorico(e.data.html)
            }
        }
        window.addEventListener('message', onMessage)
        return () => window.removeEventListener('message', onMessage)
    }, [salvarHistorico])

    // ── Aplicar mudança no elemento ────────────────────
    function aplicar(dados: any) {
        iframeRef.current?.contentWindow?.postMessage({
            tipo: 'atualizar-elemento',
            xpath: elementoSelecionado?.xpath,
            ...dados
        }, '*')
    }

    function deletar() {
        if (!elementoSelecionado) return
        if (!confirm('Excluir este elemento?')) return
        iframeRef.current?.contentWindow?.postMessage({
            tipo: 'deletar-elemento',
            xpath: elementoSelecionado.xpath
        }, '*')
        setElementoSelecionado(null)
    }

    // ── Chat IA ────────────────────────────────────────
    async function enviarIA() {
        if (!inputIA.trim() || carregandoIA) return
        const msg = inputIA.trim()
        setInputIA('')
        setMensagens(prev => [...prev, { role: 'user', texto: msg }])
        setCarregandoIA(true)

        try {
            const res = await fetch('/api/ai/edit-page', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pageId, html, instrucao: msg }),
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error)
            if (data.html) {
                salvarHistorico(data.html)
                // Atualizar iframe com novo HTML
                iframeRef.current?.contentWindow?.postMessage({
                    tipo: 'substituir-html',
                    html: data.html
                }, '*')
                setMensagens(prev => [...prev, { role: 'ai', texto: '✅ Alteração aplicada!' }])
            }
        } catch (err: any) {
            setMensagens(prev => [...prev, { role: 'ai', texto: '❌ Erro: ' + err.message }])
        } finally {
            setCarregandoIA(false)
        }
    }

    // ── Publicar / Exportar ────────────────────────────
    async function publicar() {
        setSalvando(true)
        try {
            const res = await fetch('/api/save-page', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pageId, html }),
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || 'Erro ao publicar')
            alert('Página publicada com sucesso!')
        } catch (err: any) {
            alert('Erro ao publicar: ' + err.message)
        } finally {
            setSalvando(false)
        }
    }

    function exportar() {
        const blob = new Blob([html], { type: 'text/html' })
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = `${nomePagina.replace(/\s+/g, '-').toLowerCase()}.html`
        a.click()
    }

    // ── Loading ────────────────────────────────────────
    if (carregando) return (
        <div style={{
            minHeight: '100vh', display: 'flex', alignItems: 'center',
            justifyContent: 'center', background: '#0a0a0f', fontFamily: 'Inter, sans-serif'
        }}>
            <div style={{ textAlign: 'center' }}>
                <div style={{
                    width: 40, height: 40, borderRadius: '50%',
                    border: '3px solid #2a2a4a', borderTop: '3px solid #7c3aed',
                    animation: 'spin 0.8s linear infinite', margin: '0 auto 16px'
                }} />
                <p style={{ color: '#9ca3af' }}>Carregando editor...</p>
                <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
            </div>
        </div>
    )

    if (!html) return (
        <div style={{
            minHeight: '100vh', display: 'flex', alignItems: 'center',
            justifyContent: 'center', background: '#0a0a0f', fontFamily: 'Inter, sans-serif'
        }}>
            <p style={{ color: '#9ca3af' }}>Página não encontrada.</p>
        </div>
    )

    // ── Render ─────────────────────────────────────────
    return (
        <div style={{
            height: '100vh', display: 'flex', flexDirection: 'column',
            background: '#0a0a0f', fontFamily: 'Inter, sans-serif', overflow: 'hidden'
        }}>

            {/* TOOLBAR */}
            <div style={{
                height: 56, background: '#111118', borderBottom: '1px solid #2a2a4a',
                display: 'flex', alignItems: 'center', padding: '0 16px', gap: 8, flexShrink: 0
            }}>

                {/* Nome */}
                <input value={nomePagina} onChange={e => setNomePagina(e.target.value)}
                    style={{
                        background: 'transparent', border: 'none', color: 'white',
                        fontSize: 14, fontWeight: 600, outline: 'none', minWidth: 120
                    }} />

                <div style={{ flex: 1 }} />

                {/* Viewport */}
                {['desktop', 'mobile'].map(v => (
                    <button key={v} onClick={() => setViewport(v as any)}
                        style={{
                            background: viewport === v ? '#2a2a4a' : 'transparent',
                            border: '1px solid #2a2a4a', color: viewport === v ? 'white' : '#6b7280',
                            borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 13
                        }}>
                        {v === 'desktop' ? '🖥' : '📱'}
                    </button>
                ))}

                {/* Modo edição */}
                <button onClick={() => { setModoEdicao(!modoEdicao); setElementoSelecionado(null) }}
                    style={{
                        background: modoEdicao ? '#7c3aed' : 'transparent',
                        border: '1px solid ' + (modoEdicao ? '#7c3aed' : '#2a2a4a'),
                        color: 'white', borderRadius: 6, padding: '4px 12px',
                        cursor: 'pointer', fontSize: 13
                    }}>
                    {modoEdicao ? '✏️ Editando' : '✏️ Editar'}
                </button>

                {/* Desfazer/Refazer */}
                <button onClick={desfazer} disabled={historicoIdx <= 0}
                    style={{
                        background: 'transparent', border: '1px solid #2a2a4a',
                        color: historicoIdx <= 0 ? '#4b5563' : 'white',
                        borderRadius: 6, padding: '4px 10px', cursor: historicoIdx <= 0 ? 'not-allowed' : 'pointer',
                        fontSize: 13
                    }}>↩</button>
                <button onClick={refazer} disabled={historicoIdx >= historico.length - 1}
                    style={{
                        background: 'transparent', border: '1px solid #2a2a4a',
                        color: historicoIdx >= historico.length - 1 ? '#4b5563' : 'white',
                        borderRadius: 6, padding: '4px 10px',
                        cursor: historicoIdx >= historico.length - 1 ? 'not-allowed' : 'pointer',
                        fontSize: 13
                    }}>↪</button>

                <button onClick={exportar}
                    style={{
                        background: 'transparent', border: '1px solid #2a2a4a',
                        color: 'white', borderRadius: 6, padding: '4px 12px',
                        cursor: 'pointer', fontSize: 13
                    }}>⬇ Exportar</button>

                <button onClick={publicar} disabled={salvando}
                    style={{
                        background: 'linear-gradient(135deg, #7c3aed, #2563eb)',
                        border: 'none', color: 'white', borderRadius: 6,
                        padding: '6px 16px', cursor: 'pointer', fontSize: 13, fontWeight: 600
                    }}>
                    {salvando ? 'Salvando...' : '🚀 Publicar'}
                </button>
            </div>

            {/* CORPO */}
            <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

                {/* IFRAME */}
                <div style={{
                    flex: 1, background: '#1a1a2e', display: 'flex',
                    alignItems: 'flex-start', justifyContent: 'center',
                    padding: viewport === 'mobile' ? '20px' : '0', overflow: 'auto'
                }}>
                    <iframe
                        ref={iframeRef}
                        srcDoc={srcdoc}
                        style={{
                            width: viewport === 'mobile' ? '390px' : '100%',
                            height: viewport === 'mobile' ? '844px' : '100%',
                            border: 'none',
                            borderRadius: viewport === 'mobile' ? 12 : 0,
                            boxShadow: viewport === 'mobile' ? '0 20px 60px #00000060' : 'none',
                            background: 'white',
                            cursor: modoEdicao ? 'pointer' : 'default',
                        }}
                        sandbox="allow-scripts allow-same-origin"
                    />
                </div>

                {/* PAINEL DIREITO */}
                <div style={{
                    width: 320, borderLeft: '1px solid #2a2a4a',
                    background: '#111118', display: 'flex', flexDirection: 'column',
                    flexShrink: 0, overflow: 'hidden'
                }}>

                    {/* Abas */}
                    <div style={{ display: 'flex', borderBottom: '1px solid #2a2a4a' }}>
                        {(['editar', 'ia', 'foto'] as const).map(a => (
                            <button key={a} onClick={() => setAba(a)}
                                style={{
                                    flex: 1, padding: '12px 0', background: 'transparent',
                                    border: 'none', borderBottom: aba === a ? '2px solid #7c3aed' : '2px solid transparent',
                                    color: aba === a ? 'white' : '#6b7280',
                                    fontSize: 12, fontWeight: 600, cursor: 'pointer'
                                }}>
                                {a === 'editar' ? '✏️ Editar' : a === 'ia' ? '🤖 IA' : '📸 Foto IA'}
                            </button>
                        ))}
                    </div>

                    {/* ABA EDITAR */}
                    {aba === 'editar' && (
                        <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
                            {!modoEdicao ? (
                                <div style={{ textAlign: 'center', padding: '40px 16px' }}>
                                    <p style={{ color: '#9ca3af', fontSize: 14, marginBottom: 16 }}>
                                        Ative o modo edição para clicar nos elementos
                                    </p>
                                    <button onClick={() => setModoEdicao(true)}
                                        style={{
                                            background: 'linear-gradient(135deg, #7c3aed, #2563eb)',
                                            border: 'none', color: 'white', borderRadius: 8,
                                            padding: '10px 20px', cursor: 'pointer', fontSize: 14
                                        }}>
                                        ✏️ Ativar edição
                                    </button>
                                </div>
                            ) : !elementoSelecionado ? (
                                <div style={{ textAlign: 'center', padding: '40px 16px' }}>
                                    <p style={{ fontSize: 32, marginBottom: 8 }}>👆</p>
                                    <p style={{ color: '#9ca3af', fontSize: 14 }}>
                                        Clique em qualquer elemento da página para editar
                                    </p>
                                </div>
                            ) : (
                                <PainelElemento
                                    elemento={elementoSelecionado}
                                    onAplicar={aplicar}
                                    onDeletar={deletar}
                                    pageId={pageId}
                                />
                            )}
                        </div>
                    )}

                    {/* ABA CHAT IA */}
                    {aba === 'ia' && (
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                            {/* Mensagens */}
                            <div style={{
                                flex: 1, overflow: 'auto', padding: 16,
                                display: 'flex', flexDirection: 'column', gap: 10
                            }}>
                                {mensagens.length === 0 && (
                                    <div style={{ textAlign: 'center', padding: '20px 0' }}>
                                        <p style={{ color: '#9ca3af', fontSize: 13 }}>
                                            Peça mudanças em português natural
                                        </p>
                                        {['Muda o botão para verde', 'Reescreve a headline com mais urgência',
                                            'Adiciona uma seção de bônus'].map(ex => (
                                                <button key={ex} onClick={() => setInputIA(ex)}
                                                    style={{
                                                        display: 'block', width: '100%', marginTop: 8,
                                                        background: '#1a1a2e', border: '1px solid #2a2a4a',
                                                        color: '#9ca3af', borderRadius: 6, padding: '6px 10px',
                                                        cursor: 'pointer', fontSize: 12, textAlign: 'left'
                                                    }}>
                                                    &quot;{ex}&quot;
                                                </button>
                                            ))}
                                    </div>
                                )}
                                {mensagens.map((m, i) => (
                                    <div key={i} style={{
                                        alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                                        background: m.role === 'user' ? '#7c3aed' : '#1a1a2e',
                                        color: 'white', borderRadius: 10, padding: '8px 12px',
                                        maxWidth: '85%', fontSize: 13
                                    }}>
                                        {m.texto}
                                    </div>
                                ))}
                                {carregandoIA && (
                                    <div style={{
                                        alignSelf: 'flex-start', background: '#1a1a2e',
                                        borderRadius: 10, padding: '8px 12px', fontSize: 13, color: '#9ca3af'
                                    }}>
                                        ⏳ Processando...
                                    </div>
                                )}
                            </div>

                            {/* Input */}
                            <div style={{
                                padding: 12, borderTop: '1px solid #2a2a4a',
                                display: 'flex', gap: 8
                            }}>
                                <input
                                    value={inputIA}
                                    onChange={e => setInputIA(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && !e.shiftKey && enviarIA()}
                                    placeholder="Ex: muda o botão para verde..."
                                    style={{
                                        flex: 1, background: '#1a1a2e', border: '1px solid #2a2a4a',
                                        color: 'white', borderRadius: 8, padding: '8px 12px',
                                        fontSize: 13, outline: 'none'
                                    }}
                                />
                                <button onClick={enviarIA} disabled={carregandoIA || !inputIA.trim()}
                                    style={{
                                        background: 'linear-gradient(135deg, #7c3aed, #2563eb)',
                                        border: 'none', color: 'white', borderRadius: 8,
                                        padding: '8px 14px', cursor: 'pointer', fontSize: 16
                                    }}>
                                    →
                                </button>
                            </div>
                        </div>
                    )}

                    {/* ABA FOTO IA */}
                    {aba === 'foto' && (
                        <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
                            <GerarFotoIA
                                pageId={pageId}
                                onInserirImagem={(url: string) => {
                                    // Inserir imagem na página - substituir img de perfil ou inserir no hero
                                    const novoHtml = html.replace(
                                        /<img([^>]*class=["'][^"']*(?:perfil|avatar|author|foto)[^"']*["'][^>]*)>/i,
                                        `<img$1 src="${url}">`
                                    ) || html
                                    if (novoHtml !== html) {
                                        salvarHistorico(novoHtml)
                                        iframeRef.current?.contentWindow?.postMessage({
                                            tipo: 'substituir-html', html: novoHtml
                                        }, '*')
                                    } else {
                                        // Se não encontrou img de perfil, copia URL e avisa
                                        navigator.clipboard?.writeText(url)
                                        alert('URL copiada! Cole onde desejar na página, ou selecione uma imagem e aplique.')
                                    }
                                }}
                            />
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

// ── Painel de edição do elemento selecionado ───────────
function PainelElemento({ elemento, onAplicar, onDeletar, pageId, onHtmlChange }: {
    elemento: ElementoSelecionado
    onAplicar: (dados: any) => void
    onDeletar: () => void
    pageId: string
    onHtmlChange?: (html: string) => void
}) {
    const [texto, setTexto] = useState(elemento.texto)
    const [cor, setCor] = useState(elemento.estilo.color || '#ffffff')
    const [bgCor, setBgCor] = useState(elemento.estilo.backgroundColor || '#000000')
    const [fontSize, setFontSize] = useState(parseInt(elemento.estilo.fontSize) || 16)
    const [href, setHref] = useState(elemento.href || '')
    const [imgUrl, setImgUrl] = useState(elemento.src || '')
    const [uploading, setUploading] = useState(false)
    const [videoUrl, setVideoUrl] = useState('')
    const [uploadingVideo, setUploadingVideo] = useState(false)
    const [uploadingDepoimentos, setUploadingDepoimentos] = useState(false)
    const [gridCols, setGridCols] = useState<2 | 3>(2)

    const isTexto = ['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'SPAN', 'LI', 'BUTTON', 'A', 'LABEL', 'DIV'].includes(elemento.tagName)
    const isImg = elemento.tagName === 'IMG'
    const isLink = elemento.tagName === 'A' || elemento.tagName === 'BUTTON'
    const isHeroVideo = (elemento.className || '').includes('hero-video-container') || (elemento.className || '').includes('video-container') || (elemento.className || '').includes('hero-video')
    const isDepoimentos = (elemento.className || '').includes('depoimentos-grid')

    // Reset state when a different element is selected
    useEffect(() => {
        setTexto(elemento.texto)
        setCor(elemento.estilo.color || '#ffffff')
        setBgCor(elemento.estilo.backgroundColor || '#000000')
        setFontSize(parseInt(elemento.estilo.fontSize) || 16)
        setHref(elemento.href || '')
        setImgUrl(elemento.src || '')
        setVideoUrl('')
    }, [elemento])

    async function uploadImg(file: File, tipo: string = 'imagem') {
        setUploading(true)
        try {
            const form = new FormData()
            form.append('file', file)
            form.append('tipo', tipo)
            const res = await fetch('/api/upload', { method: 'POST', body: form })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error)
            setImgUrl(data.url)
            onAplicar({ src: data.url })
        } catch (e: any) {
            alert('Erro no upload: ' + e.message)
        } finally {
            setUploading(false)
        }
    }

    // Upload de vídeo para o hero
    async function uploadVideo(file: File) {
        setUploadingVideo(true)
        try {
            const form = new FormData()
            form.append('file', file)
            form.append('tipo', 'video')
            const res = await fetch('/api/upload', { method: 'POST', body: form })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error)
            setVideoUrl(data.url)
        } catch (e: any) {
            alert('Erro no upload: ' + e.message)
        } finally {
            setUploadingVideo(false)
        }
    }

    // Aplicar vídeo no hero (substituir placeholder)
    function aplicarVideo() {
        if (!videoUrl) return
        // Detectar se é YouTube/Vimeo URL
        const ytMatch = videoUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]+)/)
        const vimeoMatch = videoUrl.match(/vimeo\.com\/([0-9]+)/)

        let mediaHtml = ''
        if (ytMatch) {
            mediaHtml = `<iframe src="https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1&mute=1" style="width:100%;height:100%;border:none;" allow="autoplay" allowfullscreen></iframe>`
        } else if (vimeoMatch) {
            mediaHtml = `<iframe src="https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=1&muted=1" style="width:100%;height:100%;border:none;" allow="autoplay" allowfullscreen></iframe>`
        } else {
            mediaHtml = `<video autoplay muted loop playsinline style="width:100%;height:100%;object-fit:cover"><source src="${videoUrl}" type="video/mp4"></video>`
        }

        // Substituir conteúdo do container via postMessage
        onAplicar({ texto: undefined, src: undefined, estilos: {}, innerHTML: mediaHtml })
    }

    // Upload múltiplo de depoimentos
    async function uploadDepoimentos(files: FileList) {
        setUploadingDepoimentos(true)
        try {
            for (const file of Array.from(files)) {
                const form = new FormData()
                form.append('file', file)
                form.append('tipo', 'depoimento')
                const res = await fetch('/api/upload', { method: 'POST', body: form })
                const data = await res.json()
                if (!res.ok) throw new Error(data.error)

                // Inserir img no grid via postMessage
                const imgHtml = `<img src="${data.url}" alt="Depoimento" style="border-radius:12px;width:100%;object-fit:cover;box-shadow:0 4px 20px rgba(0,0,0,0.15)" />`
                onAplicar({ appendHtml: imgHtml, removeUploadCard: true })
            }
        } catch (e: any) {
            alert('Erro no upload de depoimento: ' + e.message)
        } finally {
            setUploadingDepoimentos(false)
        }
    }

    const s = {
        label: {
            color: '#6b7280', fontSize: 11, fontWeight: 600,
            textTransform: 'uppercase' as const, display: 'block', marginBottom: 4
        },
        input: {
            width: '100%', background: '#0f0f1a', border: '1px solid #2a2a4a',
            color: 'white', borderRadius: 6, padding: '7px 10px', fontSize: 13,
            fontFamily: 'Inter', boxSizing: 'border-box' as const, outline: 'none'
        },
        btn: {
            width: '100%', background: 'linear-gradient(135deg,#7c3aed,#2563eb)',
            border: 'none', color: 'white', borderRadius: 8, padding: '8px',
            cursor: 'pointer', fontSize: 13, fontWeight: 600, marginTop: 8
        },
        card: {
            background: '#1a1a2e', border: '1px solid #2a2a4a',
            borderRadius: 10, padding: 14, marginBottom: 10
        }
    }

    // ── Painel para Video Hero ─────────────────────────
    if (isHeroVideo) {
        return (
            <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <span style={{ color: '#7c3aed', fontSize: 12, fontWeight: 700 }}>🎬 Vídeo do Hero</span>
                    <button onClick={onDeletar} style={{ background: '#3f1010', border: '1px solid #7f1d1d', color: '#fca5a5', borderRadius: 6, padding: '3px 10px', fontSize: 12, cursor: 'pointer' }}>🗑 Excluir</button>
                </div>

                <div style={s.card}>
                    <label style={s.label}>Upload de vídeo</label>
                    <label style={{ display: 'block', border: '2px dashed #7c3aed', borderRadius: 8, padding: 20, textAlign: 'center', cursor: 'pointer', color: '#7c3aed', fontSize: 12, marginBottom: 10 }}>
                        {uploadingVideo ? '⏳ Enviando vídeo...' : '📹 Arraste ou clique para enviar'}
                        <br /><span style={{ fontSize: 11, opacity: 0.7 }}>MP4/WebM · Máx 200MB</span>
                        <input type="file" accept="video/mp4,video/webm" style={{ display: 'none' }}
                            onChange={e => { const f = e.target.files?.[0]; if (f) uploadVideo(f) }} />
                    </label>

                    {videoUrl && !videoUrl.match(/https?:\/\//) ? null : null}

                    <label style={s.label}>Ou cole uma URL</label>
                    <input value={videoUrl} onChange={e => setVideoUrl(e.target.value)}
                        placeholder="https://youtube.com/watch?v=... ou URL do MP4" style={{ ...s.input, marginBottom: 10 }} />

                    <button style={{ ...s.btn, opacity: videoUrl ? 1 : 0.5, cursor: videoUrl ? 'pointer' : 'not-allowed' }}
                        onClick={aplicarVideo} disabled={!videoUrl}>
                        Aplicar vídeo
                    </button>
                </div>
            </div>
        )
    }

    // ── Painel para Depoimentos Grid ──────────────────
    if (isDepoimentos) {
        return (
            <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <span style={{ color: '#7c3aed', fontSize: 12, fontWeight: 700 }}>📸 Depoimentos</span>
                    <button onClick={onDeletar} style={{ background: '#3f1010', border: '1px solid #7f1d1d', color: '#fca5a5', borderRadius: 6, padding: '3px 10px', fontSize: 12, cursor: 'pointer' }}>🗑 Excluir</button>
                </div>

                <div style={s.card}>
                    <label style={s.label}>Upload de prints</label>
                    <p style={{ color: '#9ca3af', fontSize: 11, marginBottom: 10 }}>WhatsApp, Instagram, email — aceita múltiplos</p>

                    <label style={{ display: 'block', border: '2px dashed #7c3aed', borderRadius: 8, padding: 20, textAlign: 'center', cursor: 'pointer', color: '#7c3aed', fontSize: 12, marginBottom: 10 }}>
                        {uploadingDepoimentos ? '⏳ Enviando prints...' : '+ Adicionar prints de depoimentos'}
                        <input type="file" accept="image/*" multiple style={{ display: 'none' }}
                            onChange={e => { if (e.target.files?.length) uploadDepoimentos(e.target.files) }} />
                    </label>

                    <label style={s.label}>Estilo do grid</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                        {([2, 3] as const).map(n => (
                            <button key={n} onClick={() => {
                                setGridCols(n)
                                onAplicar({ estilos: { gridTemplateColumns: `repeat(${n}, 1fr)` } })
                            }} style={{
                                flex: 1, background: gridCols === n ? '#2a1a5e' : '#0f0f1a',
                                border: `1px solid ${gridCols === n ? '#7c3aed' : '#2a2a4a'}`,
                                color: gridCols === n ? '#a78bfa' : '#6b7280',
                                borderRadius: 6, padding: '6px', fontSize: 12, cursor: 'pointer'
                            }}>
                                {n} colunas
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        )
    }

    // ── Painel padrão ──────────────────────────────────
    return (
        <div>
            {/* Header */}
            <div style={{
                display: 'flex', justifyContent: 'space-between',
                alignItems: 'center', marginBottom: 12
            }}>
                <span style={{ color: '#7c3aed', fontSize: 12, fontWeight: 700 }}>
                    &lt;{elemento.tagName.toLowerCase()}&gt;
                </span>
                <button onClick={onDeletar}
                    style={{
                        background: '#3f1010', border: '1px solid #7f1d1d',
                        color: '#fca5a5', borderRadius: 6, padding: '3px 10px',
                        fontSize: 12, cursor: 'pointer'
                    }}>
                    🗑 Excluir
                </button>
            </div>

            {/* Texto */}
            {isTexto && (
                <div style={s.card}>
                    <label style={s.label}>Texto</label>
                    <textarea value={texto} onChange={e => setTexto(e.target.value)}
                        rows={3} style={{ ...s.input, resize: 'vertical' as const }} />
                    <button style={s.btn} onClick={() => onAplicar({ texto })}>
                        Aplicar texto
                    </button>
                </div>
            )}

            {/* Imagem */}
            {isImg && (
                <div style={s.card}>
                    <label style={s.label}>Imagem</label>
                    {imgUrl && <img src={imgUrl} alt="preview" style={{
                        width: '100%', borderRadius: 6,
                        marginBottom: 8, maxHeight: 120, objectFit: 'cover'
                    }} />}
                    <label style={{
                        display: 'block', border: '2px dashed #2a2a4a',
                        borderRadius: 8, padding: 12, textAlign: 'center', cursor: 'pointer',
                        color: '#9ca3af', fontSize: 12, marginBottom: 8
                    }}>
                        {uploading ? '⏳ Enviando...' : '📁 Upload de imagem'}
                        <input type="file" accept="image/*" style={{ display: 'none' }}
                            onChange={e => { const f = e.target.files?.[0]; if (f) uploadImg(f) }} />
                    </label>
                    <input value={imgUrl} onChange={e => setImgUrl(e.target.value)}
                        placeholder="ou cole URL da imagem" style={{ ...s.input, marginBottom: 8 }} />
                    <button style={s.btn} onClick={() => onAplicar({ src: imgUrl })}>
                        Aplicar imagem
                    </button>
                </div>
            )}

            {/* Link */}
            {isLink && (
                <div style={s.card}>
                    <label style={s.label}>Link (href)</label>
                    <input value={href} onChange={e => setHref(e.target.value)}
                        placeholder="https://..." style={{ ...s.input, marginBottom: 8 }} />
                    <button style={s.btn} onClick={() => onAplicar({ href })}>
                        Aplicar link
                    </button>
                </div>
            )}

            {/* Estilos */}
            <div style={s.card}>
                <label style={{ ...s.label, marginBottom: 10 }}>Estilos visuais</label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
                    {isTexto && (
                        <div>
                            <label style={s.label}>Cor do texto</label>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                <input type="color" value={cor.startsWith('#') ? cor : '#ffffff'}
                                    onChange={e => setCor(e.target.value)}
                                    style={{
                                        width: 32, height: 32, border: 'none',
                                        borderRadius: 6, cursor: 'pointer', padding: 0
                                    }} />
                                <input value={cor} onChange={e => setCor(e.target.value)}
                                    style={{ ...s.input, flex: 1, fontSize: 11 }} />
                            </div>
                        </div>
                    )}
                    <div>
                        <label style={s.label}>Cor de fundo</label>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <input type="color" value={bgCor.startsWith('#') ? bgCor : '#000000'}
                                onChange={e => setBgCor(e.target.value)}
                                style={{
                                    width: 32, height: 32, border: 'none',
                                    borderRadius: 6, cursor: 'pointer', padding: 0
                                }} />
                            <input value={bgCor} onChange={e => setBgCor(e.target.value)}
                                style={{ ...s.input, flex: 1, fontSize: 11 }} />
                        </div>
                    </div>
                </div>

                {isTexto && (
                    <div style={{ marginBottom: 10 }}>
                        <label style={s.label}>Tamanho da fonte: {fontSize}px</label>
                        <input type="range" min={10} max={96} value={fontSize}
                            onChange={e => setFontSize(Number(e.target.value))}
                            style={{ width: '100%' }} />
                    </div>
                )}

                <button style={s.btn} onClick={() => onAplicar({
                    estilos: {
                        ...(isTexto && { color: cor }),
                        backgroundColor: bgCor,
                        ...(isTexto && { fontSize: fontSize + 'px' })
                    }
                })}>
                    Aplicar estilos
                </button>
            </div>
        </div>
    )
}
