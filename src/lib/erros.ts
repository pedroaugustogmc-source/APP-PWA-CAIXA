// RPCs deste app sinalizam falha esperada com `raise exception '<mensagem em
// pt-BR>'` dentro da função (ver supabase/migrations/0019, 0025, 0036) — o
// Postgres marca isso com o SQLSTATE genérico P0001, e é seguro mostrar essa
// mensagem direto pro usuário. Qualquer outro código (função não encontrada,
// permissão, timeout, erro de rede, etc.) é falha de infraestrutura — nunca
// deveria virar texto técnico na tela de quem usa a loja.
const FALLBACK = 'Não foi possível concluir a operação. Tente novamente em instantes.'

export function mensagemErroAmigavel(error: { message: string; code?: string } | null | undefined): string | null {
  if (!error) return null
  // Modo sem internet (semInternet.ts): gravar fica bloqueado até a internet voltar.
  if (error.code === 'PHONEITZ_SEM_INTERNET') return 'Sem internet. Nada foi salvo: tente de novo quando a internet voltar.'
  // Consignação (0052) e conferência de compra (0053): o banco manda "CONSIGNADO_...: texto" ou
  // "CONFERENCIA_...: texto"; na tela vai só o texto. (PUBLICAR_FALTANDO fica: a Loja lê esse prefixo.)
  if (error.code === 'P0001')
    return error.message.replace(/^(?:CONSIGNA(?:DO|CAO)|CONFERENCIA)_[A-Z_]+:\s*/, '').replace(/^(?:DEVOLUCAO|VENDA_DATA|VENDA_EXTRAS|FOTO_ENTREGA|ENTREGA|RESERVA_PRAZO|CUSTO_APARELHO):\s*/, '')
  // 23505/23514 são erro de dado (duplicado ou fora do formato esperado), não
  // falha transitória — "tente novamente" seria enganoso e a pessoa ficaria
  // tentando de novo sem nunca funcionar.
  if (error.code === '23505') return 'Já existe um registro com esse valor: confira se não é duplicado.'
  if (error.code === '23514') return 'Algum campo não está no formato esperado. Confira os dados e tente de novo.'
  // Coluna ou função que o banco ainda não tem: falta aplicar uma atualização do banco (migration).
  if (error.code === 'PGRST204' || error.code === '42703' || error.code === 'PGRST202' || error.code === '42883')
    return 'Essa função precisa de uma atualização do banco que ainda não foi aplicada. Nada foi salvo.'
  return FALLBACK
}

// Excluir um registro referenciado em outra tabela (ex.: aparelho que já
// entrou numa venda ou foi recebido como trade-in) é bloqueado pela
// foreign key, SQLSTATE 23503 — esperado e comum o bastante pra merecer
// mensagem própria, não o fallback genérico.
const FALLBACK_EXCLUSAO = 'Não foi possível excluir. Tente novamente em instantes.'

export function mensagemErroExclusao(error: { message: string; code?: string } | null | undefined): string | null {
  if (!error) return null
  if (error.code === 'PHONEITZ_SEM_INTERNET') return 'Sem internet. Nada foi excluído: tente de novo quando a internet voltar.'
  if (error.code === '23503') {
    return 'Não dá pra excluir: esse registro está vinculado a outro (uma venda, conta ou troca, por exemplo). Remova o vínculo primeiro.'
  }
  return FALLBACK_EXCLUSAO
}

// supabase-js nunca traduz os erros do Auth (GoTrue) — vêm sempre em inglês,
// direto da API. error.code é o identificador estável (ver
// https://supabase.com/docs/guides/auth/debugging/error-codes); a mensagem
// em si pode mudar entre versões, então nunca é usada pra decidir o texto.
const MENSAGENS_AUTH: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  email_not_confirmed: 'Confirme seu e-mail antes de entrar. Veja sua caixa de entrada.',
  user_already_exists: 'Já existe uma conta com esse e-mail. Tente entrar em vez de criar uma nova.',
  user_not_found: 'Não encontramos uma conta com esse e-mail.',
  weak_password: 'Senha muito fraca. Use 8 caracteres ou mais, com letra e número.',
  same_password: 'A nova senha precisa ser diferente da atual.',
  email_address_invalid: 'Esse e-mail não é válido.',
  email_exists: 'Já existe uma conta com esse e-mail. Tente entrar em vez de criar uma nova.',
  validation_failed: 'Confira os dados preenchidos e tente de novo.',
  over_request_rate_limit: 'Muitas tentativas seguidas. Aguarde um instante e tente de novo.',
  over_email_send_rate_limit: 'Muitas tentativas seguidas. Aguarde um instante e tente de novo.',
  signup_disabled: 'Criação de contas está temporariamente desativada.',
  provider_disabled: 'O login com Google ainda não foi ligado. Entre com e-mail e senha.',
  otp_expired: 'O link venceu. Peça outro em "Esqueci a senha".',
  mfa_verification_failed: 'Código errado ou vencido. Digite o que está aparecendo agora no app autenticador.',
  reauthentication_needed: 'Por segurança, saia e entre de novo antes de trocar a senha.',
}

const FALLBACK_AUTH = 'Não foi possível concluir. Verifique os dados e tente de novo.'

export function mensagemErroAuth(error: { message: string; code?: string } | null | undefined): string | null {
  if (!error) return null
  const traduzida = error.code ? MENSAGENS_AUTH[error.code] : undefined
  if (traduzida) return traduzida
  return FALLBACK_AUTH
}
