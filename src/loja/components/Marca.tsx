import Link from "../nav";
import { MARCA_SIMBOLO } from "../lib/marca";

/** Símbolo + nome da loja. Usa o arquivo do logo quando ele estiver instalado. */
export function Marca({ href = "/", pequena = false }: { href?: string; pequena?: boolean }) {
  const altura = pequena ? 26 : 30;
  return (
    <Link href={href} className="inline-flex items-center gap-2.5" aria-label="PhoneItz, página inicial">
      {MARCA_SIMBOLO && (
        <img
          src={MARCA_SIMBOLO.src}
          width={Math.round((altura * MARCA_SIMBOLO.largura) / MARCA_SIMBOLO.altura)}
          height={altura}
          alt=""
          className="block"
        />
      )}
      <span className={`font-medium tracking-[-0.01em] ${pequena ? "text-[17px]" : "text-[19px]"}`}>PhoneItz</span>
    </Link>
  );
}
