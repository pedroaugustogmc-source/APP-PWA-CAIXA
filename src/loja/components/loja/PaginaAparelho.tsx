import Link from "../../nav";
import {
  garantiaDoAparelho,
  nomeAparelho,
  precoAntigo,
  ROTULO_ACOMPANHA,
  ROTULO_CHIP,
  ROTULO_ESTADO,
  ROTULO_PECA,
  ROTULO_PECA_STATUS,
  ROTULO_VERSAO,
  rotuloCapacidade, corVisivel } from "../../lib/aparelho";
import { linkContato } from "../../lib/contato";
import { formatarReaisCurto, tabelaParcelas } from "../../lib/dinheiro";
import type { AparelhoCompleto, Configuracoes } from "../../lib/tipos";
import { videoDoAparelho } from "../../lib/video";
import { mensagemAparelho } from "../../lib/whatsapp";
import { registrarEvento } from "../../lib/eventos-navegador";
import { fraseDoPix, mensagemNegociar, perguntasFrequentes } from "../../lib/extras";
import { copiarTexto } from "../../../lib/copiar";
import { IconeVoltar } from "../icones";
import { BotaoCompartilhar } from "./BotaoCompartilhar";
import { BotaoVerVideo } from "./BotaoVerVideo";
import { BotaoWhatsapp } from "./BotaoWhatsapp";
import { BotaoAviso } from "./PedirAviso";
import { CartaoAparelho, rotulosCondicao, Sobretitulo } from "./CartaoAparelho";
import { Galeria } from "./Galeria";
import { SimuladorParcelas } from "./SimuladorParcelas";

function Linha({ rotulo, children, destaque = false }: { rotulo: string; children: React.ReactNode; destaque?: boolean }) {
  return (
    <div className="grid grid-cols-[6.75rem_1fr] gap-3 border-t border-linha py-4 first:border-t-0 sm:grid-cols-[9.5rem_1fr] sm:gap-4">
      <dt className="pt-px text-[11.5px] font-medium uppercase tracking-[0.1em] text-suave">{rotulo}</dt>
      <dd className={`text-[14.5px] leading-snug ${destaque ? "font-medium" : ""}`}>{children}</dd>
    </div>
  );
}

