import Link from "../../nav";
import { useActionState, useState } from "react";
import { pedirAviso, type EstadoAviso } from "../../lib/acoes";
import { rotuloCapacidade } from "../../lib/aparelho";
import { linhasApple, modeloApple } from "../../lib/catalogo-apple";
import { IconeCheck, IconeSino } from "../icones";
import { Etapa, Opcao } from "../comum/Opcao";
import { Janela } from "./Janela";

type Preferencia = { linha?: string | null; modelo?: string | null; capacidade?: number | null };

const campo =
  "h-12 w-full rounded-xl border border-linha-forte bg-papel px-3.5 text-[16px] outline-none transition-colors focus:border-grafite";

/** Botão "Me avise quando chegar" que abre o formulário. `linha` é o nome da geração (ex.: "iPhone 14"). */
export function BotaoAviso({
  preferencia = {},
  children = "Me avise quando chegar",
  variante = "escuro",
  className = "",
}: {
  preferencia?: Preferencia;
  children?: React.ReactNode;
  variante?: "escuro" | "claro";
  className?: string;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        aria-haspopup="dialog"
        className={`inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-medium transition-colors ${
          variante === "escuro" ? "bg-grafite text-creme hover:bg-black" : "border border-linha-forte bg-papel hover:border-grafite"
        } ${className}`}
      >
        <IconeSino className="size-[18px]" />
        {children}
      </button>
      {aberto && <FormularioAviso preferencia={preferencia} aoFechar={() => setAberto(false)} />}
    </>
  );
}

type Geracao = ReturnType<typeof linhasApple>[number];

/** "iPhone 17 Pro Max" → "17 Pro Max"; "iPhone Air" → "Air". */
function semIphone(nome: string): string {
  return nome.replace(/^iPhone\s+/, "");
}

/** Capacidades que existem para a escolha: do modelo, ou de qualquer versão da geração. */
function capacidadesDe(geracao: Geracao | undefined, modelo: string): number[] {
  if (!geracao) return [];
  const m = modeloApple(modelo);
  if (m) return [...m.capacidades];
  const todas = new Set<number>(geracao.modelos.flatMap((x) => [...x.capacidades]));
  return [...todas].sort((a, b) => a - b);
}

/** Ao escolher a geração: "qualquer versão" já vem marcado; geração de um modelo só (Air, Duo) já vem com o modelo. */
function modeloPadrao(g: Geracao): string {
  return g.modelos.length === 1 && g.modelos[0] ? g.modelos[0].slug : `linha:${g.nome}`;
}

function escolhaInicial(p: Preferencia, geracoes: Geracao[]): { geracao: string; modelo: string; capacidade: string } {
  const m = p.modelo ? modeloApple(p.modelo) : undefined;
  const g = m ? geracoes.find((x) => x.nome === m.linha) : p.linha ? geracoes.find((x) => x.nome === p.linha) : undefined;
  if (!g) return { geracao: "", modelo: "", capacidade: "" };
  const modelo = m ? m.slug : modeloPadrao(g);
  const cap = p.capacidade && capacidadesDe(g, modelo).includes(p.capacidade) ? String(p.capacidade) : "";
  return { geracao: g.slug, modelo, capacidade: cap };
}

