import { formatBRL } from '../lib/format'
import { metaSemanalEfetiva } from '../lib/metas'
import { useEffect, useState, type FormEvent } from 'react'
import { useConfiguracoes } from '../hooks/useConfiguracoes'
import { Field, inputClass } from './Field'
import { ErrorMessage } from './ErrorMessage'
import { Button } from './Button'
import { Card, CardLabel } from './Card'

export function AjustesForm() {
  const { config, salvar, loading } = useConfiguracoes()
  const [metaMensal, setMetaMensal] = useState(0)
  const [metaSemanal, setMetaSemanal] = useState(0)
  const [diasAlerta, setDiasAlerta] = useState(30)
  const [comissaoPadrao, setComissaoPadrao] = useState(0)
  const [cashbackPadrao, setCashbackPadrao] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [salvo, setSalvo] = useState(false)

  useEffect(() => {
    setMetaMensal(config.meta_mensal_lucro)
    setMetaSemanal(config.meta_semanal_lucro)
    setDiasAlerta(config.dias_estoque_parado_alerta)
    setComissaoPadrao(config.comissao_vendedor_pct_padrao * 100)
    setCashbackPadrao(config.cashback_pct_padrao * 100)
  }, [config])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSalvando(true)
    setError(null)
    setSalvo(false)
    const { error } = await salvar({
      meta_mensal_lucro: metaMensal,
      meta_semanal_lucro: metaSemanal,
      dias_estoque_parado_alerta: diasAlerta,
      comissao_vendedor_pct_padrao: comissaoPadrao / 100,
      cashback_pct_padrao: cashbackPadrao / 100,
    })
    setSalvando(false)
    if (error) setError(error)
    else setSalvo(true)
  }

  if (loading) return null

  return (
    <Card as="section">
      <CardLabel>Preferências</CardLabel>
      <form onSubmit={handleSubmit} className="space-y-3">
        <Field label="Meta mensal de lucro (R$)">
          <input
            type="number"
            min={0}
            step={0.01}
            inputMode="decimal"
            value={metaMensal}
            onChange={(e) => setMetaMensal(Number(e.target.value))}
            className={inputClass}
          />
        </Field>

        <Field label="Meta semanal de lucro (R$)">
          <input
            type="number"
            min={0}
            step={0.01}
            inputMode="decimal"
            value={metaSemanal}
            onChange={(e) => setMetaSemanal(Number(e.target.value))}
            className={inputClass}
          />
          <span className="mt-1 block text-xs text-slate-400">
            Deixe 0 que o app calcula pela meta do mês
            {metaMensal > 0 ? ` (hoje daria ${formatBRL(metaSemanalEfetiva(0, metaMensal).valor)})` : ''}.
          </span>
        </Field>

        <Field label="Prazo padrão pra considerar um item parado (dias)">
          <input
            type="number"
            min={1}
            step={1}
            value={diasAlerta}
            onChange={(e) => setDiasAlerta(Number(e.target.value))}
            className={inputClass}
          />
        </Field>
        <p className="-mt-2 text-xs text-slate-400">Vale só pra itens sem prazo próprio definido no cadastro.</p>

        <Field label="Comissão padrão do vendedor (%)">
          <input
            type="number"
            min={0}
            max={100}
            step={0.01}
            inputMode="decimal"
            value={comissaoPadrao || ''}
            onChange={(e) => setComissaoPadrao(Number(e.target.value))}
            className={inputClass}
          />
        </Field>
        <p className="-mt-2 text-xs text-slate-400">Sugerida ao abrir uma nova venda, pode ser ajustada venda a venda.</p>

        <Field label="Cashback padrão por venda (%)">
          <input
            type="number"
            min={0}
            max={100}
            step={0.01}
            inputMode="decimal"
            value={cashbackPadrao || ''}
            onChange={(e) => setCashbackPadrao(Number(e.target.value))}
            className={inputClass}
          />
        </Field>
        <p className="-mt-2 text-xs text-slate-400">
          Creditado automaticamente quando a venda tem contato do cliente. Veja saldos em Financeiro › Cashback.
        </p>

        {error && <ErrorMessage message={error} />}
        {salvo && <p className="text-sm font-medium text-profit">Salvo.</p>}

        <Button type="submit" variant="primary" disabled={salvando}>
          {salvando ? 'Salvando…' : 'Salvar preferências'}
        </Button>
      </form>
    </Card>
  )
}
