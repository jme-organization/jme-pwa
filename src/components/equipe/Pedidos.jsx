// src/components/equipe/Pedidos.jsx — aba "Pedidos": o que a equipe pediu e
// esta esperando o dono. Aprovar vale "so desta vez" ou "ate tal dia" (no
// maximo 30 dias, regra do backend); negar so marca. A lista some do badge na
// hora (evento) e o pedido sai da lista de pendentes.
//
// Pedido SEM alvo vale para qualquer cliente/ONU: o aprovador ve isso escrito
// (campo `alcance` do backend), e o prazo cai para no maximo 24 h.
import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { avisarPedidosMudou } from '../../api/acesso';
import { Spinner } from '../Spinner';
import {
  descricaoPermissao, diaMaximoValidade, fmtQuando, pedidoSemAlvo, ROTULO_STATUS_PEDIDO, textoAlcance,
  textoParametros, validadeAprovacao,
} from '../../utils/acesso';
import { avisar } from '../../utils/toast';

const FILTROS = [
  { valor: 'pendente', rotulo: 'Esperando' },
  { valor: '', rotulo: 'Todos' },
];

// amanha, no formato do <input type="date">
function amanha(agora = Date.now()) {
  return new Date(agora - 3 * 3600000 + 86400000).toISOString().slice(0, 10);
}

function Decidir({ pedido, onDecidido }) {
  const semAlvo = pedidoSemAlvo(pedido);
  const [modo, setModo] = useState('uma_vez');
  const [dia, setDia] = useState(amanha);
  const [enviando, setEnviando] = useState('');
  const [erro, setErro] = useState('');

  const decidir = async (aprovar) => {
    let corpo = {};
    if (aprovar) {
      const v = validadeAprovacao(modo, dia, Date.now(), { semAlvo });
      if (v.erro) { setErro(v.erro); return; }
      corpo = { validade: v.valor };
    }
    setEnviando(aprovar ? 'aprovar' : 'negar');
    setErro('');
    try {
      await api.post(`/api/permissoes/pedidos/${encodeURIComponent(pedido.id)}/${aprovar ? 'aprovar' : 'negar'}`, corpo);
      avisarPedidosMudou();
      avisar(aprovar ? `Aprovado para ${pedido.nome || pedido.usuario_id}.` : 'Pedido negado.');
      onDecidido();
    } catch (e) {
      setErro(e.message || 'Não consegui decidir');
      setEnviando('');
    }
  };

  return (
    <div className="ped-decidir">
      <div className="ped-validade" role="radiogroup" aria-label="Vale por quanto tempo">
        <label className="marcavel">
          <input type="radio" name={`val-${pedido.id}`} checked={modo === 'uma_vez'} onChange={() => setModo('uma_vez')} />
          Só desta vez
        </label>
        {semAlvo ? (
          <label className="marcavel">
            <input type="radio" name={`val-${pedido.id}`} checked={modo === '24h'} onChange={() => setModo('24h')} />
            Por 24 horas
          </label>
        ) : (
          <>
            <label className="marcavel">
              <input type="radio" name={`val-${pedido.id}`} checked={modo === 'ate'} onChange={() => setModo('ate')} />
              Até
            </label>
            {modo === 'ate' && (
              <input
                type="date" className="entrada entrada-auto" value={dia} min={amanha()} max={diaMaximoValidade()}
                aria-label="Vale até o dia" onChange={(e) => setDia(e.target.value)}
              />
            )}
          </>
        )}
      </div>
      {erro && <div className="aviso aviso-erro mt-1" role="alert">{erro}</div>}
      <div className="ped-botoes">
        <button type="button" className="btn btn-perigo btn-pequeno" onClick={() => decidir(false)} disabled={Boolean(enviando)}>
          {enviando === 'negar' ? 'Negando…' : 'Negar'}
        </button>
        <button type="button" className="btn btn-primario btn-pequeno" onClick={() => decidir(true)} disabled={Boolean(enviando)}>
          {enviando === 'aprovar' ? 'Aprovando…' : 'Aprovar'}
        </button>
      </div>
    </div>
  );
}

export function Pedidos({ catalogo }) {
  const [status, setStatus] = useState('pendente');
  const [pedidos, setPedidos] = useState(null);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const r = await api.get(`/api/permissoes/pedidos${status ? `?status=${status}` : ''}`);
      setPedidos(Array.isArray(r?.pedidos) ? r.pedidos : []);
    } catch (e) {
      setErro(e.message || 'Não consegui ler os pedidos');
      setPedidos([]);
    }
  }, [status]);

  useEffect(() => { setPedidos(null); carregar(); }, [carregar]);

  return (
    <div>
      <div className="eq-topo">
        <div className="cli-chips" role="group" aria-label="Quais pedidos">
          {FILTROS.map((f) => (
            <button key={f.valor || 'todos'} type="button" className="cli-chip" aria-pressed={status === f.valor} onClick={() => setStatus(f.valor)}>
              {f.rotulo}
            </button>
          ))}
        </div>
      </div>

      {pedidos === null && <Spinner />}
      {erro && (
        <div className="aviso aviso-erro mb-3">
          <span className="aviso-corpo">{erro}</span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={carregar}>Tentar de novo</button>
        </div>
      )}
      {pedidos && !erro && pedidos.length === 0 && (
        <div className="vazio">
          <div className="vazio-emoji">🙌</div>
          <div>{status === 'pendente' ? 'Nenhum pedido esperando.' : 'Nenhum pedido ainda.'}</div>
          <div className="vazio-dica">Quando alguém pedir permissão, aparece aqui e no seu WhatsApp.</div>
        </div>
      )}

      {pedidos && pedidos.length > 0 && (
        <ul className="ped-lista">
          {pedidos.map((p) => {
            const alcance = textoAlcance(p);
            const semAlvo = pedidoSemAlvo(p);
            const params = textoParametros(p.parametros);
            return (
              <li key={p.id} className="ped-item">
                <div className="ped-cab">
                  <span className="ped-quem">{p.nome || p.usuario_id}</span>
                  <span className={`badge ped-status ped-status--${p.status}`}>{ROTULO_STATUS_PEDIDO[p.status] || p.status}</span>
                  <time className="aud-quando" dateTime={p.criado_em || undefined}>{fmtQuando(p.criado_em)}</time>
                </div>
                <div className="ped-o-que">Quer {descricaoPermissao(p.permissao, catalogo)}</div>
                <div className="aud-meta">
                  <span className={semAlvo ? 'ped-alcance--qualquer' : undefined}>Alcance: {alcance}</span>
                  {params && <span>{params}</span>}
                </div>
                {semAlvo && p.status === 'pendente' && (
                  <div className="aviso aviso-alerta mt-1">
                    <span className="aviso-corpo">Sem alvo: aprovar libera para qualquer cliente ou ONU. Prazo máximo de 24 horas.</span>
                  </div>
                )}
                {p.motivo && <blockquote className="ped-motivo">{p.motivo}</blockquote>}
                {p.status === 'pendente'
                  ? <Decidir pedido={p} onDecidido={carregar} />
                  : p.decidido_por && <div className="dica">Decidido por {p.decidido_por} em {fmtQuando(p.decidido_em)}</div>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
