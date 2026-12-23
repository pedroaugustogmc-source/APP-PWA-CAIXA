/** Símbolo + nome da loja, igual ao do site (mesma imagem, mesma letra). */
export function Marca({ tamanho = 'normal' }: { tamanho?: 'normal' | 'grande' }) {
  const altura = tamanho === 'grande' ? 40 : 28
  return (
    <span className="inline-flex items-center gap-2.5 text-grafite">
      <img src="/marca/simbolo.png" width={Math.round((altura * 423) / 702)} height={altura} alt="" className="block" />
      <span className={`font-medium tracking-[-0.01em] ${tamanho === 'grande' ? 'text-[26px]' : 'text-[19px]'}`}>PhoneItz</span>
    </span>
  )
}
