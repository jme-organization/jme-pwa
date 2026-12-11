// src/hooks/useOs.js — uma OS + linha do tempo (gaveta), e as pessoas que
// podem entrar na equipe.
//
// Resposta de outra OS (troca rapida de `?os=`) e descartada. O SSE `os` relê
// com 10 s de espera. `trocar(os)` poe na tela a versao que uma escrita (ou o
// 409 `versao`, que devolve a OS atual) trouxe, sem esperar a releitura.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAoMudarRecurso } from './useSSEData';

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
 * Quem pode entrar na equipe: `GET /api/atendimento/os/tecnicos?pop=` (so
 * `os.despachar`; o servidor ja filtra quem executa OS e ve o POP — a mesma
 * regra do 409 `equipe_sem_acesso`). `pop` = id ou nome do POP da OS (ou o
 * do seletor do topo); vazio/"Todos" = os POPs de quem pede.
 *   lista  — a resposta;
 *   null   — backend antigo sem a rota (404 que nao e `os_desligada`): quem
 *            chama usa os tecnicos que a tela ja conhece (`tecnicosConhecidos`);
 *   []     — outro erro (a tela mostra so a equipe gravada).
 */
export function usePessoasOs(ativo, pop = '') {
  const alvo = pop && pop !== 'Todos' ? String(pop) : '';
  const [lido, setLido] = useState({ chave: null, pessoas: null });
  const chave = ativo ? `p|${alvo}` : null;
  useEffect(() => {
    if (!chave) return undefined;
    let vivo = true;
    const url = `/api/atendimento/os/tecnicos${alvo ? `?pop=${encodeURIComponent(alvo)}` : ''}`;
    api.get(url)
      .then((r) => {
        if (!vivo) return;
        const lista = (Array.isArray(r?.tecnicos) ? r.tecnicos : [])
          .filter((t) => t && t.id)
          .map((t) => ({ id: String(t.id), nome: t.nome || String(t.id) }))
          .sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
        setLido({ chave, pessoas: lista });
      })
      .catch((e) => {
        if (!vivo) return;
        const antigo = e?.status === 404 && e?.corpo?.codigo !== 'os_desligada';
        setLido({ chave, pessoas: antigo ? null : [] });
      });
    return () => { vivo = false; };
  }, [chave, alvo]);
  return chave && lido.chave === chave ? lido.pessoas : null;
}
