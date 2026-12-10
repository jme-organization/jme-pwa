// src/hooks/useAtendimentoEstado.js — o atendimento novo (fatia E1) esta ligado?
//
// GET /api/atendimento/config devolve os cadastros (setores, tipos,
// classificacoes, origens, SLA). Ele e a porta:
//   'ligado'     — 200 (e ja traz o que os formularios precisam);
//   'desligado'  — 503 (ATENDIMENTO_V2_ENABLED desligado) ou 404 (backend
//                  antigo): tudo do atendimento novo some sem aviso e a
//                  conversa fica com o "Virar chamado" de antes;
//   'sem_acesso' — 403 (a config pede ocorrencia.ver OU ocorrencia.abrir);
//   'erro'       — rede/servidor: quem chama oferece "Tentar de novo".
//
// Uma leitura serve o menu, o Ctrl+K, a fila, a ficha e a conversa: guardada
// 60 s (o backend tambem guarda 60 s) e POR SESSAO (chave = token). Quem grava
// a config chama `esquecerConfigAtendimento()` para a proxima leitura vir nova.
import { useCallback, useEffect, useState } from 'react';
import { api, getToken } from '../api/client';

const VALIDADE_MS = 60 * 1000;
let memo = null; // { chave, quando, promessa }

function classificar(e) {
  const s = e?.status;
  if (s === 503 || s === 404) return 'desligado';
  if (s === 403) return 'sem_acesso';
  return 'erro';
}

export function lerConfigAtendimento({ agora = Date.now(), forcar = false } = {}) {
  const chave = getToken() || '';
  if (!forcar && memo && memo.chave === chave && agora - memo.quando < VALIDADE_MS) return memo.promessa;
  const promessa = api.get('/api/atendimento/config')
    .then((r) => (r && typeof r === 'object' && Array.isArray(r.tipos) ? { estado: 'ligado', config: r } : { estado: 'desligado', config: null }))
    .catch((e) => {
      const estado = classificar(e);
      if (estado === 'erro' && memo?.promessa === promessa) memo = null; // erro de rede nao fica guardado
      return { estado, config: null };
    });
  memo = { chave, quando: agora, promessa };
  return promessa;
}

/** Depois de gravar a config, ou em teste. */
export function esquecerConfigAtendimento() { memo = null; }

/**
 * { estado: 'carregando'|'ligado'|'desligado'|'sem_acesso'|'erro', config, tentar }.
 * `tentar()` le de novo sem o guardado (serve tambem de "recarregar" depois de gravar).
 * `ativo=false` nao le (backend antigo) e responde 'desligado'.
 */
export function useAtendimentoEstado(ativo = true) {
  const [leitura, setLeitura] = useState({ chave: null, estado: 'carregando', config: null });
  const [rodada, setRodada] = useState(0);
  const chave = ativo ? `${getToken() || ''}#${rodada}` : null;

  useEffect(() => {
    if (!chave) return undefined;
    let vivo = true;
    lerConfigAtendimento({ forcar: !chave.endsWith('#0') })
      .then((r) => { if (vivo) setLeitura({ chave, ...r }); });
    return () => { vivo = false; };
  }, [chave]);

  const tentar = useCallback(() => setRodada((n) => n + 1), []);
  if (!ativo) return { estado: 'desligado', config: null, tentar };
  if (leitura.chave !== chave) {
    // Releitura da mesma sessao: o que ja estava ligado fica ate a resposta nova
    // chegar (o formulario aberto nao some no meio). Outra sessao: carregando.
    const mesmaSessao = leitura.chave && leitura.chave.split('#')[0] === chave.split('#')[0];
    if (mesmaSessao && leitura.estado === 'ligado') return { estado: 'ligado', config: leitura.config, tentar };
    return { estado: 'carregando', config: null, tentar };
  }
  return { estado: leitura.estado, config: leitura.config, tentar };
}
