/** Bloco cinza que pisca de leve enquanto a página carrega (sem piscar para quem desativou animações). */
export function Bloco({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-xl bg-vitrine motion-reduce:animate-none ${className}`} />;
}

/** Texto só para leitor de tela, avisando que está carregando. */
export function Carregando() {
  return (
    <p role="status" className="sr-only">
      Carregando…
    </p>
  );
}
