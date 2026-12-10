// src/hooks/useFilaOcorrencias.js — lista de ocorrencias paginada no servidor (fatia E1).
//
// Serve a fila (/painel/atendimento) e a aba Atendimento da ficha (com
// `contrato`). Filtro novo recomeca do zero; "Carregar mais" manda o `proximo`
// de volta como `cursor`. Resposta de um filtro que ja saiu da tela e
// descartada (o numero do pedido nao bate mais) — trocar filtro rapido nunca
// mostra a lista de antes.
//
// O SSE `ocorrencias` (toda escrita do backend avisa) relê a PRIMEIRA pagina
// com 30 s de espera (plano ocorrencias-e-os, secao 10: orcamento do
// Firestore) e junta o que ja estava carregado abaixo dela: quem rolou ate a
// pagina 3 nao volta ao topo.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { juntarOcorrencias, juntarReleitura, trocarOcorrencia, urlFila } from '../utils/atendimento';
import { useAoMudarRecurso } from './useSSEData';

export const ESPERA_SSE_MS = 30000;
const INICIAL = { itens: [], proximo: null, carregando: true, maisCarregando: false, erro: null, erroMais: null };

export function useFilaOcorrencias(consulta, { ativo = true, esperaSseMs = ESPERA_SSE_MS } = {}) {
  const chave = JSON.stringify(consulta || {});
  const [estado, setEstado] = useState(INICIAL);
  const [rodada, setRodada] = useState(0);
  const pedido = useRef(0);
  const chaveLida = useRef(null);

  useEffect(() => {
    if (!ativo) return;
    const meu = ++pedido.current;
    // Filtro novo: do zero. Releitura do mesmo filtro (SSE, "Tentar de novo"):
    // a lista atual fica na tela ate a nova chegar.
    const releitura = chaveLida.current === chave;
    chaveLida.current = chave;
    setEstado((e) => (releitura ? { ...e, maisCarregando: false } : INICIAL));
    api.get(urlFila(JSON.parse(chave)))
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
  useAoMudarRecurso('ocorrencias', recarregar, { debounceMs: esperaSseMs, maxEsperaMs: esperaSseMs, ativo });

  const { proximo, maisCarregando, carregando } = estado;
  const carregarMais = useCallback(() => {
    if (!proximo || maisCarregando || carregando) return;
    const meu = pedido.current;
    setEstado((x) => ({ ...x, maisCarregando: true, erroMais: null }));
    api.get(urlFila({ ...JSON.parse(chave), cursor: proximo }))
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
  const trocar = useCallback((oc) => {
    setEstado((e) => ({ ...e, itens: trocarOcorrencia(e.itens, oc) }));
  }, []);

  return { ...estado, carregarMais, recarregar, trocar };
}
