/**
 * Página de texto simples (escrito pelo Pedro no painel). Parágrafos separados por linha em branco.
 * Com `passos`, cada parágrafo de duas ou mais linhas vira um passo numerado:
 * a primeira linha é o título, o resto é a explicação.
 */
export function PaginaTexto({ titulo, texto, passos = false }: { titulo: string; texto: string; passos?: boolean }) {
  const paragrafos = texto
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (passos) {
    const etapas = paragrafos.filter((p) => p.includes("\n"));
    const soltos = paragrafos.filter((p) => !p.includes("\n"));
    if (etapas.length > 0) {
      return (
        <article className="mx-auto max-w-2xl px-5 pb-16 pt-6">
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">{titulo}</h1>
          <ol className="mt-7 space-y-6">
            {etapas.map((p, i) => {
              const [cabeca, ...resto] = p.split("\n");
              return (
                <li key={i} className="flex gap-4">
                  <span aria-hidden className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-grafite text-[13px] font-semibold tabular-nums text-creme">
                    {i + 1}
                  </span>
                  <div>
                    <h2 className="text-[16.5px] font-semibold leading-snug">{(cabeca ?? "").trim()}</h2>
                    <p className="mt-1 whitespace-pre-line text-[15.5px] leading-relaxed text-suave">{resto.join("\n").trim()}</p>
                  </div>
                </li>
              );
            })}
          </ol>
          {soltos.length > 0 && (
            <div className="mt-8 space-y-4 border-t border-linha pt-6 text-[15.5px] leading-relaxed">
              {soltos.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          )}
        </article>
      );
    }
  }

  return (
    <article className="mx-auto max-w-2xl px-5 pb-16 pt-6">
      <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">{titulo}</h1>
      <div className="mt-6 space-y-4 text-[15.5px] leading-relaxed">
        {paragrafos.map((p, i) => (
          <p key={i} className="whitespace-pre-line">
            {p}
          </p>
        ))}
      </div>
    </article>
  );
}
