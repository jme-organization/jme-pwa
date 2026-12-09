// src/hooks/useLeitura.js — GET que pode nao acontecer.
//
// O useFetch sempre busca; aqui `url` null significa "nada a ler" (agrupamento
// desligado, ficha fechada). Resposta que chega depois de a url mudar e
// descartada, para a ficha de um cliente nunca aparecer com os dados de outro.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';

export function useLeitura(url, ms) {
  const [estado, setEstado] = useState({ url: null, data: null, error: null });
  const [rodada, setRodada] = useState(0);

  useEffect(() => {
    if (!url) return undefined;
    let vivo = true;
    api.get(url, ms)
      .then((data) => { if (vivo) setEstado({ url, data, error: null }); })
      .catch((e) => { if (vivo) setEstado({ url, data: null, error: e?.message || 'Erro na requisição' }); });
    return () => { vivo = false; };
  }, [url, ms, rodada]);

  const refetch = useCallback(() => {
    setEstado({ url: null, data: null, error: null });
    setRodada(r => r + 1);
  }, []);

  const daUrl = url && estado.url === url;
  return {
    data: daUrl ? estado.data : null,
    error: daUrl ? estado.error : null,
    loading: Boolean(url) && !daUrl,
    refetch,
  };
}
