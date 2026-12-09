// src/hooks/useQuedasAbertas.js — quem esta fora AGORA, de qualquer dia.
//
// Le /rede/quedas?abertas=1 (backend novo: abertas de qualquer dia, com
// `abertas: true`). Se a resposta nao trouxer `abertas: true` (backend antigo,
// que so manda o dia de hoje), le tambem hoje e ontem e junta so as sem
// `voltou_em` — senao a queda das 23h50 sumiria da tela a meia-noite.
// Atualiza junto com a leitura principal (5 em 5 min, aba visivel, e SSE).
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useSSEData } from './useSSEData';
import { AUTO_REFRESH_MS, URL_QUEDAS_ABERTAS, hojeBRT, juntarQuedasAbertas, quedasObsoletas, urlQuedas } from '../utils/rede';

const AO_VIVO = { intervaloMs: AUTO_REFRESH_MS, intervaloSoVisivel: true };
const DIA_MS = 24 * 60 * 60 * 1000;

export function useQuedasAbertas() {
  const principal = useSSEData(URL_QUEDAS_ABERTAS, null, AO_VIVO);
  const [antigo, setAntigo] = useState(null);
  const resposta = principal.data;
  const novo = resposta?.abertas === true;

  useEffect(() => {
    if (!resposta || novo) return undefined;
    let vivo = true;
    const agora = new Date();
    const hoje = hojeBRT(agora);
    const ontem = hojeBRT(new Date(agora.getTime() - DIA_MS));
    Promise.all([
      api.get(urlQuedas({ dia: hoje, por: 'pon' })).catch(() => null),
      api.get(urlQuedas({ dia: ontem, por: 'pon' })).catch(() => null),
    ]).then(([h, o]) => {
      // Ontem falhou: segue com hoje + a resposta principal (que e de hoje).
      if (vivo) setAntigo(juntarQuedasAbertas(resposta, h, o));
    });
    return () => { vivo = false; };
  }, [resposta, novo]);

  const data = novo ? resposta : (resposta ? antigo : null);
  return { data, obsoleto: quedasObsoletas(resposta), error: principal.error, refetch: principal.refetch };
}
