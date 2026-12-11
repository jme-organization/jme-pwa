// src/hooks/useListaOs.js — lista de OS paginada no servidor (fatia E2).
//
// Mesmo desenho da fila de ocorrencias (useFilaOcorrencias): filtro novo
// recomeca do zero; "Carregar mais" manda o `proximo` como `cursor`; resposta
// de um filtro que ja saiu da tela e descartada (numero do pedido). O SSE
// (`recurso: 'os'`, que toda escrita de OS avisa) relê a PRIMEIRA pagina com
// 30 s de espera (orcamento do Firestore) e junta o que ja estava carregado
// abaixo dela. Atualiza pelo SSE, nunca por timer.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { juntarOcorrencias, juntarReleitura, trocarOcorrencia } from '../utils/atendimento';
import { urlListaOs } from '../utils/os';
import { useAoMudarRecurso } from './useSSEData';

export const ESPERA_SSE_OS_MS = 30000;
const INICIAL = { itens: [], proximo: null, carregando: true, maisCarregando: false, erro: null, erroMais: null };

export function useListaOs(consulta, { ativo = true, esperaSseMs = ESPERA_SSE_OS_MS } = {}) {
  const chave = JSON.stringify(consulta || {});
  const [estado, setEstado] = useState(INICIAL);
  const [rodada, setRodada] = useState(0);
  const pedido = useRef(0);
  const chaveLida = useRef(null);

  useEffect(() => {
    if (!ativo) return;
    const meu = ++pedido.current;
    const releitura = chaveLida.current === chave;
    chaveLida.current = chave;
    setEstado((e) => (releitura ? { ...e, maisCarregando: false } : INICIAL));
    api.get(urlListaOs(JSON.parse(chave)))
      .then((r) => {
        if (pedido.current !== meu) return;
        setEstado((e) => ({
          ...INICIAL,
          carregando: false,
          ...(releitura ? juntarReleitura(e, r) : { itens: Array.isArray(r?.itens) ? r.itens : [], proximo: r?.proximo || null }),
        }));
      })
      .catch((err) => {
        if (pedido.current !== meu) return;
        setEstado((e) => ({ ...e, carregando: false, maisCarregando: false, erro: err }));
      });
  }, [chave, ativo, rodada]);

  const recarregar = useCallback(() => setRodada((n) => n + 1), []);
  useAoMudarRecurso('os', recarregar, { debounceMs: esperaSseMs, maxEsperaMs: esperaSseMs, ativo });

  const { proximo, maisCarregando, carregando } = estado;
  const carregarMais = useCallback(() => {
    if (!proximo || maisCarregando || carregando) return;
    const meu = pedido.current;
    setEstado((x) => ({ ...x, maisCarregando: true, erroMais: null }));
    api.get(urlListaOs({ ...JSON.parse(chave), cursor: proximo }))
      .then((r) => {
        if (pedido.current !== meu) return;
        setEstado((x) => ({ ...x, maisCarregando: false, itens: juntarOcorrencias(x.itens, r?.itens), proximo: r?.proximo || null }));
      })
      .catch((err) => {
        if (pedido.current !== meu) return;
        setEstado((x) => ({ ...x, maisCarregando: false, erroMais: err }));
      });
  }, [chave, proximo, maisCarregando, carregando]);

  /** Troca um item pela versao que a escrita devolveu (sem esperar o SSE). */
  const trocar = useCallback((os) => {
    setEstado((e) => ({ ...e, itens: trocarOcorrencia(e.itens, os) }));
  }, []);

  return { ...estado, carregarMais, recarregar, trocar };
}
