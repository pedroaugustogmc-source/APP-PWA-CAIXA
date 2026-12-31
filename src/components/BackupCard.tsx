import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import {
  criptografar,
  descriptografar,
  ErroBackup,
  EXTENSAO,
  lerDadosDaLoja,
  lerUltimoBackup,
  marcarBackupFeito,
  nomeDoArquivo,
  resumoDoBackup,
  SENHA_MINIMA,
  type ResumoBackup,
} from '../lib/backup'
import { Field, inputClass } from './Field'
import { Button } from './Button'
import { ErrorMessage } from './ErrorMessage'

// Backup criptografado da loja (fila aprovada pelo Pedro, 25/12/2026). Só o dono vê este cartão.

function dataHora(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
}
function diasDesde(iso: string) {
  return Math.floor((Date.now() - Date.parse(iso)) / 86_400_000)
}

function entregar(texto: string, nome: string) {
  const blob = new Blob([texto], { type: 'application/octet-stream' })
  const arquivo = new File([blob], nome, { type: 'application/octet-stream' })
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
  if (nav.canShare?.({ files: [arquivo] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
    nav.share({ files: [arquivo], title: nome }).catch(() => undefined)
    return
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function Resumo({ r, titulo }: { r: ResumoBackup; titulo: string }) {
  return (
    <div className="rounded-2xl bg-vitrine p-3.5" data-backup-resumo>
      <p className="text-[13.5px] font-semibold text-grafite">{titulo}</p>
      <p className="mt-0.5 text-[12.5px] text-suave">
        {dataHora(r.criado_em)} · {r.total.toLocaleString('pt-BR')} registros em {r.tabelas} tabelas
      </p>
      <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[13px]">
        {r.linhas.slice(0, 10).map((l) => (
          <li key={l.tabela} className="flex justify-between gap-2" data-backup-linha={l.tabela}>
            <span className="truncate text-suave">{l.nome}</span>
            <span className="shrink-0 font-medium tabular-nums text-grafite">{l.quantidade.toLocaleString('pt-BR')}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function BackupCard() {
  const [ultimo, setUltimo] = useState<string | null>(() => lerUltimoBackup())
  const [aberto, setAberto] = useState(false)
  const [senha, setSenha] = useState('')
  const [repetir, setRepetir] = useState('')
  const [etapa, setEtapa] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [pronto, setPronto] = useState<{ nome: string; resumo: ResumoBackup } | null>(null)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [senhaConferir, setSenhaConferir] = useState('')
  const [conferindo, setConferindo] = useState(false)
  const [erroConferir, setErroConferir] = useState<string | null>(null)
  const [conferido, setConferido] = useState<ResumoBackup | null>(null)
  const [etapaPdf, setEtapaPdf] = useState<string | null>(null)
  const [erroPdf, setErroPdf] = useState<string | null>(null)
  const [prontoPdf, setProntoPdf] = useState<string | null>(null)

  async function fazerBackupPdf() {
    setErroPdf(null)
    setProntoPdf(null)
    try {
      const dados = await lerDadosDaLoja(supabase, (feitas, total) => setEtapaPdf(`Lendo os registros da loja… ${Math.min(feitas + 1, total)} de ${total}`))
      setEtapaPdf('Montando o PDF…')
      const { baixarBackupPdf } = await import('../lib/backupPdf')
      const nome = await baixarBackupPdf(dados)
      marcarBackupFeito(new Date(dados.criado_em))
      setProntoPdf(nome)
    } catch (er) {
      setErroPdf(er instanceof ErroBackup ? er.message : 'Não consegui montar o PDF agora. Confira a internet e tente de novo.')
    } finally {
      setEtapaPdf(null)
    }
  }

  useEffect(() => {
    const ver = () => setUltimo(lerUltimoBackup())
    window.addEventListener('phoneitz-backup', ver)
    return () => window.removeEventListener('phoneitz-backup', ver)
  }, [])

  async function fazerBackup(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    setPronto(null)
    if (senha.length < SENHA_MINIMA) return setErro('Escolha uma senha para o arquivo.')
    if (senha !== repetir) return setErro('As duas senhas não estão iguais.')
    try {
      const dados = await lerDadosDaLoja(supabase, (feitas, total) => setEtapa(`Lendo os registros da loja… ${Math.min(feitas + 1, total)} de ${total}`))
      setEtapa('Trancando com a sua senha…')
      const texto = await criptografar(dados, senha)
      const nome = nomeDoArquivo(dados.criado_em)
      entregar(texto, nome)
      marcarBackupFeito(new Date(dados.criado_em))
      setPronto({ nome, resumo: resumoDoBackup(dados) })
      setSenha('')
      setRepetir('')
    } catch (er) {
      setErro(er instanceof ErroBackup ? er.message : 'Não consegui fazer o backup agora. Confira a internet e tente de novo.')
    } finally {
      setEtapa(null)
    }
  }

  async function conferir(e: FormEvent) {
    e.preventDefault()
    setErroConferir(null)
    setConferido(null)
    if (!arquivo) return setErroConferir('Escolha o arquivo do backup.')
    setConferindo(true)
    try {
      const dados = await descriptografar(await arquivo.text(), senhaConferir)
      setConferido(resumoDoBackup(dados))
      setSenhaConferir('')
    } catch (er) {
      setErroConferir(er instanceof ErroBackup ? er.message : 'Não consegui abrir este arquivo.')
    } finally {
      setConferindo(false)
    }
  }

  const dias = ultimo ? diasDesde(ultimo) : null
  return (
    <section id="backup" className="scroll-mt-24 rounded-3xl border border-linha bg-papel p-5" aria-labelledby="titulo-backup" data-backup-card>
      <h3 id="titulo-backup" className="text-[16px] font-semibold text-grafite">
        Backup da loja
      </h3>
      <p className="mt-0.5 text-[13px] leading-relaxed text-suave">
        Um PDF organizado com todos os registros da loja: estoque, vendas, clientes, gastos, contas, consignados e acessórios. Guarde no Google Drive ou no seu e-mail.
      </p>
      <p className={`mt-2 text-[13px] font-medium ${dias === null || dias >= 7 ? 'text-alerta' : 'text-profit'}`} data-backup-ultimo>
        {ultimo ? `Último backup neste aparelho: ${dataHora(ultimo)}${dias === 0 ? ' (hoje)' : dias === 1 ? ' (ontem)' : ` (há ${dias} dias)`}` : 'Nenhum backup feito neste aparelho ainda.'}
      </p>

      <div className="mt-3 space-y-2">
        <Button variant="primary" size="sm" disabled={!!etapaPdf} onClick={() => void fazerBackupPdf()} data-backup-pdf>
          {etapaPdf ? 'Fazendo o backup…' : 'Baixar backup em PDF'}
        </Button>
        {etapaPdf && (
          <p className="text-[13px] font-medium text-grafite" role="status" data-backup-pdf-etapa>
            {etapaPdf}
          </p>
        )}
        {erroPdf && <ErrorMessage message={erroPdf} />}
        {prontoPdf && (
          <p className="text-[13px] font-medium text-profit" data-backup-pdf-pronto>
            Backup pronto: {prontoPdf}
          </p>
        )}
      </div>

      <div className="mt-5 border-t border-linha pt-4">
        <p className="text-[14px] font-semibold text-grafite">Arquivo protegido (para restaurar)</p>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-suave">O PDF é para ler. Para trazer os dados de volta ao sistema se algo der errado, guarde também este arquivo, trancado com uma senha sua.</p>
      </div>
      {!aberto ? (
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => setAberto(true)} data-backup-abrir>
          Fazer arquivo protegido
        </Button>
      ) : (
        <form onSubmit={fazerBackup} className="mt-3 space-y-3" data-backup-form>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Senha do backup">
              <input type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} className={inputClass} data-backup-senha />
            </Field>
            <Field label="Repita a senha">
              <input type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} className={inputClass} data-backup-repetir />
            </Field>
          </div>
          <p className="text-[12.5px] leading-relaxed text-suave">
            A senha é você quem escolhe (quanto maior, mais segura). Anote em lugar seguro: sem essa senha ninguém abre o arquivo, nem a PhoneItz. Ela não fica guardada em lugar nenhum.
          </p>
          {erro && <ErrorMessage message={erro} />}
          {etapa && (
            <p className="text-[13px] font-medium text-grafite" role="status" data-backup-etapa>
              {etapa}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" size="sm" disabled={!!etapa} data-backup-baixar>
              {etapa ? 'Fazendo o arquivo…' : 'Baixar arquivo protegido'}
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={!!etapa} onClick={() => (setAberto(false), setErro(null), setSenha(''), setRepetir(''))}>
              Fechar
            </Button>
          </div>
        </form>
      )}
      {pronto && (
        <div className="mt-3 space-y-1.5" data-backup-pronto>
          <p className="text-[13px] font-medium text-profit">Backup pronto: {pronto.nome}</p>
          <Resumo r={pronto.resumo} titulo="O que foi para o arquivo" />
        </div>
      )}

      <details className="mt-4 border-t border-linha pt-3" data-backup-conferir>
        <summary className="cursor-pointer text-[14px] font-medium text-grafite">Conferir um backup</summary>
        <p className="mt-1.5 text-[12.5px] text-suave">Abre o arquivo aqui no aparelho e mostra o que tem dentro. Não muda nada no sistema.</p>
        <form onSubmit={conferir} className="mt-3 space-y-3">
          <Field label="Arquivo do backup">
            <input
              type="file"
              accept={`${EXTENSAO},application/octet-stream,application/json`}
              onChange={(e) => (setArquivo(e.target.files?.[0] ?? null), setConferido(null), setErroConferir(null))}
              className="block w-full text-[14px] text-grafite file:mr-3 file:rounded-full file:border file:border-linha file:bg-papel file:px-3.5 file:py-1.5 file:text-[13.5px] file:font-medium file:text-grafite"
              data-backup-arquivo
            />
          </Field>
          <Field label="Senha do backup">
            <input type="password" autoComplete="off" value={senhaConferir} onChange={(e) => setSenhaConferir(e.target.value)} className={inputClass} data-backup-senha-conferir />
          </Field>
          {erroConferir && <ErrorMessage message={erroConferir} />}
          <Button type="submit" variant="secondary" size="sm" disabled={conferindo} data-backup-conferir-botao>
            {conferindo ? 'Abrindo…' : 'Conferir'}
          </Button>
        </form>
        {conferido && (
          <div className="mt-3 space-y-1.5">
            <p className="text-[13px] font-medium text-profit" data-backup-integro>
              Arquivo inteiro: a senha abriu e nada foi alterado desde que foi criado.
            </p>
            <Resumo r={conferido} titulo={conferido.loja ? `Backup da ${conferido.loja}` : 'Backup da loja'} />
          </div>
        )}
      </details>
    </section>
  )
}
