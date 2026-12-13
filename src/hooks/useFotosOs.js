// src/hooks/useFotosOs.js — fotos da OS (fatia E3): a fila de envio do aparelho
// e a lista do servidor.
//
// UMA fila para o painel inteiro (guardado de modulo): a foto tirada no cartao
// da Minhas OS continua na fila se a pessoa abrir a gaveta, fechar a folha ou
// trocar de tela. A rede voltar (`online`) tenta de novo o que esta esperando.
// A lista do servidor (`GET /fotos`) traz URL assinada de 5 min: relida depois
// de enviar/remover, pelo SSE `os`, e no "Recarregar" quando uma imagem falha.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { useAoMudarRecurso } from './useSSEData';
import { comprimirFoto, corpoFoto, criarFilaFotos, ErroFoto } from '../utils/fotosOs';

const TIMEOUT_FOTO_MS = 60000;
const ESPERA_SSE_MS = 10000;
export const urlFotos = (osId) => `/api/atendimento/os/${encodeURIComponent(osId)}/fotos`;

let fila = null;
let pararOnline = null;
function aFila() {
  if (!fila) {
    fila = criarFilaFotos({
      enviar: (item) => api.post(urlFotos(item.osId), corpoFoto(item), TIMEOUT_FOTO_MS, { silenciarPermissao: true }),
    });
  }
  if (!pararOnline && typeof window !== 'undefined') {
    const voltou = () => { fila?.tentarTodas(); };
    window.addEventListener('online', voltou);
    pararOnline = () => { window.removeEventListener('online', voltou); pararOnline = null; };
  }
  return fila;
}

/** Limpa a fila de fotos de uma OS (ex.: concluida com sucesso). */
export function limparFilaFotosOs(osId) {
  if (!osId) return;
  aFila().limparOs(osId);
}

/** So para teste: esquece a fila (e o ouvinte de rede). */
export function esquecerFilaFotos() {
  fila = null;
  if (pararOnline) pararOnline();
}

/**
 * Fila de UMA OS. `onEnviada(resposta)` recebe { foto, os } do servidor (a
 * tela troca a OS — `fotos_por_item` mudou — e relê a lista).
 * `adicionar(arquivo, itemId)` comprime e poe na fila; devolve a frase do
 * erro de compressao (ou null).
 */
export function useFilaFotos(osId, { onEnviada } = {}) {
  const [, setVersao] = useState(0);
  const [preparando, setPreparando] = useState(0);
  const aoEnviar = useRef(onEnviada);
  useEffect(() => { aoEnviar.current = onEnviada; }, [onEnviada]);
  useEffect(() => {
    if (!osId) return undefined;
    const f = aFila();
    return f.assinar((ev) => {
      if (ev.tipo === 'mudou') setVersao((n) => n + 1);
      if (ev.tipo === 'enviada' && ev.item?.osId === String(osId)) aoEnviar.current?.(ev.resposta);
    });
  }, [osId]);

  const adicionar = useCallback(async (arquivo, itemId = null) => {
    setPreparando((n) => n + 1);
    try {
      const c = await comprimirFoto(arquivo);
      aFila().adicionar({ osId, itemId, nomeArquivo: arquivo?.name ? String(arquivo.name).replace(/\.[^.]+$/, '.jpg') : '', base64: c.base64, tamanho: c.tamanho });
      return null;
    } catch (e) {
      return e instanceof ErroFoto ? e.message : 'Não consegui preparar a foto. Tire outra.';
    } finally {
      setPreparando((n) => n - 1);
    }
  }, [osId]);

  const f = osId ? aFila() : null;
  return {
    itens: f ? f.doOs(osId) : [],
    soNaMemoria: f ? f.soNaMemoria() : false,
    preparando: preparando > 0,
    adicionar,
    tentar: (id) => aFila().tentar(id),
    tentarTodas: () => (osId ? aFila().tentarTodas(osId) : Promise.resolve()),
    pendentesAgora: () => (osId ? aFila().doOs(osId).filter((x) => x.estado !== 'recusada').length : 0),
    descartar: (id) => aFila().descartar(id),
    limparRecusadas: (ids) => (osId ? aFila().limparRecusadas(osId, ids) : undefined),
  };
}

/** Fotos gravadas: { fotos, limite, armazenamento_disponivel } | erro. `ativo` = so busca quando vai mostrar. */
export function useFotosOs(osId, ativo) {
  const [lido, setLido] = useState({ id: null, dados: null, erro: null });
  const [rodada, setRodada] = useState(0);
  useEffect(() => {
    if (!osId || !ativo) return undefined;
    let vivo = true;
    api.get(urlFotos(osId))
      .then((r) => { if (vivo) setLido({ id: osId, dados: r, erro: null }); })
      .catch((e) => { if (vivo) setLido((a) => ({ id: osId, dados: a.id === osId ? a.dados : null, erro: e })); });
    return () => { vivo = false; };
  }, [osId, ativo, rodada]);
  const reler = useCallback(() => setRodada((n) => n + 1), []);
  useAoMudarRecurso('os', reler, { debounceMs: ESPERA_SSE_MS, ativo: Boolean(osId && ativo) });
  const valido = lido.id === osId;
  return { dados: valido ? lido.dados : null, erro: valido ? lido.erro : null, carregando: Boolean(ativo) && !valido, reler };
}
