import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useMemo, useState } from "react";
import { rotuloCapacidade } from "../../lib/aparelho";
import {
  CAPACIDADES_TODAS,
  FAIXAS_PRECO,
  FAMILIAS_COR,
  TIPOS,
} from "../../lib/catalogo-apple";
import { linkContato } from "../../lib/contato";
import { formatarReaisCurto } from "../../lib/dinheiro";
import {
  algumFiltroLigado,
  alternar,
  aplicarFiltros,
  FAIXAS_BATERIA,
  rotuloFaixaBateria,
  contarFiltrosExtras,
  contarOpcao,
  escreverFiltros,
  faixaAtual,
  FILTROS_VAZIOS,
  lerFiltros,
  linhasComContagem,
  PRECO_MAXIMO_ACEITO,
  type Filtros,
} from "../../lib/filtros";
import type { AparelhoCompleto, Configuracoes } from "../../lib/tipos";
import { mensagemProcura } from "../../lib/whatsapp";
import { IconeFiltros, IconeSeta } from "../icones";
import { CartaoAparelho } from "./CartaoAparelho";
import { Janela } from "./Janela";
import { BotaoAviso } from "./PedirAviso";

const ABAS: { valor: Filtros["cat"]; rotulo: string }[] = [
  { valor: null, rotulo: "Todos" },
  { valor: "seminovo", rotulo: "Seminovos" },
  { valor: "lacrado", rotulo: "Lacrados" },
];

/** Botão de opção. Com `quantidade` zero fica mais claro (mas continua clicável). Sem número entre parênteses: pedido do Pedro (23/12/2026). */
function Chip({
  ativo,
  onClick,
  children,
  quantidade,
  antes,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
  quantidade?: number;
  antes?: React.ReactNode;
}) {
  const vazio = quantidade === 0 && !ativo;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={`relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] transition-colors ${
        ativo
          ? "bg-grafite text-creme"
          : vazio
            ? "border border-dashed border-linha text-suave hover:border-linha-forte hover:text-grafite"
            : "border border-linha text-grafite hover:border-linha-forte"
      }`}
    >
      {antes}
      {children}
    </button>
  );
}

function Amostra({ cor }: { cor: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-3.5 shrink-0 rounded-full ring-1 ring-inset ring-black/15"
      style={{ background: cor }}
    />
  );
}

