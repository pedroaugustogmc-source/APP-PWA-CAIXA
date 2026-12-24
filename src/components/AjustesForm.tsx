import { formatBRL } from '../lib/format'
import { CASHBACK_LIGADO } from '../lib/recursos'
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

  // Pedido do Pedro (24/12): cartão mais compacto, dois campos por linha e as explicações curtas.
  const numero = `${inputClass} tabular-nums`
  return (
    <Card as="section">
      <CardLabel>Preferências</CardLabel>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Meta do mês (R$)">
            <input type="number" min={0} step={0.01} inputMode="decimal" value={metaMensal} onChange={(e) => setMetaMensal(Number(e.target.value))} className={numero} />
          </Field>
          <Field label="Meta da semana (R$)">
            <input type="number" min={0} step={0.01} inputMode="decimal" value={metaSemanal} onChange={(e) => setMetaSemanal(Number(e.target.value))} className={numero} />
          </Field>
          <Field label="Parado depois de (dias)">
            <input type="number" min={1} step={1} value={diasAlerta} onChange={(e) => setDiasAlerta(Number(e.target.value))} className={numero} />
          </Field>
          <Field label="Comissão vendedor (%)">
            <input
              type="number"
              min={0}
              max={100}
              step={0.01}
              inputMode="decimal"
              value={comissaoPadrao || ''}
              placeholder="0"
              onChange={(e) => setComissaoPadrao(Number(e.target.value))}
              className={numero}
            />
          </Field>
          {CASHBACK_LIGADO && (
            <Field label="Cashback por venda (%)">
              <input
                type="number"
                min={0}
                max={100}
                step={0.01}
                inputMode="decimal"
                value={cashbackPadrao || ''}
                placeholder="0"
                onChange={(e) => setCashbackPadrao(Number(e.target.value))}
                className={numero}
              />
            </Field>
          )}
        </div>
        <p className="text-xs leading-relaxed text-slate-500">
          Meta da semana em 0: o app calcula pela do mês{metaMensal > 0 ? ` (hoje daria ${formatBRL(metaSemanalEfetiva(0, metaMensal).valor)})` : ''}. O prazo de
          parado vale para aparelho sem prazo próprio. {CASHBACK_LIGADO ? 'Comissão e cashback já vêm preenchidos na venda e dá para mudar em cada uma.' : 'A comissão já vem preenchida na venda e dá para mudar em cada uma.'}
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
