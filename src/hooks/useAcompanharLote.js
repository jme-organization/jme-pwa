// src/hooks/useAcompanharLote.js — segue um reajuste em lote ate o fim (fatia A4).
//
// O aplicar responde 202 e o servidor roda contrato a contrato em segundo plano.
// Aqui se pergunta GET /api/cadastro/reajustes/:id de 3 em 3 s, SO com a aba
// visivel (mesma regra do job de rede), e para em: concluido, erro, parado (o
// servidor caiu no meio: a tela oferece "Retomar"), 404, ou 5 falhas seguidas.
// `recarregar()` volta a acompanhar (depois do "Retomar").
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { lerLote, PASSO_LOTE_MS } from '../utils/reajuste';

const MAX_FALHAS = 5;
const visivel = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

/** { lote, erro, recarregar } — lote = lerLote(...) ou null enquanto a primeira leitura nao chega. */
export function useAcompanharLote(loteId, passoMs = PASSO_LOTE_MS) {
  const [estado, setEstado] = useState({ id: null, lote: null, erro: null });
  const [rodada, setRodada] = useState(0);

  useEffect(() => {
    if (!loteId) return undefined;
    let vivo = true;
    let timer = null;
    let ocupado = false;
    let falhas = 0;

    const agendar = () => { if (vivo) timer = setTimeout(rodar, passoMs); };
    async function rodar() {
      timer = null;
      if (!vivo || !visivel()) return; // escondida: o visibilitychange retoma
      ocupado = true;
      try {
        const r = await api.get(`/api/cadastro/reajustes/${encodeURIComponent(loteId)}`);
        if (!vivo) return;
        falhas = 0;
        const lote = lerLote(r);
        // Revisao do PR #50: resposta sem lote nao e "carregando para sempre": vira erro de
        // rede, e a tela oferece "Conferir de novo".
        if (!lote) { setEstado((x) => ({ ...x, id: loteId, erro: 'rede' })); vivo = false; return; }
        setEstado({ id: loteId, lote, erro: null });
        if (lote.final || lote.parado) { vivo = false; return; }
      } catch (e) {
        if (!vivo) return;
        falhas += 1;
        if (e?.status === 404 || e?.status === 403 || falhas >= MAX_FALHAS) {
          setEstado((a) => ({ ...a, id: loteId, erro: e?.status === 404 ? 'nao_encontrado' : (e?.status === 403 ? 'sem_acesso' : 'rede') }));
          vivo = false;
          return;
        }
      } finally {
        ocupado = false;
      }
      agendar();
    }

    const aoMudarVisibilidade = () => { if (vivo && visivel() && !timer && !ocupado) rodar(); };
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    rodar();
    return () => {
      vivo = false;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', aoMudarVisibilidade);
    };
  }, [loteId, passoMs, rodada]);

  const recarregar = useCallback(() => setRodada((n) => n + 1), []);
  if (!loteId || estado.id !== loteId) return { lote: null, erro: null, recarregar };
  return { lote: estado.lote, erro: estado.erro, recarregar };
}
