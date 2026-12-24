import { useEffect } from "react";
import { linkInstagram } from "../lib/contato";
import { formatarWhatsapp, linkWhatsapp } from "../lib/whatsapp";
import { useLoja } from "../contexto";
import { definirTitulo } from "./LojaLayout";

/** Mude esta data sempre que o texto mudar (a própria página promete isso). */
const ATUALIZADA_EM = "23 de dezembro de 2026";

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-linha pt-6">
      <h2 className="text-[18px] font-semibold tracking-[-0.01em]">{titulo}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

function Lista({ itens }: { itens: React.ReactNode[] }) {
  return (
    <ul className="space-y-2 pl-5 [list-style:disc] marker:text-suave">
      {itens.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

export function LojaPrivacidade() {
  const { config } = useLoja();
  useEffect(() => definirTitulo("Privacidade"), []);
  const instagram = config.instagram || "phoneitz_";
  const link = "font-medium underline underline-offset-4 hover:text-grafite";
  const responsavel = [config.vendedor_nome?.trim(), config.vendedor_documento?.trim()].filter(Boolean).join(", ");

  const contatos = (
    <>
      no Instagram{" "}
      <a href={linkInstagram(config)} target="_blank" rel="noopener noreferrer" className={link}>
        @{instagram}
      </a>
      {config.whatsapp && (
        <>
          , no WhatsApp{" "}
          <a href={linkWhatsapp(config.whatsapp, "Oi! Quero falar sobre os meus dados no site da PhoneItz.")} target="_blank" rel="noopener noreferrer" className={link}>
            {formatarWhatsapp(config.whatsapp)}
          </a>
        </>
      )}
      {config.vendedor_email?.trim() && (
        <>
          {" "}ou pelo e-mail{" "}
          <a href={`mailto:${config.vendedor_email.trim()}`} className={link}>
            {config.vendedor_email.trim()}
          </a>
        </>
      )}
    </>
  );

  return (
    <article className="mx-auto max-w-2xl px-5 pb-16 pt-6 text-[15.5px] leading-relaxed">
      <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">Privacidade</h1>
      <p className="mt-1.5 text-[14px] text-suave">Atualizada em {ATUALIZADA_EM}.</p>
      <p className="mt-5">
        Aqui está, sem letra miúda, o que este site guarda sobre você, para quê, por quanto tempo e como pedir para ver ou apagar.
      </p>

      <div className="mt-8 space-y-8">
        <Secao titulo="Quem cuida dos seus dados">
          <p>
            A PhoneItz, loja de iPhones de Imperatriz-MA{responsavel ? ` (${responsavel})` : ""}, é a responsável pelos dados deste site. Para
            qualquer assunto sobre eles, fale com a gente {contatos}.
          </p>
        </Secao>

        <Secao titulo="Para olhar os aparelhos">
          <p>
            Você não precisa se cadastrar nem informar nada. O site não tem anúncios, não usa cookies de rastreamento e não usa ferramentas de
            publicidade, como o Pixel da Meta ou o Google Analytics.
          </p>
        </Secao>

        <Secao titulo="Aviso de chegada">
          <p>
            Se você pedir para ser avisado quando um modelo chegar, guardamos o seu nome, o seu WhatsApp, o modelo e, se você escolher, a
            capacidade.
          </p>
          <Lista
            itens={[
              "Para quê: só para te chamar no WhatsApp quando chegar um aparelho que atenda o seu pedido.",
              "Por que podemos: porque você autoriza, marcando a caixa do formulário. Você pode retirar essa autorização quando quiser, e o pedido é apagado.",
              "Por quanto tempo: o pedido é apagado sozinho 90 dias depois de feito, ou antes, se você pedir.",
            ]}
          />
        </Secao>

        <Secao titulo="Contagem de visitas">
          <p>
            Para saber quais aparelhos interessam mais, o site conta quantas vezes cada aparelho foi aberto, quantas vezes o botão de contato foi
            tocado e de onde a visita veio (link da bio do Instagram, story, WhatsApp ou outro site). Cada contagem guarda só isso, mais a data e a
            hora: nada de nome, telefone, endereço de internet (IP) ou qualquer coisa que identifique você ou o seu celular.
          </p>
        </Secao>

        <Secao titulo="O que fica no seu navegador">
          <p>
            Durante a visita, o seu navegador guarda duas anotações: de onde você veio e quais aparelhos você já abriu, para a mesma visita não ser
            contada duas vezes. Elas ficam só no seu navegador e somem quando você fecha a aba. O site também guarda no aparelho uma cópia dos próprios arquivos (telas e ícones), para abrir mais rápido. Essa cópia não tem nada sobre você.
          </p>
        </Secao>

        <Secao titulo="Com quem os dados passam">
          <p>Seus dados não são vendidos, alugados nem usados para propaganda. Eles passam só por estes serviços, que fazem o site funcionar:</p>
          <Lista
            itens={[
              "Supabase: guarda o banco de dados do site, em servidores em São Paulo.",
              "Vercel: hospeda o site. Como os servidores dela ficam em vários países, dados técnicos de acesso (como o endereço de internet) podem passar por fora do Brasil, por pouco tempo, para segurança e funcionamento.",
              "WhatsApp e Instagram, da Meta: quando você toca num botão de contato, ou quando a gente te chama pelo aviso de chegada, a conversa acontece nesses aplicativos e segue as regras de privacidade deles.",
            ]}
          />
          <p>Fora isso, só passamos dados para uma autoridade se a lei obrigar.</p>
        </Secao>

        <Secao titulo="Segurança">
          <p>
            O site funciona com conexão protegida (HTTPS). Os pedidos de aviso só podem ser lidos pela equipe da loja, que entra no painel com e-mail
            e senha. O banco de dados recusa qualquer outra pessoa que tente ler esses dados.
          </p>
        </Secao>

        <Secao titulo="Seus direitos">
          <p>Pela Lei Geral de Proteção de Dados (LGPD), você pode, quando quiser e sem custo:</p>
          <Lista
            itens={[
              "confirmar se a gente tem algum dado seu;",
              "ver quais são esses dados;",
              "corrigir o que estiver errado;",
              "pedir para apagar;",
              "retirar a autorização do aviso de chegada;",
              "saber com quem os dados passaram;",
              "receber os seus dados para levar a outro serviço.",
            ]}
          />
          <p>
            Para qualquer um desses pedidos, fale com a gente {contatos}. Respondemos em até 15 dias. Antes de mostrar ou apagar dados, podemos
            pedir para você confirmar que o número é seu.
          </p>
          <p>
            Se achar que seus dados não foram bem cuidados, você também pode reclamar na Autoridade Nacional de Proteção de Dados (ANPD), em{" "}
            <a href="https://www.gov.br/anpd" target="_blank" rel="noopener noreferrer" className={link}>
              gov.br/anpd
            </a>
            .
          </p>
        </Secao>

        <Secao titulo="Mudanças nesta página">
          <p>Se alguma coisa mudar aqui, a data lá em cima muda junto.</p>
        </Secao>
      </div>
    </article>
  );
}
