import { useState } from "react";
import Link from "../nav";
import { MARCA_SIMBOLO } from "../lib/marca";
import { useIdentidade } from "../../lib/identidadeVisual";

/** Logo da loja (a enviada pelo lojista, se houver) + nome. Logo larga, que já tem o nome, aparece sozinha. */
export function Marca({ href = "/", pequena = false }: { href?: string; pequena?: boolean }) {
  const identidade = useIdentidade();
  const [proporcao, setProporcao] = useState<number | null>(null);
  const altura = pequena ? 26 : 30;
  const nome = <span className={`font-medium tracking-[-0.01em] ${pequena ? "text-[17px]" : "text-[19px]"}`}>PhoneItz</span>;

  if (identidade?.logo) {
    const larga = proporcao !== null && proporcao >= 1.6;
    const alturaLogo = larga ? altura + 4 : altura;
    return (
      <Link href={href} className="inline-flex items-center gap-2.5" aria-label="PhoneItz, página inicial">
        <img
          src={identidade.logo}
          alt=""
          height={alturaLogo}
          style={{ height: alturaLogo, width: "auto", maxWidth: pequena ? 140 : 170 }}
          className="block object-contain"
          data-marca="logo-da-loja"
          onLoad={(e) => setProporcao(e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight))}
        />
        {!larga && nome}
      </Link>
    );
  }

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
      {nome}
    </Link>
  );
}
