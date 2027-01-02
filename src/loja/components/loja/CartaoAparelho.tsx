import { Fragment } from "react";
import Link from "../../nav";
import { nomeAparelho, ordenarFotos, precoAntigo, rotuloCapacidade, semPecaTrocada, corVisivel } from "../../lib/aparelho";
import { formatarReaisCurto, maiorParcelamento } from "../../lib/dinheiro";
import type { AparelhoCompleto } from "../../lib/tipos";
import { videoDoAparelho } from "../../lib/video";
import { IconePlay } from "../icones";
import { FaixaVendido } from "./FaixaVendido";
import { FotosCartao } from "./FotosCartao";

/** Linha pequena em caixa alta, discreta: "Seminovo · Peças originais". */
export function Sobretitulo({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`text-[11px] font-medium uppercase tracking-[0.14em] text-suave ${className}`}>{children}</p>;
}

export function rotulosCondicao(a: Pick<AparelhoCompleto, "condicao" | "versao" | "pecas" | "estado">, completo = true): string[] {
  const r = [a.condicao === "lacrado" ? "Lacrado" : a.estado === "impecavel" ? "Semizero" : "Seminovo"];
  if (a.versao === "importado") r.push("Importado");
  if (completo && a.condicao === "seminovo" && semPecaTrocada(a)) r.push("Peças originais");
  return r;
}

export function CartaoAparelho({ aparelho: a, taxasBp, prioridade = false }: { aparelho: AparelhoCompleto; taxasBp: (number | null)[]; prioridade?: boolean }) {
  const vendido = a.status === "vendido";
  const parcela = vendido ? null : maiorParcelamento(a.preco_centavos, taxasBp);
  const antes = precoAntigo(a);
  const nome = nomeAparelho(a, a.modelo);
  const detalhes = [
    rotuloCapacidade(a.capacidade_gb),
    corVisivel(a.cor),
    a.condicao === "seminovo" && a.bateria_saude !== null ? `Bateria ${a.bateria_saude}%` : null,
  ].filter(Boolean);

  return (
    <Link href={`/aparelho/${a.slug}`} className="group block">
      <div className="relative overflow-hidden rounded-[22px]">
        <FotosCartao fotos={ordenarFotos(a.fotos)} alt={nome} prioridade={prioridade} apagado={vendido} />
        {vendido && <FaixaVendido />}
        {a.status === "rascunho" && (
          <span className="absolute right-3 top-3 rounded-full bg-grafite/90 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-creme">
            Rascunho
          </span>
        )}
        {!vendido && videoDoAparelho(a) && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-papel/95 py-1 pl-2 pr-2.5 text-[11px] font-medium uppercase tracking-[0.12em] text-grafite">
            <IconePlay className="size-[11px]" />
            Vídeo
          </span>
        )}
      </div>
      <div className="px-0.5 pt-3.5">
        <Sobretitulo>{rotulosCondicao(a, false).join(" · ")}</Sobretitulo>
        <h3 className="mt-1.5 text-[16px] font-medium leading-snug tracking-[-0.01em]">{a.modelo.nome}</h3>
        <p className="mt-0.5 text-[13px] leading-snug text-suave">
          {detalhes.map((d, i) => (
            <Fragment key={i}>
              {i > 0 && " · "}
              <span className="whitespace-nowrap">{d}</span>
            </Fragment>
          ))}
        </p>
        {!vendido && !a.preco_centavos && <p className="mt-2 text-[14px] text-suave" data-preco-consulta>Preço sob consulta</p>}
        {!vendido && a.preco_centavos && (
          <div className="mt-3">
            {antes !== null && (
              <p className="text-[12.5px] text-suave">
                <span className="sr-only">Antes </span>
                <span className="line-through">{formatarReaisCurto(antes)}</span>
              </p>
            )}
            <p className="text-[17px] font-medium tracking-[-0.01em] text-terracota">
              {antes !== null && <span className="sr-only">agora </span>}
              {formatarReaisCurto(a.preco_centavos)}
            </p>
            {parcela && (
              <p className="mt-0.5 text-[12.5px] text-suave">
                ou {parcela.vezes}x de {formatarReaisCurto(parcela.parcela)}
              </p>
            )}
          </div>
        )}
      </div>
    </Link>
  );
}
