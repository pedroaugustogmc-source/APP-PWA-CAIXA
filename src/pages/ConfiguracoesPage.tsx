import { useRef, useState } from 'react'
import { NovidadesCard, OrdemAbasCard, SaudeSistemaCard, filtrarCartoes } from '../components/AjustesNovos'
import { inputClass } from '../components/Field'
import { useAuth } from '../hooks/useAuth'
import { useLojaMembros } from '../hooks/useLojaMembros'
import { AjustesForm } from '../components/AjustesForm'
import { InstalarAppCard } from '../components/InstalarAppCard'
import { CategoriasManager } from '../components/CategoriasManager'
import { FornecedoresManager } from '../components/FornecedoresManager'
import { MembrosLojaManager } from '../components/MembrosLojaManager'
import { CatalogoPublicoLink } from '../components/CatalogoPublicoLink'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { SegurancaContaCard } from '../components/SegurancaContaCard'
import { AparenciaCard } from '../components/AparenciaCard'
import { ModoTelaCard } from '../components/ModoTelaCard'
import { BackupCard } from '../components/BackupCard'
import { ContatosLojaCard } from '../components/ContatosLojaCard'
import { IdentidadeVisualCard } from '../components/IdentidadeVisualCard'

export function ConfiguracoesPage() {
  const { session } = useAuth()
  const { membros, loading } = useLojaMembros()
  const cartoes = useRef<HTMLDivElement>(null)
  const [busca, setBusca] = useState('')
  const [achados, setAchados] = useState(1)

  if (loading) return <LoadingSpinner />

  // Vendedor convidado só vê o próprio status de acesso — financeiro,
  // fornecedores, catálogo público e integrações são decisão do dono
  // (ver migration 0027: essas tabelas continuam RLS só-dono, então um
  // formulário aqui pra vendedor só falharia silenciosamente no backend).
  const souDono = membros.some((m) => m.user_id === session?.user.id && m.papel === 'dono')

  return (
    <div className="space-y-5">
      <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Ajustes</h2>
      <input
        type="search"
        aria-label="Buscar nos ajustes"
        placeholder="Buscar nos ajustes"
        className={inputClass}
        value={busca}
        onChange={(e) => {
          setBusca(e.target.value)
          setAchados(filtrarCartoes(cartoes.current, e.target.value))
        }}
      />
      {busca.trim() && achados === 0 && <p className="text-[14px] text-suave">Nada com esse nome nos ajustes.</p>}
      <div ref={cartoes} className="space-y-5 [&>[hidden]]:!hidden">
        <IdentidadeVisualCard />
        <ModoTelaCard />
        <AparenciaCard />
        {souDono && <ContatosLojaCard />}
        <InstalarAppCard />
        <SegurancaContaCard />
        {souDono && <AjustesForm />}
        {souDono && <BackupCard />}
        {souDono && <CatalogoPublicoLink />}
        {!souDono && <MembrosLojaManager />}
        {souDono && <CategoriasManager />}
        {souDono && <FornecedoresManager />}
        {souDono && <SaudeSistemaCard />}
        <OrdemAbasCard />
        <NovidadesCard />
      </div>
    </div>
  )
}