export function Catalogo({
  aparelhos,
  taxasBp,
  contato,
  vendidos = [],
  recentes = [],
  aoTirarVendido,
  mostrarVendidos = false,
}: {
  aparelhos: AparelhoCompleto[];
  taxasBp: (number | null)[];
  contato: Pick<Configuracoes, "whatsapp" | "instagram">;
  /** Aparelhos já vendidos: aba "Vendidos" ao lado de Lacrados (pedido do Pedro, 30/12/2026). */
  vendidos?: AparelhoCompleto[];
  /** A aba "Vendidos" fica sempre à direita, mesmo antes da primeira venda (pedido do Pedro, 01/01/2027). */
  mostrarVendidos?: boolean;
  /** Vendidos nas últimas 48 h: ficam no fim do catálogo, com a faixa, quando não há filtro. */
  recentes?: AparelhoCompleto[];
  /** Só para quem está logado (equipe): tirar um vendido da lista da loja. */
  aoTirarVendido?: (id: string) => Promise<void>;
}) {
  const canal = contato.whatsapp ? "whatsapp" : "instagram";
  const linkProcura = (modelo?: string) =>
    linkContato(contato, mensagemProcura(modelo));
  const [params] = useSearchParams();
  const caminho = useLocation().pathname;
  const navegar = useNavigate();
  const filtros = useMemo(() => lerFiltros(params), [params]);
  const [painelAberto, setPainelAberto] = useState(false);
  const [modelosAberto, setModelosAberto] = useState(false);
  const [tirando, setTirando] = useState<string | null>(null);
  const [erroTirar, setErroTirar] = useState<string | null>(null);
  const tirar = async (a: AparelhoCompleto) => {
    if (!aoTirarVendido) return;
    if (
      !window.confirm(
        `Tirar ${a.modelo?.nome ?? "este aparelho"} da lista de vendidos da loja? A venda e o estoque não mudam. Dá para restaurar pela lixeira no painel.`,
      )
    )
      return;
    setErroTirar(null);
    setTirando(a.id);
    try {
      await aoTirarVendido(a.id);
    } catch (e) {
      setErroTirar(
        e instanceof Error ? e.message : "Não deu para tirar agora.",
      );
    } finally {
      setTirando(null);
    }
  };
  const temVendidos = vendidos.length > 0;
  const semFiltro = [...params.keys()].every((k) => k === "ref");
  const temAba = mostrarVendidos || temVendidos;
  const verVendidos = temAba && params.get("cat") === "vendidos";
  const abrirVendidos = () => {
    const ref = params.get("ref");
    navegar(
      `${caminho}?cat=vendidos${ref ? `&ref=${encodeURIComponent(ref)}` : ""}`,
      { replace: true },
    );
  };

  const mudar = (novos: Partial<Filtros>) => {
    const f = { ...filtros, ...novos };
    if (novos.linha !== undefined && novos.modelo === undefined)
      f.modelo = null;
    const ref = params.get("ref");
    // Troca o endereço sem recarregar: o filtro responde na hora e o link pode ser compartilhado.
    navegar(`${caminho}${escreverFiltros(f, ref ? { ref } : {})}`, {
      replace: true,
    });
  };

  // Base da aba atual: as quantidades das gerações e versões contam só o que existe nela.
  const daAba = useMemo(
    () => aparelhos.filter((a) => !filtros.cat || a.condicao === filtros.cat),
    [aparelhos, filtros.cat],
  );
  const linhas = useMemo(() => linhasComContagem(daAba), [daAba]);
  const resultado = useMemo(
    () => aplicarFiltros(aparelhos, filtros),
    [aparelhos, filtros],
  );
  const linhaAtual = linhas.find((l) => l.slug === filtros.linha) ?? null;
  const extras = contarFiltrosExtras(filtros);
  const nomeProcurado =
    linhaAtual?.modelos.find((m) => m.slug === filtros.modelo)?.nome ??
    linhaAtual?.nome ??
    undefined;
  const modeloEscolhido = nomeProcurado ?? "Todos";

  if (aparelhos.length === 0 && !temVendidos) {
    return (
      <section className="mx-auto max-w-6xl px-5 py-10">
        <div className="rounded-3xl border border-linha bg-papel px-6 py-10 text-center">
          <h2 className="text-[20px] font-medium">
            O estoque é renovado toda semana.
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-[15px] text-suave">
            Diga qual iPhone você procura e avisamos quando chegar.
          </p>
          <div className="mt-6 flex flex-col items-center gap-3">
            <BotaoAviso>Me avise quando chegar</BotaoAviso>
            <a
              href={linkProcura()}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[14px] text-suave underline underline-offset-4"
            >
              ou fale com a gente no{" "}
              {canal === "whatsapp" ? "WhatsApp" : "Instagram"}
            </a>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="titulo-estoque">
      <h2 id="titulo-estoque" className="sr-only">
        Aparelhos à venda
      </h2>
      <div className="sticky top-0 z-20 bg-creme/95 backdrop-blur supports-[backdrop-filter]:bg-creme/85">
        <div className="mx-auto max-w-6xl px-5">
          <div
            role="tablist"
            aria-label="Categoria"
            className="flex gap-5 border-b border-linha sm:gap-7"
          >
            {ABAS.map((aba) => {
              const ativo = !verVendidos && filtros.cat === aba.valor;
              return (
                <button
                  key={aba.rotulo}
                  role="tab"
                  type="button"
                  aria-selected={ativo}
                  onClick={() =>
                    mudar({ cat: aba.valor, linha: null, modelo: null })
                  }
                  className={`-mb-px h-12 border-b-2 text-[15px] transition-colors ${
                    ativo
                      ? "border-grafite font-medium text-grafite"
                      : "border-transparent text-suave hover:text-grafite"
                  }`}
                >
                  {aba.rotulo}
                </button>
              );
            })}
            {temAba && (
              <button
                role="tab"
                type="button"
                aria-selected={verVendidos}
                onClick={abrirVendidos}
                data-loja-aba-vendidos
                className={`-mb-px ml-auto h-12 border-b-2 text-[15px] transition-colors ${
                  verVendidos
                    ? "border-grafite font-medium text-grafite"
                    : "border-transparent text-suave hover:text-grafite"
                }`}
              >
                Vendidos
              </button>
            )}
          </div>
        </div>
        {!verVendidos && (
          <div className="mx-auto flex max-w-6xl items-center gap-2.5 px-5 py-3">
            <button
              type="button"
              onClick={() => setModelosAberto(true)}
              aria-haspopup="dialog"
              className={`flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full border px-4 text-left text-[14.5px] transition-colors sm:max-w-xs ${
                filtros.linha
                  ? "border-grafite bg-papel"
                  : "border-linha hover:border-linha-forte"
              }`}
            >
              <span className="shrink-0 text-suave">Modelo</span>
              <span className="min-w-0 flex-1 truncate font-medium">
                {modeloEscolhido}
              </span>
              <IconeSeta className="size-4 shrink-0 rotate-90 text-suave" />
            </button>
            <button
              type="button"
              onClick={() => setPainelAberto(true)}
              aria-haspopup="dialog"
              className={`relative inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-[14.5px] transition-colors ${
                extras
                  ? "border-grafite bg-papel"
                  : "border-linha hover:border-linha-forte"
              }`}
            >
              <IconeFiltros className="size-[18px]" />
              <span>Filtros</span>
              {extras > 0 && (
                <span className="grid size-5 place-items-center rounded-full bg-grafite text-[11px] font-medium text-creme">
                  {extras}
                  <span className="sr-only"> ligados</span>
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {verVendidos ? (
        <div
          className="mx-auto max-w-6xl px-5 pb-8 pt-5"
          data-loja-vendidos-aba
        >
          <p
            className="mb-5 text-[12.5px] uppercase tracking-[0.1em] text-suave"
            aria-live="polite"
          >
            {vendidos.length}{" "}
            {vendidos.length === 1 ? "aparelho vendido" : "aparelhos vendidos"}
          </p>
          {aoTirarVendido && (
            <p className="-mt-3 mb-5 text-[12.5px] text-suave">
              Só você vê o botão &quot;Tirar da loja&quot;, porque está logado.
            </p>
          )}
          {erroTirar && (
            <p role="alert" className="mb-4 text-[13.5px] text-loss">
              {erroTirar}
            </p>
          )}
          {!temVendidos && (
            <p className="rounded-3xl border border-linha bg-papel px-6 py-10 text-center text-[14.5px] text-suave">
              Os aparelhos vendidos aparecem aqui.
            </p>
          )}
          <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
            {vendidos.map((a) => (
              <li key={a.id}>
                <CartaoAparelho aparelho={a} taxasBp={taxasBp} />
                {aoTirarVendido && (
                  <button
                    type="button"
                    onClick={() => void tirar(a)}
                    disabled={tirando === a.id}
                    className="mt-2 inline-flex min-h-10 items-center rounded-full border border-linha px-3.5 text-[13px] font-medium text-suave hover:border-loss hover:text-loss disabled:opacity-50"
                    data-loja-tirar-vendido={a.id}
                  >
                    {tirando === a.id ? "Tirando…" : "Tirar da loja"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="mx-auto max-w-6xl px-5 pb-8 pt-5">
          <div className="mb-5 flex items-center justify-between gap-3 text-[12.5px] uppercase tracking-[0.1em] text-suave">
            <p aria-live="polite">
              {resultado.length}{" "}
              {resultado.length === 1 ? "aparelho" : "aparelhos"}
            </p>
            {algumFiltroLigado(filtros) && (
              <button
                type="button"
                onClick={() => mudar({ ...FILTROS_VAZIOS })}
                className="font-medium normal-case tracking-normal text-grafite underline decoration-linha-forte underline-offset-4"
              >
                Limpar filtros
              </button>
            )}
          </div>

          {resultado.length === 0 ? (
            <div className="rounded-3xl border border-linha bg-papel px-6 py-10 text-center">
              <h2 className="text-[18px] font-medium">
                {nomeProcurado
                  ? `${nomeProcurado} em falta no momento.`
                  : "Nenhum aparelho com esses filtros agora."}
              </h2>
              <p className="mx-auto mt-2 max-w-sm text-[15px] text-suave">
                Deixe seu WhatsApp e avisamos assim que chegar
                {nomeProcurado ? ` um ${nomeProcurado}` : ""}.
              </p>
              <div className="mt-6 flex flex-col items-center gap-3">
                <BotaoAviso
                  preferencia={{
                    linha: linhaAtual?.nome ?? null,
                    modelo: filtros.modelo,
                    capacidade:
                      filtros.caps.length === 1 ? filtros.caps[0] : null,
                  }}
                >
                  Me avise quando chegar
                </BotaoAviso>
                <a
                  href={linkProcura(nomeProcurado)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[14px] text-suave underline underline-offset-4"
                >
                  ou fale com a gente no{" "}
                  {canal === "whatsapp" ? "WhatsApp" : "Instagram"}
                </a>
              </div>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
              {resultado.map((a, i) => (
                <li key={a.id}>
                  <CartaoAparelho
                    aparelho={a}
                    taxasBp={taxasBp}
                    prioridade={i < 2}
                  />
                </li>
              ))}
              {semFiltro &&
                recentes.map((a) => (
                  <li key={`recente-${a.id}`} data-vendido-recente>
                    <CartaoAparelho aparelho={a} taxasBp={taxasBp} />
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      {modelosAberto && (
        <PainelModelos
          linhas={linhas}
          linha={filtros.linha}
          modelo={filtros.modelo}
          aoEscolher={(linha, modelo) => {
            mudar({ linha, modelo });
            setModelosAberto(false);
          }}
          aoFechar={() => setModelosAberto(false)}
        />
      )}

      {painelAberto && (
        <PainelFiltros
          filtros={filtros}
          aparelhos={aparelhos}
          aoAplicar={(f) => {
            mudar(f);
            setPainelAberto(false);
          }}
          aoFechar={() => setPainelAberto(false)}
        />
      )}
    </section>
  );
}

type LinhaContada = ReturnType<typeof linhasComContagem>[number];

/** Escolha do modelo: todas as gerações (da mais nova para a mais antiga) e as versões de cada uma. */
function PainelModelos({
  linhas,
  linha,
  modelo,
  aoEscolher,
  aoFechar,
}: {
  linhas: LinhaContada[];
  linha: string | null;
  modelo: string | null;
  aoEscolher: (linha: string | null, modelo: string | null) => void;
  aoFechar: () => void;
}) {
  return (
    <Janela titulo="Escolha o modelo" aoFechar={aoFechar}>
      <button
        type="button"
        onClick={() => aoEscolher(null, null)}
        aria-pressed={!linha}
        className={`mb-2 flex h-12 w-full items-center justify-between rounded-2xl px-4 text-[15px] ${
          !linha
            ? "bg-grafite text-creme"
            : "border border-linha bg-papel hover:border-linha-forte"
        }`}
      >
        <span className="font-medium">Todos os modelos</span>
      </button>
      {linhas.map((l) => {
        const unica = l.modelos.length <= 1;
        return (
          <section
            key={l.slug}
            className="border-t border-linha py-4 first-of-type:border-t-0"
            aria-label={l.nome}
          >
            <div className="mb-2.5 flex items-baseline justify-between gap-3">
              <h3
                className={`text-[15.5px] font-medium ${l.quantidade === 0 ? "text-suave" : ""}`}
              >
                {l.nome}
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {unica ? (
                <Chip
                  ativo={linha === l.slug}
                  quantidade={l.quantidade}
                  onClick={() => aoEscolher(l.slug, null)}
                >
                  {l.modelos[0]?.nome ?? l.nome}
                </Chip>
              ) : (
                <>
                  <Chip
                    ativo={linha === l.slug && !modelo}
                    quantidade={l.quantidade}
                    onClick={() => aoEscolher(l.slug, null)}
                  >
                    Todos do {l.nome}
                  </Chip>
                  {l.modelos.map((m) => (
                    <Chip
                      key={m.slug}
                      ativo={modelo === m.slug}
                      quantidade={m.quantidade}
                      onClick={() => aoEscolher(l.slug, m.slug)}
                    >
                      {m.nome}
                    </Chip>
                  ))}
                </>
              )}
            </div>
          </section>
        );
      })}
    </Janela>
  );
}

function Grupo({
  titulo,
  children,
  ajuda,
}: {
  titulo: string;
  children: React.ReactNode;
  ajuda?: string;
}) {
  return (
    <div className="border-t border-linha py-5 first:border-t-0 first:pt-1">
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="mb-3 p-0 text-[13px] font-medium uppercase tracking-[0.06em] text-suave">
          {titulo}
        </legend>
        {ajuda && (
          <p className="-mt-1.5 mb-3 text-[13px] text-suave">{ajuda}</p>
        )}
        <div className="flex flex-wrap gap-2">{children}</div>
      </fieldset>
    </div>
  );
}

function CampoPreco({
  rotulo,
  valor,
  aoMudar,
}: {
  rotulo: string;
  valor: number | null;
  aoMudar: (v: number | null) => void;
}) {
  // O componente é recriado (key) quando o valor muda por fora, então o texto começa sempre certo.
  const [texto, setTexto] = useState(
    valor ? formatarReaisCurto(valor * 100).replace(/^R\$\s?/, "") : "",
  );
  const confirmar = () => {
    const digitos = texto.replace(/\D/g, "");
    const n = digitos ? Math.min(Number(digitos), PRECO_MAXIMO_ACEITO) : null;
    aoMudar(n && n > 0 ? n : null);
  };
  return (
    <label className="flex h-11 flex-1 items-center gap-1.5 rounded-xl border border-linha bg-papel px-3 focus-within:border-grafite">
      <span className="text-[13px] text-suave">{rotulo}</span>
      <span className="text-[15px] text-suave">R$</span>
      <input
        inputMode="numeric"
        value={texto}
        onChange={(e) => setTexto(e.target.value.replace(/[^\d.]/g, ""))}
        onBlur={confirmar}
        onKeyDown={(e) => e.key === "Enter" && confirmar()}
        placeholder="0"
        aria-label={`Preço ${rotulo.toLowerCase()} em reais`}
        className="w-full min-w-0 bg-transparent text-[16px] outline-none placeholder:text-linha-forte"
      />
    </label>
  );
}

function PainelFiltros({
  filtros,
  aparelhos,
  aoAplicar,
  aoFechar,
}: {
  filtros: Filtros;
  aparelhos: AparelhoCompleto[];
  aoAplicar: (f: Filtros) => void;
  aoFechar: () => void;
}) {
  const [f, setF] = useState<Filtros>(filtros);
  const quantos = aplicarFiltros(aparelhos, f).length;
  const conta = (mudanca: Partial<Filtros>) =>
    contarOpcao(aparelhos, f, mudanca);
  const faixa = faixaAtual(f);
  const temSeminovo = f.cat !== "lacrado";

  return (
    <Janela
      titulo="Filtros"
      aoFechar={aoFechar}
      rodape={
        <div className="flex gap-3 border-t border-linha px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          <button
            type="button"
            onClick={() =>
              setF({
                ...FILTROS_VAZIOS,
                cat: f.cat,
                linha: f.linha,
                modelo: f.modelo,
              })
            }
            className="h-12 rounded-full px-5 text-[15px] font-medium underline decoration-linha-forte underline-offset-4"
          >
            Limpar
          </button>
          <button
            type="button"
            onClick={() => aoAplicar(f)}
            className="h-12 flex-1 rounded-full bg-grafite text-[15px] font-medium text-creme hover:bg-black"
          >
            {quantos === 0
              ? "Ver resultado (nenhum agora)"
              : `Ver ${quantos} ${quantos === 1 ? "aparelho" : "aparelhos"}`}
          </button>
        </div>
      }
    >
      <Grupo
        titulo="Tipo de modelo"
        ajuda="Vale para todas as gerações. Ex.: todos os Pro Max."
      >
        {TIPOS.map((t) => (
          <Chip
            key={t.valor}
            ativo={f.tipos.includes(t.valor)}
            quantidade={conta({ tipos: [t.valor] })}
            onClick={() => setF({ ...f, tipos: alternar(f.tipos, t.valor) })}
          >
            {t.rotulo}
          </Chip>
        ))}
      </Grupo>

      <Grupo titulo="Capacidade">
        {CAPACIDADES_TODAS.map((c) => (
          <Chip
            key={c}
            ativo={f.caps.includes(c)}
            quantidade={conta({ caps: [c] })}
            onClick={() =>
              setF({ ...f, caps: alternar(f.caps, c).sort((a, b) => a - b) })
            }
          >
            {rotuloCapacidade(c)}
          </Chip>
        ))}
      </Grupo>

      <Grupo titulo="Cor">
        {FAMILIAS_COR.map((c) => (
          <Chip
            key={c.slug}
            ativo={f.cores.includes(c.slug)}
            quantidade={conta({ cores: [c.slug] })}
            antes={<Amostra cor={c.amostra} />}
            onClick={() => setF({ ...f, cores: alternar(f.cores, c.slug) })}
          >
            {c.nome}
          </Chip>
        ))}
      </Grupo>

      <Grupo titulo="Preço à vista">
        {FAIXAS_PRECO.map((p) => (
          <Chip
            key={p.slug}
            ativo={faixa === p.slug}
            quantidade={conta({ precoMin: p.de, precoMax: p.ate })}
            onClick={() =>
              setF(
                faixa === p.slug
                  ? { ...f, precoMin: null, precoMax: null }
                  : { ...f, precoMin: p.de, precoMax: p.ate },
              )
            }
          >
            {p.rotulo}
          </Chip>
        ))}
        <div className="mt-1 flex w-full gap-2">
          <CampoPreco
            key={`de-${f.precoMin ?? ""}`}
            rotulo="De"
            valor={f.precoMin}
            aoMudar={(v) =>
              setF({
                ...f,
                precoMin:
                  v !== null && f.precoMax !== null && v > f.precoMax
                    ? f.precoMax
                    : v,
              })
            }
          />
          <CampoPreco
            key={`ate-${f.precoMax ?? ""}`}
            rotulo="Até"
            valor={f.precoMax}
            aoMudar={(v) =>
              setF({
                ...f,
                precoMax:
                  v !== null && f.precoMin !== null && v < f.precoMin
                    ? f.precoMin
                    : v,
              })
            }
          />
        </div>
      </Grupo>

      {temSeminovo && (
        <Grupo titulo="Saúde da bateria (seminovos)">
          {FAIXAS_BATERIA.map((b) => (
            <Chip
              key={b}
              ativo={f.bateria === b}
              quantidade={conta({ bateria: b })}
              onClick={() =>
                setF({ ...f, bateria: f.bateria === b ? null : b })
              }
            >
              {rotuloFaixaBateria(b)}
            </Chip>
          ))}
        </Grupo>
      )}

      <Grupo titulo="Peças">
        <Chip
          ativo={f.originais}
          quantidade={conta({ originais: true })}
          onClick={() => setF({ ...f, originais: !f.originais })}
        >
          Só com peças originais
        </Chip>
      </Grupo>

      <Grupo titulo="Versão">
        <Chip
          ativo={f.versao === "brasil"}
          quantidade={conta({ versao: "brasil" })}
          onClick={() =>
            setF({ ...f, versao: f.versao === "brasil" ? null : "brasil" })
          }
        >
          Brasil
        </Chip>
        <Chip
          ativo={f.versao === "importado"}
          quantidade={conta({ versao: "importado" })}
          onClick={() =>
            setF({
              ...f,
              versao: f.versao === "importado" ? null : "importado",
            })
          }
        >
          Importado
        </Chip>
      </Grupo>

      <Grupo titulo="Chip da operadora">
        <Chip
          ativo={f.chip === "fisico_esim"}
          quantidade={conta({ chip: "fisico_esim" })}
          onClick={() =>
            setF({
              ...f,
              chip: f.chip === "fisico_esim" ? null : "fisico_esim",
            })
          }
        >
          Chip físico e eSIM
        </Chip>
        <Chip
          ativo={f.chip === "so_esim"}
          quantidade={conta({ chip: "so_esim" })}
          onClick={() =>
            setF({ ...f, chip: f.chip === "so_esim" ? null : "so_esim" })
          }
        >
          Só eSIM
        </Chip>
      </Grupo>

      <Grupo titulo="Ordenar por">
        <Chip
          ativo={f.ordem === "recentes"}
          onClick={() => setF({ ...f, ordem: "recentes" })}
        >
          Mais recentes
        </Chip>
        <Chip
          ativo={f.ordem === "menor"}
          onClick={() => setF({ ...f, ordem: "menor" })}
        >
          Menor preço
        </Chip>
        <Chip
          ativo={f.ordem === "maior"}
          onClick={() => setF({ ...f, ordem: "maior" })}
        >
          Maior preço
        </Chip>
        <Chip
          ativo={f.ordem === "bateria"}
          onClick={() => setF({ ...f, ordem: "bateria" })}
        >
          Melhor bateria
        </Chip>
      </Grupo>
    </Janela>
  );
}
