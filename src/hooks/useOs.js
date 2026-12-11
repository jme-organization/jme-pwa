// src/hooks/useOs.js — uma OS + linha do tempo (gaveta), e as pessoas que
// podem entrar na equipe.
//
// Resposta de outra OS (troca rapida de `?os=`) e descartada. O SSE `os` relê
// com 10 s de espera. `trocar(os)` poe na tela a versao que uma escrita (ou o
// 409 `versao`, que devolve a OS atual) trouxe, sem esperar a releitura.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAoMudarRecurso } from './useSSEData';
import { tecnicosPossiveis } from '../utils/os';

const ESPERA_SSE_MS = 10000;

export function useOs(id) {
  const [lido, setLido] = useState({ id: null, dados: null, erro: null });
  const [rodada, setRodada] = useState(0);
  useEffect(() => {
    if (!id) return undefined;
    let vivo = true;
    api.get(`/api/atendimento/os/${encodeURIComponent(id)}`)
      .then((r) => { if (vivo) setLido({ id, dados: r, erro: null }); })
      .catch((e) => { if (vivo) setLido((a) => ({ id, dados: a.id === id ? a.dados : null, erro: e })); });
    return () => { vivo = false; };
  }, [id, rodada]);
  const reler = useCallback(() => setRodada((n) => n + 1), []);
  useAoMudarRecurso('os', reler, { debounceMs: ESPERA_SSE_MS, ativo: Boolean(id) });
  const trocar = useCallback((os) => {
    if (!os?.id) return;
    setLido((a) => (a.id === os.id && a.dados ? { ...a, dados: { ...a.dados, os: { ...a.dados.os, ...os } } } : a));
  }, []);
  const valido = lido.id === id;
  return { dados: valido ? lido.dados : null, erro: valido ? lido.erro : null, carregando: !valido, reler, trocar };
}

/**
 * Quem pode entrar na equipe: so quem le /api/usuarios (dono/administrador).
 * Sem isso a tela usa os tecnicos que ja aparecem nas OS (`tecnicosConhecidos`).
 */
export function usePessoasOs(ativo) {
  const [pessoas, setPessoas] = useState(null);
  useEffect(() => {
    if (!ativo) return undefined;
    let vivo = true;
    api.get('/api/usuarios')
      .then((r) => { if (vivo) setPessoas(tecnicosPossiveis(r?.usuarios)); })
      .catch(() => { if (vivo) setPessoas(null); });
    return () => { vivo = false; };
  }, [ativo]);
  return ativo ? pessoas : null;
}
