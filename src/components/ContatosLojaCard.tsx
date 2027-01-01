import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { lerLojaAtual } from '../lib/vitrineApi'
import { lerWhatsappDigitado, normalizarInstagram } from '../lib/contatosLoja'
import { formatarWhatsapp } from '../loja/lib/whatsapp'
import { LOJA_SLUG } from '../loja/lib/supabase/config'
import { mensagemErroAmigavel } from '../lib/erros'
import { Card, CardLabel } from './Card'
import { Button } from './Button'
import { ErrorMessage } from './ErrorMessage'

const campo =
  'mt-1.5 w-full rounded-2xl border border-linha-forte bg-papel px-4 py-3 text-[15px] text-grafite outline-none transition-colors placeholder:text-suave/60 focus:border-grafite'

// WhatsApp e Instagram que o cliente vê na loja (pedido do Pedro, 30/12/2026). Só o dono altera (regra do banco).
export function ContatosLojaCard() {
  const [lojaId, setLojaId] = useState<string | null>(null)
  const [existe, setExiste] = useState(false)
  const [nome, setNome] = useState('PhoneItz')
  const [whatsapp, setWhatsapp] = useState('')
  const [instagram, setInstagram] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [falhou, setFalhou] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [salvo, setSalvo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setFalhou(false)
    setErro(null)
    try {
      const atual = await lerLojaAtual()
      if (!atual.lojaId) throw new Error('sem loja')
      const { data, error } = await supabase.from('vitrine_lojas').select('whatsapp, instagram').eq('loja_id', atual.lojaId).maybeSingle()
      if (error) throw error
      setLojaId(atual.lojaId)
      if (atual.nomeLoja) setNome(atual.nomeLoja)
      setExiste(!!data)
      setWhatsapp(data?.whatsapp ? formatarWhatsapp(data.whatsapp) : '')
      setInstagram(data?.instagram ? `@${data.instagram}` : '')
    } catch {
      // Sem a leitura, o formulário fica escondido: salvar em branco apagaria o que já está na loja.
      setFalhou(true)
    }
    setCarregando(false)
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    setSalvo(false)
    const zap = lerWhatsappDigitado(whatsapp)
    const insta = normalizarInstagram(instagram)
    if (zap === undefined) return setErro('Confira o WhatsApp: DDD e número, por exemplo (99) 99123-4567.')
    if (insta === undefined) return setErro('Confira o Instagram: só o nome do perfil, por exemplo @minhaloja.')
    if (!lojaId) return
    setSalvando(true)
    const tabela = supabase.from('vitrine_lojas')
    const contatos = { whatsapp: zap, instagram: insta }
    const { error } = existe
      ? await tabela.update(contatos).eq('loja_id', lojaId)
      : await tabela.insert({ ...contatos, loja_id: lojaId, slug: LOJA_SLUG, nome_publico: nome })
    setSalvando(false)
    if (error) return setErro(mensagemErroAmigavel(error))
    setExiste(true)
    setWhatsapp(zap ? formatarWhatsapp(zap) : '')
    setInstagram(insta ? `@${insta}` : '')
    setSalvo(true)
  }

  return (
    <div data-contatos-loja id="contatos" className="scroll-mt-24">
    <Card as="section">
      <CardLabel>WhatsApp e Instagram da loja</CardLabel>
      <p className="mb-4 text-[13px] text-suave">É o que o cliente vê na loja: no rodapé e nos botões de contato.</p>
      {carregando && <p className="text-[13px] text-suave">Carregando…</p>}
      {falhou && (
        <div className="space-y-3">
          <ErrorMessage message="Não deu para ler os contatos agora. Nada foi alterado." />
          <Button variant="secondary" size="sm" onClick={() => void carregar()}>
            Tentar de novo
          </Button>
        </div>
      )}
      {!carregando && !falhou && (
        <form onSubmit={salvar} className="space-y-4" noValidate>
          <label className="block text-[13px] font-medium text-grafite">
            WhatsApp
            <input className={campo} inputMode="tel" autoComplete="tel" placeholder="(99) 99123-4567" value={whatsapp} onChange={(e) => (setWhatsapp(e.target.value), setSalvo(false))} />
          </label>
          <label className="block text-[13px] font-medium text-grafite">
            Instagram
            <input className={campo} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="@minhaloja" value={instagram} onChange={(e) => (setInstagram(e.target.value), setSalvo(false))} />
          </label>
          {erro && <ErrorMessage message={erro} />}
          <div className="flex items-center gap-3">
            <Button type="submit" variant="primary" size="sm" disabled={salvando}>
              {salvando ? 'Salvando…' : 'Salvar'}
            </Button>
            {salvo && (
              <span role="status" className="text-[13px] font-medium text-profit">
                Salvo. Já aparece na loja.
              </span>
            )}
          </div>
        </form>
      )}
    </Card>
    </div>
  )
}
