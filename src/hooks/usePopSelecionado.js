// src/hooks/usePopSelecionado.js — POP escolhido no topo do Cockpit.
// Lembra a escolha no localStorage; valor desconhecido volta para "Todos".
import { useCallback, useState } from 'react';
import { normalizarPop } from '../utils/painel';

export const CHAVE_POP = 'jme_pop_selecionado';

function ler() {
  try { return normalizarPop(localStorage.getItem(CHAVE_POP)); } catch (_) { return normalizarPop(null); }
}

export function usePopSelecionado() {
  const [pop, setPopEstado] = useState(ler);

  const setPop = useCallback((novo) => {
    const valido = normalizarPop(novo);
    setPopEstado(valido);
    try { localStorage.setItem(CHAVE_POP, valido); } catch (_) { /* modo anonimo */ }
  }, []);

  return [pop, setPop];
}
