// src/hooks/useAtendimentoEstado.js — o atendimento novo (fatia E1) esta ligado?
//
// GET /api/atendimento/config devolve os cadastros (setores, tipos,
// classificacoes, origens, SLA). Ele e a porta:
//   'ligado'     — 200 (e ja traz o que os formularios precisam);
//   'desligado'  — 503 (ATENDIMENTO_V2_ENABLED desligado), 404 (backend sem
//                  a rota) ou 403 `sem_permissao` sem permissao nomeada (backend
//                  com a porta de permissoes mas sem a rota: "rota sem linha na
//                  tabela = so acesso total"). Tudo do atendimento novo some sem
//                  aviso e a conversa fica com o "Virar chamado" de antes;
//   'sem_acesso' — 403 de uma rota que existe (falta ocorrencia.ver/abrir);
//   'erro'       — rede/servidor: tenta de novo sozinho (5 s, 10 s, 20 s... ate
//                  1 min), ao voltar o foco para a janela e quando o SSE
//                  reconecta — senao um tropeco na entrada escondia o menu a
//                  sessao inteira. Quem chama tambem oferece "Tentar de novo".
//
// Uma leitura serve o menu, o Ctrl+K, a fila, a ficha e a conversa: guardada
// 60 s (o backend tambem guarda 60 s) e POR SESSAO (chave = token). Quem grava
// a config chama `configAtendimentoMudou()`: o guardado sai e todo hook montado
// le de novo (uma leitura so, dividida).
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, getToken } from '../api/client';
import { aoReconectarSse } from './useSSEData';

const VALIDADE_MS = 60 * 1000;
export const ESPERA_INICIAL_MS = 5000;
export const ESPERA_MAX_MS = 60 * 1000;
let memo = null; // { chave, quando, promessa }
const ouvintes = new Set();

export function classificarErroConfig(e) {
  const s = e?.status;
  if (s === 503 || s === 404) return 'desligado';
  if (s === 403) return e?.corpo?.codigo === 'sem_permissao' && !e?.corpo?.permissao ? 'desligado' : 'sem_acesso';
  return 'erro';
}

/** Espera antes da tentativa `n` (1, 2, 3...) depois de um erro. */
export const esperaDaTentativa = (n) => Math.min(ESPERA_INICIAL_MS * 2 ** Math.max(0, n - 1), ESPERA_MAX_MS);

export function lerConfigAtendimento({ agora = Date.now(), forcar = false } = {}) {
  const chave = getToken() || '';
  if (!forcar && memo && memo.chave === chave && agora - memo.quando < VALIDADE_MS) return memo.promessa;
  const promessa = api.get('/api/atendimento/config')
    .then((r) => (r && typeof r === 'object' && Array.isArray(r.tipos) ? { estado: 'ligado', config: r } : { estado: 'desligado', config: null }))
    .catch((e) => {
      const estado = classificarErroConfig(e);
      if (estado === 'erro' && memo?.promessa === promessa) memo = null; // erro de rede nao fica guardado
      return { estado, config: null };
    });
  memo = { chave, quando: agora, promessa };
  return promessa;
}

/** So para teste (nao avisa ninguem). */
export function esquecerConfigAtendimento() { memo = null; }

/** Depois de gravar a config: tira o guardado e faz todo hook montado reler. */
export function configAtendimentoMudou() {
  memo = null;
  ouvintes.forEach((cb) => { try { cb(); } catch { /* um ouvinte nao derruba os outros */ } });
}

/**
 * { estado: 'carregando'|'ligado'|'desligado'|'sem_acesso'|'erro', config, tentar }.
 * `tentar()` le de novo sem o guardado.
 * `ativo=false` nao le (backend antigo) e responde 'desligado'.
 */
export function useAtendimentoEstado(ativo = true) {
  const [leitura, setLeitura] = useState({ chave: null, estado: 'carregando', config: null });
  const [rodada, setRodada] = useState(0);
  const forcar = useRef(false);
  const falhas = useRef(0);
  const sessao = getToken() || '';
  const chave = ativo ? `${sessao}#${rodada}` : null;

  useEffect(() => {
    if (!chave) return undefined;
    let vivo = true;
    const comForca = forcar.current;
    forcar.current = false;
    lerConfigAtendimento({ forcar: comForca })
      .then((r) => { if (vivo) setLeitura({ chave, ...r }); });
    return () => { vivo = false; };
  }, [chave]);

  const tentar = useCallback(() => { forcar.current = true; setRodada((n) => n + 1); }, []);
  // Releitura sem forcar: varios hooks montados dividem a mesma requisicao.
  const reler = useCallback(() => setRodada((n) => n + 1), []);

  useEffect(() => {
    ouvintes.add(reler);
    return () => { ouvintes.delete(reler); };
  }, [reler]);

  const atual = leitura.chave === chave;
  const comErro = Boolean(ativo && atual && leitura.estado === 'erro');
  useEffect(() => {
    if (!comErro) { if (atual) falhas.current = 0; return undefined; }
    falhas.current += 1;
    const timer = setTimeout(reler, esperaDaTentativa(falhas.current));
    const aoFoco = () => reler();
    window.addEventListener('focus', aoFoco);
    const parar = aoReconectarSse(reler);
    return () => { clearTimeout(timer); window.removeEventListener('focus', aoFoco); parar(); };
  }, [comErro, atual, chave, reler]);

  if (!ativo) return { estado: 'desligado', config: null, tentar };
  if (!atual) {
    // Releitura da mesma sessao: o que ja estava ligado fica ate a resposta nova
    // chegar (o formulario aberto nao some no meio). Outra sessao: carregando.
    const mesmaSessao = leitura.chave && leitura.chave.split('#')[0] === sessao;
    if (mesmaSessao && leitura.estado === 'ligado') return { estado: 'ligado', config: leitura.config, tentar };
    return { estado: 'carregando', config: null, tentar };
  }
  return { estado: leitura.estado, config: leitura.config, tentar };
}