export function PaginaAparelho({
  aparelho: a,
  config,
  previa = false,
  outros = [],
}: {
  aparelho: AparelhoCompleto;
  config: Configuracoes;
  previa?: boolean;
  outros?: AparelhoCompleto[];
}) {
  const nome = nomeAparelho(a, a.modelo);
  const vendido = a.status === "vendido";
  const parcelas = vendido ? [] : tabelaParcelas(a.preco_centavos, config.taxas_bp);
  const antes = precoAntigo(a);
  const maior = parcelas.at(-1) ?? null;
  const garantia = garantiaDoAparelho(a, config.garantia_padrao);
  const canal = config.whatsapp ? "whatsapp" : "instagram";
  const textoBotao = config.whatsapp ? "Chamar no WhatsApp" : "Chamar no Instagram";
  const link = linkContato(config, mensagemAparelho(a, a.modelo));
  const idEvento = previa ? undefined : a.id;
  const video = a.fotos.length > 0 ? videoDoAparelho(a) : null;

  return (
    <article className="mx-auto max-w-6xl px-5 pt-2 lg:pb-16">
      <Link href="/" className="-ml-2 mb-3 inline-flex h-10 items-center gap-1 rounded-full px-2 text-[14px] text-suave hover:text-grafite">
        <IconeVoltar className="size-[18px]" />
        Todos os aparelhos
      </Link>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:gap-14">
        <div className={`min-w-0 lg:sticky lg:top-6 lg:self-start`}>
          <Galeria fotos={a.fotos} nome={nome} video={video} vendido={vendido} />
        </div>

        <div>
          <Sobretitulo>{rotulosCondicao(a).join(" · ")}</Sobretitulo>
          <h1 className="mt-2.5 text-[30px] font-medium leading-[1.1] tracking-[-0.03em] sm:text-[40px]">{a.modelo.nome}</h1>
          <p className="mt-2 text-[15px] text-suave">
            {rotuloCapacidade(a.capacidade_gb)}{corVisivel(a.cor) && <> · {a.cor}</>}
            {a.condicao === "seminovo" && a.bateria_saude !== null && <> · Bateria {a.bateria_saude}%</>}
          </p>

          {vendido ? (
            <div className="mt-6 rounded-2xl border border-linha bg-papel p-5">
              <p className="text-[18px] font-semibold text-terracota">Vendido</p>
              <p className="mt-1 text-[14.5px] text-suave">Este aparelho já foi vendido. Quer outro igual? Avisamos quando chegar.</p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <BotaoAviso preferencia={{ modelo: a.modelo_slug, capacidade: a.capacidade_gb }} className="h-11 px-5">
                  Me avise quando chegar outro
                </BotaoAviso>
                <Link
                  href="/"
                  className="inline-flex h-11 items-center rounded-full border border-linha-forte bg-papel px-5 text-[15px] font-medium hover:border-grafite"
                >
                  Ver disponíveis
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-6">
              {!a.preco_centavos && <p className="text-[22px] font-semibold tracking-[-0.01em]" data-preco-consulta>Preço sob consulta</p>}
              {a.preco_centavos && (
                <>
                  {antes !== null && (
                    <p className="mb-2 flex items-baseline gap-2 text-[15px] text-suave">
                      <span className="sr-only">Antes</span>
                      <span className="line-through">{formatarReaisCurto(antes)}</span>
                      <span className="rounded-full bg-terracota/10 px-2 py-0.5 text-[12px] font-medium text-alerta">
                        {formatarReaisCurto(antes - a.preco_centavos)} a menos
                      </span>
                    </p>
                  )}
                  <p className="text-[34px] font-medium leading-none tracking-[-0.03em] text-terracota">
                    {antes !== null && <span className="sr-only">Agora </span>}
                    {formatarReaisCurto(a.preco_centavos)}
                  </p>
                  <p className="mt-2 text-[11.5px] font-medium uppercase tracking-[0.12em] text-suave">à vista</p>
                </>
              )}
              {maior ? <SimuladorParcelas parcelas={parcelas} /> : <p className="mt-3 text-[14.5px] text-suave">Parcelamos em até 12x no cartão.</p>}
              {a.preco_centavos && fraseDoPix(a.preco_centavos, maior) && (
                <p className="mt-3 text-[13.5px] text-grafite" data-frase-pix>
                  {fraseDoPix(a.preco_centavos, maior)}
                </p>
              )}

              <div className="mt-6 hidden gap-3 lg:flex">
                <BotaoWhatsapp href={link} aparelhoId={idEvento} canal={canal} className="flex-1">
                  {textoBotao}
                </BotaoWhatsapp>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-2.5">
            {video && <BotaoVerVideo duracao={video.duracao} />}
            {!vendido && a.preco_centavos && (
              <a
                href={linkContato(config, mensagemNegociar(a))}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  // Negociar também é um cliente chamando: entra nos números da loja.
                  registrarEvento("whatsapp", idEvento);
                  // No Instagram o link não leva o texto: a mensagem é copiada para colar.
                  if (!config.whatsapp) void copiarTexto(mensagemNegociar(a));
                }}
                className="inline-flex h-9 items-center rounded-full border border-linha-forte px-3.5 text-[13.5px] font-medium text-grafite hover:border-grafite"
                data-negociar
              >
                Negociar
              </a>
            )}
            <BotaoCompartilhar
              titulo={`${nome} · PhoneItz`}
              texto={
                vendido || !a.preco_centavos
                  ? `${nome} na PhoneItz, em Imperatriz.`
                  : `${nome} por ${formatarReaisCurto(a.preco_centavos)} na PhoneItz, em Imperatriz.`
              }
            />
          </div>

          <section className="mt-8" aria-labelledby="ficha">
            <h2 id="ficha" className="text-[11.5px] font-medium uppercase tracking-[0.14em] text-suave">
              Ficha do aparelho
            </h2>
            <dl className="mt-3 rounded-[22px] border border-linha bg-papel px-5">
              <Linha rotulo="Modelo">{a.modelo.nome}</Linha>
              <Linha rotulo="Capacidade">{rotuloCapacidade(a.capacidade_gb)}</Linha>
              {corVisivel(a.cor) && <Linha rotulo="Cor">{a.cor}</Linha>}
              <Linha rotulo="Estado">
                {a.condicao === "lacrado" ? "Lacrado, na caixa" : a.estado ? ROTULO_ESTADO[a.estado] : "Seminovo"}
                {a.condicao === "seminovo" && a.detalhe_estado && <span className="mt-1 block text-suave">{a.detalhe_estado}</span>}
              </Linha>
              {a.condicao === "seminovo" && a.bateria_saude !== null && (
                <Linha rotulo="Bateria" destaque>
                  {a.bateria_saude}%{a.bateria_ciclos !== null && <span className="font-normal text-suave"> · {a.bateria_ciclos} ciclos</span>}
                </Linha>
              )}
              {a.condicao === "seminovo" && (
                <Linha rotulo="Peças">
                  {a.pecas.length === 0 ? (
                    "Nenhuma peça trocada"
                  ) : (
                    <ul className="space-y-1">
                      {a.pecas.map((p, i) => (
                        <li key={i}>
                          {ROTULO_PECA[p.peca]}: {ROTULO_PECA_STATUS[p.status]}
                          {p.nota && <span className="text-suave"> ({p.nota})</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </Linha>
              )}
              {a.condicao === "seminovo" && a.face_id_ok !== null && (
                <Linha rotulo="Face ID">
                  {a.face_id_ok ? "Funcionando" : "Não funciona"}
                  {!a.face_id_ok && a.face_id_detalhe && <span className="mt-1 block text-suave">{a.face_id_detalhe}</span>}
                </Linha>
              )}
              {a.versao && <Linha rotulo="Versão">{ROTULO_VERSAO[a.versao]}</Linha>}
              {a.chip && (
                <Linha rotulo="Chip" destaque={a.chip === "so_esim"}>
                  {ROTULO_CHIP[a.chip]}
                </Linha>
              )}
              <Linha rotulo="Acompanha">{a.acompanha.length ? a.acompanha.map((x) => ROTULO_ACOMPANHA[x]).join(", ") : "Só o aparelho"}</Linha>
              {garantia && <Linha rotulo="Garantia">{garantia}</Linha>}
            </dl>
          </section>
        </div>
      </div>

      {!vendido && (
        <section aria-labelledby="perguntas" className="mt-14 max-w-2xl border-t border-linha pt-10" data-perguntas>
          <h2 id="perguntas" className="text-[20px] font-semibold tracking-[-0.01em]">
            Perguntas frequentes
          </h2>
          <div className="mt-4 divide-y divide-linha">
            {perguntasFrequentes(a, config, maior).map((q) => (
              <details key={q.pergunta} className="group">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
                  {q.pergunta}
                  <span aria-hidden="true" className="text-suave transition-transform group-open:rotate-180">
                    ▾
                  </span>
                </summary>
                <p className="whitespace-pre-line pb-4 text-[14.5px] leading-relaxed text-suave">{q.resposta}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      {outros.length > 0 && (
        <section aria-labelledby="outros" className="mt-14 border-t border-linha pt-10">
          <h2 id="outros" className="text-[20px] font-semibold tracking-[-0.01em]">
            {vendido ? "Disponíveis agora" : "Outros aparelhos disponíveis"}
          </h2>
          <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-5 lg:grid-cols-4">
            {outros.map((o) => (
              <li key={o.id}>
                <CartaoAparelho aparelho={o} taxasBp={config.taxas_bp} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {!vendido && (
        <div className="sticky bottom-0 z-30 -mx-5 mt-10 border-t border-linha bg-creme/95 backdrop-blur lg:hidden">
          <div className="flex items-center gap-4 px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            {a.preco_centavos && (
              <div className="min-w-0">
                <p className="text-[17px] font-semibold leading-tight text-terracota">
                  {antes !== null && <span className="mr-1.5 text-[13px] font-normal text-suave line-through">{formatarReaisCurto(antes)}</span>}
                  {formatarReaisCurto(a.preco_centavos)}
                </p>
                {maior && (
                  <p className="truncate text-[12px] text-suave">
                    ou {maior.vezes}x de {formatarReaisCurto(maior.parcela)}
                  </p>
                )}
              </div>
            )}
            <BotaoWhatsapp href={link} aparelhoId={idEvento} canal={canal} className="flex-1">
              {textoBotao}
            </BotaoWhatsapp>
          </div>
        </div>
      )}
    </article>
  );
}
