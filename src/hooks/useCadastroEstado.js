// src/hooks/useCadastroEstado.js — o cadastro proprio (fatia A1) esta ligado?
//
// GET /api/cadastro/estado diz se a flag esta ligada, se a ponte com o SGP esta
// ligada e as transicoes de status. Estados:
//   'ligado'      — pode usar;
//   'desligado'   — 503 (flag desligada) ou 404 (backend antigo): some sem aviso;
//   'sem_acesso'  — 403: o cadastro existe, mas nao esta no acesso desta pessoa
//                   (o /estado aceita clientes.ver OU atendimento.ver);
//   'erro'        — rede/servidor: quem chama oferece "Tentar de novo".
//
// Uma leitura serve a casca, a pagina e a ficha: guardada por 5 min no modulo,
// POR SESSAO (chave = token). Sair e entrar com outra pessoa le de novo: a
// resposta de um nao vale para o outro.
import { useCallback, useEffect, useState } from 'react';
import { api, getToken } from '../api/client';

const VALIDADE_MS = 5 * 60 * 1000;
let memo = null; // { chave, quando, promessa }

function classificar(e) {
  const s = e?.status;
  if (s === 503 || s === 404) return 'desligado';
  if (s === 403) return 'sem_acesso';
  return 'erro';
}

export function lerEstadoCadastro({ agora = Date.now(), forcar = false } = {}) {
  const chave = getToken() || '';
  if (!forcar && memo && memo.chave === chave && agora - memo.quando < VALIDADE_MS) return memo.promessa;
  const promessa = api.get('/api/cadastro/estado')
    .then((r) => (r && r.ligado !== false ? { estado: 'ligado', dados: r } : { estado: 'desligado', dados: null }))
    .catch((e) => {
      const estado = classificar(e);
      if (estado === 'erro' && memo?.promessa === promessa) memo = null; // erro de rede nao fica guardado
      return { estado, dados: null };
    });
  memo = { chave, quando: agora, promessa };
  return promessa;
}

/** So para teste. */
export function esquecerEstadoCadastro() { memo = null; }

/**
 * { estado: 'carregando'|'ligado'|'desligado'|'sem_acesso'|'erro', dados, tentar }.
 * `ativo=false` nao le (backend antigo) e responde 'desligado'.
 */
export function useCadastroEstado(ativo = true) {
  const [leitura, setLeitura] = useState({ chave: null, estado: 'carregando', dados: null });
  const [rodada, setRodada] = useState(0);
  const chave = ativo ? `${getToken() || ''}#${rodada}` : null;

  useEffect(() => {
    if (!chave) return undefined;
    let vivo = true;
    lerEstadoCadastro({ forcar: !chave.endsWith('#0') })
      .then((r) => { if (vivo) setLeitura({ chave, ...r }); });
    return () => { vivo = false; };
  }, [chave]);

  const tentar = useCallback(() => setRodada((n) => n + 1), []);
  if (!ativo) return { estado: 'desligado', dados: null, tentar };
  // Resposta de outra sessao (ou de antes do "tentar") nao vale: carregando.
  if (leitura.chave !== chave) return { estado: 'carregando', dados: null, tentar };
  return { estado: leitura.estado, dados: leitura.dados, tentar };
}
