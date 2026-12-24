import { useEffect } from "react";
import { guardarOrigem, registrarEvento } from "../../lib/eventos-navegador";

/** Guarda a origem da visita e, na página de um aparelho, conta a visita. */
export function Rastreio({ aparelhoId }: { aparelhoId?: string }) {
  useEffect(() => {
    guardarOrigem();
    if (aparelhoId) registrarEvento("visita", aparelhoId);
  }, [aparelhoId]);
  return null;
}
