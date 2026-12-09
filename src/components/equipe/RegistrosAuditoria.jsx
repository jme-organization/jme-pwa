// src/components/equipe/RegistrosAuditoria.jsx — a lista da auditoria, com
// cursor ("Carregar mais"). Serve a aba Auditoria da Equipe e a aba Historico
// da ficha do cliente; quem chama so diz a URL base.
//
// Cada linha responde "quem fez o que, quando, em quem, e deu certo?". O
// resultado tem texto e cor (nunca so a cor); emergencia e token antigo ganham
// marca propria, porque sao o acesso total sem nome de pessoa.
import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { fmtQuando, textoAlvo, tomResultado } from '../../utils/acesso';

const ROTULO_TOM = { ok: 'Feito', negado: 'Negado', falhou: 'Falhou', neutro: '' };

function Registro({ r }) {
  const tom = tomResultado(r);
  const alvo = textoAlvo(r.alvo);
  const quem = r.nome || r.usuario_id || '—';
  return (
    <li className={`aud-item aud-item--${tom}`}>
      <div className="aud-linha">
        <span className="aud-acao">{r.acao || `${r.metodo || ''} ${r.rota || r.caminho || ''}`.trim() || 'ação'}</span>
        {ROTULO_TOM[tom] && <span className={`aud-resultado aud-resultado--${tom}`}>{ROTULO_TOM[tom]}</span>}
        {r.emergencia && <span className="badge badge-papel badge-papel--emergencia">Emergência</span>}
        {r.legado && <span className="badge badge-neutro">Senha antiga</span>}
        <time className="aud-quando" dateTime={r.quando || undefined}>{fmtQuando(r.quando)}</time>
      </div>
      <div className="aud-meta">
        <span className="aud-quem">{quem}</span>
        {r.pop && <span>POP {r.pop}</span>}
        {alvo && <span>{alvo}</span>}
        {r.status_http ? <span className="aud-mono">{r.status_http}</span> : null}
        {r.pedido_id && <span>com pedido aprovado</span>}
      </div>
      {r.motivo && <div className="aud-motivo">{r.motivo}</div>}
    </li>
  );
}

/**
 * url: base com a query (sem cursor) — `?limite=` e o cursor entram aqui.
 * vazio: { titulo, dica } para quando nao ha nada.
 */
export function RegistrosAuditoria({ url, vazio }) {
  const [itens, setItens] = useState([]);
  const [proximo, setProximo] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [maisCarregando, setMaisCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [rodada, setRodada] = useState(0);

  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    setErro('');
    api.get(url)
      .then((r) => {
        if (!vivo) return;
        setItens(Array.isArray(r?.itens) ? r.itens : []);
        setProximo(r?.proximo || null);
      })
      .catch((e) => { if (vivo) { setErro(e.message || 'Não consegui ler a auditoria'); setItens([]); setProximo(null); } })
      .finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
  }, [url, rodada]);

  const carregarMais = useCallback(async () => {
    if (!proximo) return;
    setMaisCarregando(true);
    setErro('');
    try {
      const sep = url.includes('?') ? '&' : '?';
      const r = await api.get(`${url}${sep}cursor=${encodeURIComponent(proximo)}`);
      setItens(atual => [...atual, ...(Array.isArray(r?.itens) ? r.itens : [])]);
      setProximo(r?.proximo || null);
    } catch (e) {
      setErro(e.message || 'Não consegui carregar mais');
    } finally {
      setMaisCarregando(false);
    }
  }, [url, proximo]);

  if (carregando) return <Spinner />;

  return (
    <div>
      {erro && (
        <div className="aviso aviso-erro mb-2">
          <span className="aviso-corpo">{erro}</span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={() => setRodada(n => n + 1)}>Tentar de novo</button>
        </div>
      )}
      {!erro && itens.length === 0 && (
        <div className="vazio">
          <div className="vazio-emoji">🗂️</div>
          <div>{vazio?.titulo || 'Nada registrado.'}</div>
          {vazio?.dica && <div className="vazio-dica">{vazio.dica}</div>}
        </div>
      )}
      {itens.length > 0 && (
        <ul className="aud-lista">
          {itens.map((r, i) => <Registro key={r.id || `${r.quando}-${i}`} r={r} />)}
        </ul>
      )}
      {proximo && (
        <button type="button" className="btn btn-bloco mt-2" onClick={carregarMais} disabled={maisCarregando}>
          {maisCarregando ? 'Carregando…' : 'Carregar mais'}
        </button>
      )}
    </div>
  );
}
