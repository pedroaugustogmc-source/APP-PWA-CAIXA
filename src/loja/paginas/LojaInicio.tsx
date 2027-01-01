import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BotaoWhatsapp } from "../components/loja/BotaoWhatsapp";
import { CartaoAparelho } from "../components/loja/CartaoAparelho";
import { ContatoFlutuante } from "../components/loja/ContatoFlutuante";
import { Catalogo } from "../components/loja/Catalogo";
import { Rastreio } from "../components/loja/Rastreio";
import {
  IconeCartao,
  IconeEntrega,
  IconeSino,
  IconeTroca,
} from "../components/icones";
import { BotaoAviso } from "../components/loja/PedirAviso";
import { Bloco } from "../components/comum/Esqueleto";
import { linkContato } from "../lib/contato";
import { vendidosNas48h } from "../lib/extras";
import Link from "../nav";
import {
  buscarCatalogo,
  buscarVendidosRecentes,
  tirarVendidoDaLoja,
} from "../lib/dados";
import type { AparelhoCompleto } from "../lib/tipos";
import { MENSAGEM_GERAL, MENSAGEM_TROCA } from "../lib/whatsapp";
import { useLoja } from "../contexto";
import { definirTitulo } from "./LojaLayout";
import { INTERVALO_LOJA, useAtualizacaoAutomatica } from "../../lib/sincronia";

