// src/hooks/useListaClientes.js — lista paginada de /api/gestao/clientes.
//
// Filtro novo recomeca do zero; "carregar mais" manda o `proximoCursor` de volta.
// Com busca/filtro o backend varre lotes com teto, entao uma pagina pode vir
// curta (ate vazia) e ainda ter cursor: a tela mostra "carregar mais" mesmo assim.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { juntarPaginas, urlLista } from '../utils/clientes';

// Busca com filtro varre ate 12 lotes de 100 no Firestore: 10s do cliente padrao e pouco.
export const TIMEOUT_LISTA_MS = 30000;

const INICIAL = { clientes: [], cursor: null, varridos: 0, carregando: true, maisCarregando: false, erro: null, chave: null };

export function useListaClientes({ pop, busca, status, cobrado, ativo = true }) {
  const chave = JSON.stringify({ pop, busca, status, cobrado });
  const [estado, setEstado] = useState(INICIAL);
  const [rodada, setRodada] = useState(0);
  const pedido = useRef(0);

  useEffect(() => {
    if (!ativo) return undefined;
    const meu = ++pedido.current;
    setEstado({ ...INICIAL, chave });
    api.get(urlLista({ pop, busca, status, cobrado }), TIMEOUT_LISTA_MS)
      .then((r) => {
        if (pedido.current !== meu) return;
        setEstado({
          ...INICIAL, chave, carregando: false,
          clientes: Array.isArray(r?.clientes) ? r.clientes : [],
          cursor: r?.proximoCursor || null,
          varridos: r?.varridos || 0,
        });
      })
      .catch((e) => {
        if (pedido.current !== meu) return;
        setEstado({ ...INICIAL, chave, carregando: false, erro: e?.message || 'Erro na requisição' });
      });
    return undefined;
    // a chave ja resume pop/busca/status/cobrado
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, ativo, rodada]);

  const carregarMais = useCallback(() => {
    if (!estado.cursor || estado.maisCarregando) return;
    const meu = pedido.current;
    setEstado(e => ({ ...e, maisCarregando: true, erro: null }));
    api.get(urlLista({ pop, busca, status, cobrado, cursor: estado.cursor }), TIMEOUT_LISTA_MS)
      .then((r) => {
        if (pedido.current !== meu) return;
        setEstado(e => ({
          ...e, maisCarregando: false,
          clientes: juntarPaginas(e.clientes, r?.clientes),
          cursor: r?.proximoCursor || null,
          varridos: e.varridos + (r?.varridos || 0),
        }));
      })
      .catch((err) => {
        if (pedido.current !== meu) return;
        setEstado(e => ({ ...e, maisCarregando: false, erro: err?.message || 'Erro na requisição' }));
      });
  }, [estado.cursor, estado.maisCarregando, pop, busca, status, cobrado]);

  const refazer = useCallback(() => setRodada(r => r + 1), []);

  return { ...estado, carregarMais, refazer };
}
