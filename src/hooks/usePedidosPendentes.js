// src/hooks/usePedidosPendentes.js — quantos pedidos de permissao esperam o
// dono (badge da trilha e do menu). So busca para quem aprova; relê a cada
// minuto com a aba visivel e na hora em que a aba Pedidos decide um.
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { EVENTO_PEDIDOS } from '../api/acesso';

const INTERVALO_MS = 60000;

export function usePedidosPendentes(ativo) {
  const [n, setN] = useState(0);

  useEffect(() => {
    if (!ativo) return undefined;
    let vivo = true;
    const buscar = () => {
      if (document.visibilityState === 'hidden') return;
      api.get('/api/permissoes/pedidos?status=pendente')
        .then((r) => { if (vivo) setN(Array.isArray(r?.pedidos) ? r.pedidos.length : 0); })
        .catch(() => { /* badge some, a tela mostra o erro */ });
    };
    buscar();
    const t = setInterval(buscar, INTERVALO_MS);
    window.addEventListener(EVENTO_PEDIDOS, buscar);
    return () => {
      vivo = false;
      clearInterval(t);
      window.removeEventListener(EVENTO_PEDIDOS, buscar);
    };
  }, [ativo]);

  return ativo ? n : 0;
}
