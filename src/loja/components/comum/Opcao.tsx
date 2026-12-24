/**
 * Opção em forma de botão arredondado. Por baixo é um rádio de verdade:
 * teclado (setas) e leitor de tela funcionam, e o valor vai junto no formulário.
 */
export function Opcao({
  name,
  value,
  marcado,
  aoEscolher,
  children,
  className = "",
}: {
  name: string;
  value: string;
  marcado: boolean;
  aoEscolher: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`group relative block cursor-pointer ${className}`}>
      <input type="radio" name={name} value={value} checked={marcado} onChange={aoEscolher} className="peer sr-only" />
      <span className="flex h-11 items-center justify-center whitespace-nowrap rounded-full border border-linha-forte bg-papel px-3.5 text-[14.5px] transition-colors group-hover:border-grafite peer-checked:border-grafite peer-checked:bg-grafite peer-checked:text-creme peer-focus-visible:ring-2 peer-focus-visible:ring-grafite peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-papel">
        {children}
      </span>
    </label>
  );
}

/** Pergunta com o título em cima e as opções embaixo. */
export function Etapa({ titulo, children, id, nota }: { titulo: string; children: React.ReactNode; id?: string; nota?: string }) {
  return (
    <fieldset id={id} className="min-w-0">
      <legend className="mb-2 text-[14px] font-medium">{titulo}</legend>
      {nota && <p className="-mt-1 mb-2 text-[13px] text-suave">{nota}</p>}
      {children}
    </fieldset>
  );
}