export function LojaInicio() {
  const { loja, config, previa, equipe } = useLoja();
  const [params] = useSearchParams();
  const aviso = params.get("aviso");
  const [aparelhos, setAparelhos] = useState<AparelhoCompleto[] | null>(null);
  const [vendidosRecentes, setVendidosRecentes] = useState<AparelhoCompleto[]>(
    [],
  );
  const [verTodosVendidos, setVerTodosVendidos] = useState(false);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    definirTitulo();
  }, []);

  useEffect(() => {
    if (!loja) return;
    let vivo = true;
    setErro(false);
    Promise.all([
      buscarCatalogo(loja, previa),
      buscarVendidosRecentes(loja).catch(() => []),
    ])
      .then(([lista, vendidos]) => {
        if (!vivo) return;
        setAparelhos(lista);
        setVendidosRecentes(vendidos);
      })
      .catch(() => vivo && setErro(true));
    return () => {
      vivo = false;
    };
  }, [loja, previa, tentativa]);

  // Sincronia ao vivo: o que muda no painel (preço, foto, vendido) aparece aqui sem recarregar.
  useAtualizacaoAutomatica(async () => {
    if (!loja) return;
    try {
      const [lista, vendidos] = await Promise.all([
        buscarCatalogo(loja, previa),
        buscarVendidosRecentes(loja).catch(() => null),
      ]);
      setAparelhos(lista);
      if (vendidos) setVendidosRecentes(vendidos);
    } catch {
      // sem internet por um instante: mantém o que já está na tela
    }
  }, INTERVALO_LOJA);

  const vendidos = config.mostrar_vendidos ? vendidosRecentes : [];
  const contato = { whatsapp: config.whatsapp, instagram: config.instagram };
  const canal = config.whatsapp ? "whatsapp" : "instagram";

  return (
    <>
      <Rastreio />
      {aviso === "indisponivel" && (
        <div className="mx-auto max-w-6xl px-5 pt-2" role="status">
          <p className="rounded-2xl border border-linha bg-papel px-4 py-3 text-[14.5px]">
            Esse aparelho não está mais no site. Veja abaixo os que estão
            disponíveis.
          </p>
        </div>
      )}
      <div className="mx-auto max-w-6xl px-5 pb-8 pt-6 sm:pb-12 sm:pt-12">
        <p className="text-[11.5px] font-medium uppercase tracking-[0.18em] text-suave">
          Imperatriz · Maranhão
        </p>
        <h1 className="mt-3 max-w-2xl text-[34px] font-medium leading-[1.06] tracking-[-0.035em] sm:text-[52px]">
          iPhones seminovos e lacrados
        </h1>
        <ul
          className="mt-6 grid max-w-xl grid-cols-3 divide-x divide-linha rounded-2xl border border-linha bg-papel"
          aria-label="Por que comprar aqui"
        >
          {[
            { icone: <IconeCartao />, linha1: "Até 12x", linha2: "no cartão" },
            { icone: <IconeTroca />, linha1: "Seu iPhone", linha2: "na troca" },
            { icone: <IconeEntrega />, linha1: "Entrega", linha2: "rápida" },
          ].map((item) => (
            <li
              key={item.linha1}
              className="flex flex-col gap-2 px-3.5 py-3.5 sm:flex-row sm:items-center sm:gap-3 sm:px-5"
            >
              <span className="text-terracota">{item.icone}</span>
              <span className="text-[13px] leading-tight sm:text-[14px]">
                <span className="block font-medium">{item.linha1}</span>
                <span className="block text-suave">{item.linha2}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {erro ? (
        <section className="mx-auto max-w-6xl px-5 py-10">
          <div className="rounded-3xl border border-linha bg-papel px-6 py-10 text-center">
            <h2 className="text-[20px] font-medium">
              Não carregou os aparelhos agora.
            </h2>
            <button
              type="button"
              onClick={() => setTentativa((t) => t + 1)}
              className="mt-5 inline-flex h-12 items-center rounded-full bg-grafite px-6 text-[15px] font-medium text-creme hover:bg-black"
            >
              Tentar de novo
            </button>
          </div>
        </section>
      ) : aparelhos === null ? (
        <div className="mx-auto max-w-6xl px-5" aria-busy="true">
          <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <li key={i}>
                <Bloco className="aspect-[4/5] rounded-[22px]" />
                <Bloco className="mt-3 h-5 w-4/5" />
                <Bloco className="mt-2 h-4 w-1/2" />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <Suspense fallback={<div className="min-h-[60vh]" aria-busy="true" />}>
          <Catalogo
            mostrarVendidos={config.mostrar_vendidos}
            aparelhos={aparelhos}
            taxasBp={config.taxas_bp}
            contato={contato}
            vendidos={vendidos}
            recentes={vendidosNas48h(vendidos, Date.now())}
            aoTirarVendido={
              equipe
                ? async (id) => {
                    await tirarVendidoDaLoja(id);
                    setVendidosRecentes((l) => l.filter((a) => a.id !== id));
                  }
                : undefined
            }
          />
        </Suspense>
      )}

      <section className="mx-auto max-w-6xl px-5 py-8" aria-labelledby="troca">
        <div className="flex flex-col gap-6 rounded-[28px] bg-vitrine px-6 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-10 sm:py-10">
          <div className="flex gap-4">
            <span className="mt-0.5 grid size-11 shrink-0 place-items-center rounded-full bg-papel">
              <IconeTroca />
            </span>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-suave">
                Troca
              </p>
              <h2
                id="troca"
                className="mt-1 text-[20px] font-medium tracking-[-0.015em]"
              >
                Aceitamos seu iPhone na troca
              </h2>
              <p className="mt-1 max-w-md text-[14.5px] leading-relaxed text-suave">
                Mande o modelo, a capacidade e a saúde da bateria do seu
                aparelho e a gente avalia.
              </p>
            </div>
          </div>
          <BotaoWhatsapp
            href={linkContato(contato, MENSAGEM_TROCA)}
            canal={canal}
            className="shrink-0"
          >
            Avaliar meu iPhone
          </BotaoWhatsapp>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-8" aria-labelledby="aviso">
        <div className="flex flex-col gap-6 rounded-[28px] border border-linha bg-papel px-6 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-10 sm:py-10">
          <div className="flex gap-4">
            <span className="mt-0.5 grid size-11 shrink-0 place-items-center rounded-full bg-vitrine">
              <IconeSino />
            </span>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-suave">
                Aviso de chegada
              </p>
              <h2
                id="aviso"
                className="mt-1 text-[20px] font-medium tracking-[-0.015em]"
              >
                Não achou o seu modelo?
              </h2>
              <p className="mt-1 max-w-md text-[14.5px] leading-relaxed text-suave">
                Diga qual iPhone você procura e deixe seu WhatsApp. Avisamos
                assim que chegar.
              </p>
            </div>
          </div>
          <BotaoAviso className="shrink-0">Me avise quando chegar</BotaoAviso>
        </div>
      </section>

      {aparelhos && aparelhos.length > 0 && (
        <nav aria-label="Por modelo" className="mx-auto max-w-6xl px-5 pb-8" data-por-modelo>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-suave">Por modelo</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {[...new Map(aparelhos.map((a) => [a.modelo.slug, a.modelo.nome])).entries()].map(([slug, nomeModelo]) => (
              <li key={slug}>
                <Link href={`/modelo/${slug}`} className="inline-flex h-9 items-center rounded-full border border-linha px-3.5 text-[13.5px] text-grafite hover:border-grafite">
                  {nomeModelo}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div className="mx-auto max-w-6xl px-5 pb-8">
        <Link href="/vender" className="inline-flex min-h-11 items-center text-[14.5px] text-grafite underline underline-offset-4">
          Quer vender o seu iPhone?
        </Link>
      </div>

      {/* Na aba "Vendidos" a lista já está lá em cima: não repetir aqui embaixo. */}
      {vendidos.length > 0 && params.get("cat") !== "vendidos" && (
        <section
          className="mx-auto max-w-6xl px-5 pb-12 pt-4"
          aria-labelledby="vendidos"
        >
          {/* Aparelhos vendidos ficam na loja (pedido do Pedro, 30/12/2026): prova de que a loja vende de verdade. */}
          <div className="mb-6 flex items-baseline justify-between gap-3">
            <h2
              id="vendidos"
              className="text-[22px] font-medium tracking-[-0.02em]"
            >
              Aparelhos vendidos
            </h2>
            <span
              className="text-[14px] text-[var(--loja-suave,#5f5d58)] tabular-nums"
              data-loja-vendidos-total
            >
              {vendidos.length} {vendidos.length === 1 ? "vendido" : "vendidos"}
            </span>
          </div>
          <ul
            className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4"
            data-loja-vendidos
          >
            {(verTodosVendidos ? vendidos : vendidos.slice(0, 8)).map((a) => (
              <li key={a.id}>
                <CartaoAparelho aparelho={a} taxasBp={config.taxas_bp} />
              </li>
            ))}
          </ul>
          {vendidos.length > 8 && (
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                onClick={() => setVerTodosVendidos(!verTodosVendidos)}
                className="inline-flex h-11 items-center rounded-full border border-current/20 px-5 text-[14px] font-medium"
                data-loja-vendidos-todos
              >
                {verTodosVendidos
                  ? "Mostrar menos"
                  : `Ver todos os ${vendidos.length} vendidos`}
              </button>
            </div>
          )}
        </section>
      )}
      {config.whatsapp && (
        <ContatoFlutuante href={linkContato(contato, MENSAGEM_GERAL)} />
      )}
    </>
  );
}
