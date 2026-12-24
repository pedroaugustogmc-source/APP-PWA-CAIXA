// Regras de senha (sem acesso ao banco, para poder testar sozinha).

/** Regras de senha mostradas na tela; devolve o que falta (vazio = ok). */
export function faltaNaSenha(senha: string): string[] {
  const falta: string[] = []
  if (senha.length < 8) falta.push('8 caracteres ou mais')
  if (!/[a-zà-ú]/i.test(senha)) falta.push('uma letra')
  if (!/\d/.test(senha)) falta.push('um número')
  return falta
}