function FormularioAviso({ preferencia, aoFechar }: { preferencia: Preferencia; aoFechar: () => void }) {
  const [estado, enviar, enviando] = useActionState<EstadoAviso, FormData>(pedirAviso, { ok: true });
  const geracoes = [...linhasApple()].reverse(); // da mais nova para a mais antiga
  const [escolha, setEscolha] = useState(() => escolhaInicial(preferencia, geracoes));
  const [faltaModelo, setFaltaModelo] = useState(false);
  const geracao = geracoes.find((g) => g.slug === escolha.geracao);
  const capacidades = capacidadesDe(geracao, escolha.modelo);
  const modeloEscolhido = modeloApple(escolha.modelo);
  const resumo = !geracao
    ? ""
    : `${modeloEscolhido ? modeloEscolhido.nome : `${geracao.nome} (qualquer versão)`}${
        escolha.capacidade ? ` · ${rotuloCapacidade(Number(escolha.capacidade))}` : ""
      }`;

  function escolherGeracao(g: Geracao) {
    setFaltaModelo(false);
    setEscolha((e) => {
      const modelo = modeloPadrao(g);
      const cap = e.capacidade && capacidadesDe(g, modelo).includes(Number(e.capacidade)) ? e.capacidade : "";
      return { geracao: g.slug, modelo, capacidade: cap };
    });
  }

  function escolherModelo(modelo: string) {
    setEscolha((e) => {
      const cap = e.capacidade && capacidadesDe(geracao, modelo).includes(Number(e.capacidade)) ? e.capacidade : "";
      return { ...e, modelo, capacidade: cap };
    });
  }

  if (estado.enviado) {
    return (
      <Janela titulo="Aviso de chegada" aoFechar={aoFechar}>
        <div className="flex flex-col items-center px-2 pb-4 pt-4 text-center" role="status">
          <span className="grid size-14 place-items-center rounded-full bg-grafite text-creme">
            <IconeCheck className="size-7" />
          </span>
          <p className="mt-4 text-[18px] font-medium">{estado.mensagem}</p>
          <p className="mt-1.5 max-w-sm text-[14.5px] leading-relaxed text-suave">Enquanto isso, dá uma olhada nos aparelhos disponíveis.</p>
          <button type="button" onClick={aoFechar} className="mt-6 h-12 rounded-full bg-grafite px-8 text-[15px] font-medium text-creme hover:bg-black">
            Fechar
          </button>
        </div>
      </Janela>
    );
  }

  return (
    <Janela titulo="Aviso de chegada" aoFechar={aoFechar}>
      <p className="-mt-1 mb-5 text-[14.5px] leading-relaxed text-suave">
        Escolha o iPhone que você procura. Assim que chegar, a gente te chama no WhatsApp.
      </p>
      <form
        action={enviar}
        onSubmit={(e) => {
          if (!escolha.modelo) {
            e.preventDefault();
            setFaltaModelo(true);
            document.getElementById("aviso-geracao")?.scrollIntoView({ block: "center", behavior: "smooth" });
          }
        }}
        className="space-y-5"
      >
        <Etapa titulo="Qual iPhone?" id="aviso-geracao">
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {geracoes.map((g) => (
              <Opcao key={g.slug} name="geracao" value={g.slug} marcado={escolha.geracao === g.slug} aoEscolher={() => escolherGeracao(g)}>
                {semIphone(g.nome)}
              </Opcao>
            ))}
          </div>
          {faltaModelo && (
            <p role="alert" className="mt-2 text-[14px] text-alerta">
              Toque no iPhone que você procura.
            </p>
          )}
        </Etapa>

        {geracao && geracao.modelos.length > 1 && (
          <Etapa titulo="Qual versão?">
            <div className="flex flex-wrap gap-2">
              <Opcao name="modelo" value={`linha:${geracao.nome}`} marcado={escolha.modelo === `linha:${geracao.nome}`} aoEscolher={() => escolherModelo(`linha:${geracao.nome}`)}>
                Qualquer uma
              </Opcao>
              {geracao.modelos.map((m) => (
                <Opcao key={m.slug} name="modelo" value={m.slug} marcado={escolha.modelo === m.slug} aoEscolher={() => escolherModelo(m.slug)}>
                  {semIphone(m.nome)}
                </Opcao>
              ))}
            </div>
          </Etapa>
        )}
        {/* Geração de um modelo só: a versão vai junto, sem pergunta. */}
        {geracao && geracao.modelos.length === 1 && <input type="hidden" name="modelo" value={escolha.modelo} />}

        {geracao && (
          <Etapa titulo="Capacidade">
            <div className="flex flex-wrap gap-2">
              <Opcao name="capacidade" value="" marcado={escolha.capacidade === ""} aoEscolher={() => setEscolha((e) => ({ ...e, capacidade: "" }))}>
                Qualquer
              </Opcao>
              {capacidades.map((c) => (
                <Opcao key={c} name="capacidade" value={String(c)} marcado={escolha.capacidade === String(c)} aoEscolher={() => setEscolha((e) => ({ ...e, capacidade: String(c) }))}>
                  {rotuloCapacidade(c)}
                </Opcao>
              ))}
            </div>
          </Etapa>
        )}

        {resumo && (
          <p className="flex items-center gap-2.5 rounded-xl bg-vitrine px-3.5 py-3 text-[14.5px]" aria-live="polite">
            <IconeSino className="size-[18px] shrink-0" />
            <span>
              Aviso para: <span className="font-medium">{resumo}</span>
            </span>
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="aviso-nome" className="mb-1.5 block text-[14px] font-medium">
              Seu nome
            </label>
            <input id="aviso-nome" name="nome" required minLength={2} maxLength={60} autoComplete="given-name" className={campo} />
          </div>
          <div>
            <label htmlFor="aviso-whatsapp" className="mb-1.5 block text-[14px] font-medium">
              Seu WhatsApp
            </label>
            <input
              id="aviso-whatsapp"
              name="whatsapp"
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="(99) 99123-4567"
              className={campo}
            />
          </div>
        </div>
        {/* Só robô preenche este campo. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="aviso-site">Site</label>
          <input id="aviso-site" name="site" tabIndex={-1} autoComplete="off" />
        </div>
        <label className="flex items-start gap-3 rounded-xl bg-vitrine px-3.5 py-3 text-[14px] leading-snug">
          <input type="checkbox" name="aceito" required className="mt-0.5 size-5 shrink-0 accent-grafite" />
          <span>
            Aceito receber uma mensagem da PhoneItz no WhatsApp quando o aparelho chegar. Meu número é usado só para este aviso.{" "}
            <Link href="/privacidade" target="_blank" className="underline underline-offset-4">
              Ver privacidade
            </Link>
          </span>
        </label>
        {!estado.ok && estado.mensagem && (
          <p role="alert" className="rounded-xl border border-alerta/30 bg-alerta/5 px-3.5 py-2.5 text-[14px] text-alerta">
            {estado.mensagem}
          </p>
        )}
        <button
          type="submit"
          disabled={enviando}
          className="h-12 w-full rounded-full bg-grafite text-[15px] font-medium text-creme hover:bg-black disabled:opacity-60"
        >
          {enviando ? "Enviando…" : "Quero ser avisado"}
        </button>
      </form>
    </Janela>
  );
}
