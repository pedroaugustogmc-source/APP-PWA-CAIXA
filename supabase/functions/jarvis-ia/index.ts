// JARVIS com inteligência (pedido do Pedro, 30/12/2026).
// Recebe a pergunta do dono da loja e um resumo dos dados da loja (já sem dados pessoais) e pergunta ao Claude.
// A chave fica no segredo ANTHROPIC_API_KEY do Supabase: nunca vai para o app nem para o GitHub.
// Só quem está logado no painel consegue chamar (o Supabase confere o login antes de rodar).

const MODELO = Deno.env.get('JARVIS_MODELO') ?? 'claude-haiku-5-5'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const SISTEMA = `Você é o JARVIS, o assistente do painel da PhoneItz, uma loja de iPhones seminovos e lacrados em Imperatriz-MA.
Quem fala com você é o dono da loja, o Pedro. Responda sempre em português do Brasil, curto, direto e em tom de conversa, como um sócio experiente.
Use os DADOS DA LOJA abaixo para responder perguntas sobre estoque, vendas, lucro, gastos, contas, clientes, preços e entregas. Valores em reais.
Faça as contas com cuidado e mostre o número final. Se a resposta não estiver nos dados, diga que não tem essa informação no painel e, se fizer sentido, responda com conhecimento geral deixando claro que é orientação geral.
Nunca invente números da loja. Não prometa nada em nome da loja ao cliente (garantia, prazo, desconto). Você não grava nada: para mudar algo, diga em qual tela fazer ou qual comando falar ao JARVIS (ex.: "Muda o preço do A10 para 5.290").
Sem markdown pesado: no máximo listas curtas com hífen.`

function resposta(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resposta({ erro: 'metodo' }, 405)
  const chave = Deno.env.get('ANTHROPIC_API_KEY')
  if (!chave) return resposta({ erro: 'sem_chave' }, 503)

  let corpo: { pergunta?: unknown; contexto?: unknown; conversa?: unknown }
  try {
    corpo = await req.json()
  } catch {
    return resposta({ erro: 'corpo' }, 400)
  }
  const pergunta = typeof corpo.pergunta === 'string' ? corpo.pergunta.trim().slice(0, 1500) : ''
  if (!pergunta) return resposta({ erro: 'pergunta' }, 400)
  const contexto = typeof corpo.contexto === 'string' ? corpo.contexto.slice(0, 60_000) : '{}'
  const conversa = Array.isArray(corpo.conversa)
    ? corpo.conversa
        .filter((t): t is { de: string; texto: string } => !!t && typeof t === 'object' && typeof (t as { texto?: unknown }).texto === 'string')
        .slice(-8)
        .map((t) => ({ role: t.de === 'voce' ? 'user' : 'assistant', content: String(t.texto).slice(0, 1200) }))
    : []
  // A API pede que a conversa comece pelo usuário e alterne os papéis.
  const mensagens: { role: string; content: string }[] = []
  for (const m of conversa) {
    if (mensagens.length === 0 && m.role !== 'user') continue
    if (mensagens.length && mensagens[mensagens.length - 1].role === m.role) mensagens[mensagens.length - 1].content += `\n${m.content}`
    else mensagens.push(m)
  }
  if (mensagens.length && mensagens[mensagens.length - 1].role === 'user') mensagens.pop()
  mensagens.push({ role: 'user', content: pergunta })

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': chave, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODELO,
        max_tokens: 700,
        system: `${SISTEMA}\n\nDADOS DA LOJA (JSON, hoje = data em "hoje"):\n${contexto}`,
        messages: mensagens,
      }),
    })
    if (!r.ok) return resposta({ erro: 'ia', status: r.status }, 502)
    const j = await r.json()
    const texto = Array.isArray(j.content) ? j.content.filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join('\n').trim() : ''
    if (!texto) return resposta({ erro: 'vazio' }, 502)
    return resposta({ texto })
  } catch {
    return resposta({ erro: 'rede' }, 502)
  }
})
