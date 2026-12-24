import { useState } from "react";
import { formatarReais, type Parcela } from "../../lib/dinheiro";

/** O cliente escolhe em quantas vezes e vê a parcela e o total no cartão, na hora. */
export function SimuladorParcelas({ parcelas }: { parcelas: Parcela[] }) {
  const [vezes, setVezes] = useState(parcelas.at(-1)?.vezes ?? 1);
  const escolhida = parcelas.find((p) => p.vezes === vezes) ?? parcelas.at(-1)!;

  return (
    <section className="mt-5 rounded-[20px] border border-linha bg-papel p-5" aria-labelledby="simulador">
      <h2 id="simulador" className="text-[11.5px] font-medium uppercase tracking-[0.12em] text-suave">
        Simule no cartão de crédito
      </h2>

      <div className="mt-4 grid grid-cols-6 gap-1.5" role="radiogroup" aria-label="Número de parcelas">
        {parcelas.map((p) => {
          const ativo = p.vezes === escolhida.vezes;
          return (
            <button
              key={p.vezes}
              type="button"
              role="radio"
              aria-checked={ativo}
              onClick={() => setVezes(p.vezes)}
              className={`h-10 rounded-xl text-[14px] tabular-nums transition-colors ${
                ativo ? "bg-grafite font-medium text-creme" : "border border-linha text-grafite hover:border-linha-forte"
              }`}
            >
              {p.vezes}x
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex items-end justify-between gap-4 border-t border-linha pt-4" aria-live="polite">
        <div>
          <p className="text-[13px] text-suave">{escolhida.vezes === 1 ? "À vista no crédito" : `${escolhida.vezes} parcelas de`}</p>
          <p className="mt-0.5 text-[24px] font-medium tabular-nums tracking-[-0.02em]">{formatarReais(escolhida.parcela)}</p>
        </div>
        <div className="text-right">
          <p className="text-[13px] text-suave">Total no cartão</p>
          <p className="mt-0.5 text-[15px] tabular-nums">{formatarReais(escolhida.total)}</p>
        </div>
      </div>
      <p className="mt-3 text-[12.5px] leading-snug text-suave">No Pix, vale o preço à vista. No cartão, a taxa da maquininha já está incluída nas parcelas.</p>
    </section>
  );
}
