import { Link as RouterLink } from "react-router-dom";
import Link from "../../nav";
import { linkContato, linkInstagram } from "../../lib/contato";
import type { Configuracoes } from "../../lib/tipos";
import { formatarWhatsapp, MENSAGEM_GERAL } from "../../lib/whatsapp";
import { Marca } from "../Marca";

export function Rodape({ config }: { config: Configuracoes }) {
  const vendedor = [
    config.vendedor_nome,
    config.vendedor_documento,
    config.vendedor_endereco,
    config.vendedor_email,
  ].filter((x): x is string => Boolean(x?.trim()));

  const ano = new Intl.DateTimeFormat("pt-BR", { year: "numeric", timeZone: "America/Fortaleza" }).format(new Date());
  const titulo = "mb-3 text-[11.5px] font-medium uppercase tracking-[0.14em] text-suave";
  const link = "text-[14.5px] hover:underline underline-offset-4";

  return (
    <footer className="mt-auto border-t border-linha bg-vitrine/60">
      <div className="mx-auto max-w-6xl px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-10 sm:pt-12">
        <div className="grid gap-9 sm:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <Marca pequena />
            <p className="mt-3 max-w-xs text-[14px] leading-relaxed text-suave">
              iPhones seminovos e lacrados em Imperatriz-MA. Atendimento premium e entrega rápida.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-9 sm:contents">
            <nav aria-label="Loja">
              <p className={titulo}>Loja</p>
              <ul className="space-y-2.5">
                <li>
                  <Link href="/" className={link}>
                    Aparelhos
                  </Link>
                </li>
                <li>
                  <Link href="/como-comprar" className={link}>
                    Como comprar
                  </Link>
                </li>
                {config.texto_garantia_trocas?.trim() && (
                  <li>
                    <Link href="/garantia-e-trocas" className={link}>
                      Garantia e trocas
                    </Link>
                  </li>
                )}
                <li>
                  <Link href="/privacidade" className={link}>
                    Privacidade
                  </Link>
                </li>
              </ul>
            </nav>
            <nav aria-label="Contato">
              <p className={titulo}>Contato</p>
              <ul className="space-y-2.5">
                <li>
                  <a href={linkInstagram(config)} target="_blank" rel="noopener noreferrer" className={link}>
                    Instagram @{config.instagram || "phoneitz_"}
                  </a>
                </li>
                {config.whatsapp && (
                  <li>
                    <a href={linkContato(config, MENSAGEM_GERAL)} target="_blank" rel="noopener noreferrer" className={link}>
                      WhatsApp <span className="whitespace-nowrap">{formatarWhatsapp(config.whatsapp)}</span>
                    </a>
                  </li>
                )}
              </ul>
            </nav>
          </div>
        </div>
        <div className="mt-10 border-t border-linha pt-5 text-[12.5px] leading-relaxed text-suave">
          <p>Pagamento no Pix ou no cartão de crédito. Preço e disponibilidade podem mudar: confirme na conversa antes de fechar.</p>
          <p className="mt-1">© {ano} PhoneItz · Imperatriz, Maranhão</p>
          {vendedor.length > 0 && <p className="mt-1">{vendedor.join(" · ")}</p>}
          {/* Pedido do Pedro (23/12/2026). O painel só abre com login: o cliente não vê nada sem e-mail e senha. */}
          <p className="mt-3">
            <RouterLink to="/login" className="underline decoration-linha-forte underline-offset-4 hover:text-grafite">
              Painel admin · somente com login
            </RouterLink>
          </p>

        </div>
      </div>
    </footer>
  );
}
