// src/hooks/useListasNovoCliente.js — POPs, planos e listas de cobranca do wizard.
//
// Cada lista e lida uma vez e responde { estado, itens }:
//   'carregando' | 'ok' | 'sem_acesso' | 'erro' (rede/servidor).
// /api/planos e /api/bases aceitam financeiro.ver OU cliente.cadastrar (backend
// A3). Sem nenhuma das duas, nem pergunta: 'sem_acesso'. Um 403 mesmo assim
// (backend ainda sem a A3) tambem vira 'sem_acesso', com a frase na tela.
// `bases` so e lida quando `querBases` (o "Cobrar pelo painel" ligado).
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';

const INICIAL = { estado: 'carregando', itens: [] };

function useLista(url, extrair) {
  const [lido, setLido] = useState({ url: null, ...INICIAL });
  const [rodada, setRodada] = useState(0);

  useEffect(() => {
    if (!url) return undefined;
    let vivo = true;
    api.get(url)
      .then((r) => { if (vivo) setLido({ url, estado: 'ok', itens: extrair(r) }); })
      .catch((e) => { if (vivo) setLido({ url, estado: e?.status === 403 ? 'sem_acesso' : 'erro', itens: [] }); });
    return () => { vivo = false; };
  }, [url, extrair, rodada]);

  const tentar = useCallback(() => { setLido({ url: null, ...INICIAL }); setRodada((n) => n + 1); }, []);
  if (!url) return { estado: 'parado', itens: [], tentar };
  if (lido.url !== url) return { ...INICIAL, tentar };
  return { estado: lido.estado, itens: lido.itens, tentar };
}

const extrairPops = (r) => (Array.isArray(r?.pops) ? r.pops : []).filter((p) => p && p.id !== undefined && p.id !== null);
const extrairPlanos = (r) => (Array.isArray(r?.planos) ? r.planos : []);
const extrairBases = (r) => (Array.isArray(r) ? r : []).filter((b) => b && b.id !== undefined);

const SEM_ACESSO = { estado: 'sem_acesso', itens: [], tentar: () => {} };

export function useListasNovoCliente({ querBases = false, podeListasFinanceiras = true } = {}) {
  const pops = useLista('/api/gestao/pops', extrairPops);
  const planos = useLista(podeListasFinanceiras ? '/api/planos' : null, extrairPlanos);
  const bases = useLista(querBases && podeListasFinanceiras ? '/api/bases' : null, extrairBases);
  return {
    pops,
    planos: podeListasFinanceiras ? planos : SEM_ACESSO,
    bases: podeListasFinanceiras || !querBases ? bases : SEM_ACESSO,
  };
}
