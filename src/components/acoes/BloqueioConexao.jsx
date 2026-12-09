// src/components/acoes/BloqueioConexao.jsx — bloco "Bloqueio da conexão" no Resumo da ficha.
//
// Bloqueio de verdade (jme-back, plano bloqueio-de-verdade, fatia 1): bloquear
// troca a senha PPPoE no SGP e derruba a sessao; desbloquear devolve a senha
// original e o roteador reconecta sozinho.
//
// Le GET /api/clientes/:contratoId/bloqueio. O bloco SO aparece quando o backend
// diz que a funcao esta ligada (`ligado`) e que quem esta logado pode
// (`pode_bloquear`). Backend antigo (404), sem `clientes.ver` (403), desligado
// ou sem permissao: o bloco some, sem aviso. Quem barra de verdade e o backend.
//
// Confirmacao na mesma folha de baixo das acoes do tecnico (.acao-folha);
// bloquear e laranja (reversivel), regra do DESIGN.md. Nenhuma senha passa por aqui.
// Vocabulario: .specs/DESIGN.md, "Bloqueio da conexão na ficha".
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FiLock, FiTrash2, FiUnlock } from 'react-icons/fi';
import { api } from '../../api/client';
import { horaDaFoto } from '../../utils/painel';
import { avisar } from '../../utils/toast';

const TIMEOUT_LEITURA_MS = 20000;
// Bloquear le o SGP, troca a senha, derruba e confere a queda (ate ~1 min).
const TIMEOUT_ESCRITA_MS = 120000;
const MOTIVO_MAX = 200;

/** 'AAAA-MM-DD' -> 'DD/MM'; o dia seguinte tambem. */
export function diaCurto(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${m[3]}/${m[2]}` : null;
}
export function diaSeguinte(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + 1));
  return d.toISOString().slice(0, 10);
}

const TEXTOS = {
  bloquear: {
    titulo: 'Bloquear conexão',
    frase: 'Isto DERRUBA A INTERNET do cliente agora: a senha do PPPoE é trocada no SGP e a conexão cai. Ele só volta quando alguém desbloquear, prometer ou pagar.',
    botao: 'Bloquear e derrubar',
  },
  desbloquear: {
    titulo: 'Desbloquear conexão',
    frase: 'Devolve a senha original no SGP. O roteador do cliente reconecta sozinho em até 2 minutos.',
    botao: 'Desbloquear',
  },
  descartar: {
    titulo: 'Descartar senha guardada',
    frase: 'O painel APAGA a senha original que guardou e para de tentar devolvê-la. Só faça isso depois de conferir a senha no SGP e no roteador do cliente. Não tem volta.',
    botao: 'Descartar senha',
  },
};

// Op parada ha mais que isso: o backend deixa a MESMA acao retomar.
const TRAVA_VELHA_MS = 10 * 60 * 1000;
export function travaVelha(b, agora = Date.now()) {
  if (!b || !['bloqueando', 'desbloqueando'].includes(b.estado)) return false;
  const t = Date.parse(b.atualizado_em || '');
  return Number.isFinite(t) && agora - t > TRAVA_VELHA_MS;
}

/** Texto curto do erro do backend (nunca stack). */
export function textoDoErro(e) {
  const c = e?.corpo?.codigo;
  if (c === 'login_fora_do_teste') return 'Por enquanto só o PPPoE de teste pode ser bloqueado.';
  if (c === 'em_andamento') return 'Já tem um bloqueio ou desbloqueio em andamento neste cliente. Espere e atualize.';
  if (c === 'bloqueio_desligado') return 'O bloqueio de conexão está desligado no servidor.';
  if (c === 'outro_login_bloqueado') return e?.message || 'Este contrato já tem outro login bloqueado. Desbloqueie antes.';
  return e?.message || 'Não deu certo. Tente de novo.';
}

function useEstadoBloqueio(contratoId) {
  const [leitura, setLeitura] = useState({ estado: 'carregando', dados: null, erro: '' });
  const [rodada, setRodada] = useState(0);
  useEffect(() => {
    if (!contratoId) return undefined;
    let vivo = true;
    api.get(`/api/clientes/${encodeURIComponent(contratoId)}/bloqueio`, TIMEOUT_LEITURA_MS)
      .then((r) => {
        if (!vivo) return;
        setLeitura(r && r.ok ? { estado: 'ok', dados: r, erro: '' } : { estado: 'sumiu', dados: null, erro: '' });
      })
      .catch((e) => {
        if (!vivo) return;
        if (e?.status === 404 || e?.status === 403) setLeitura({ estado: 'sumiu', dados: null, erro: '' });
        else setLeitura((l) => ({ ...l, estado: l.dados ? 'ok' : 'erro', erro: textoDoErro(e) }));
      });
    return () => { vivo = false; };
  }, [contratoId, rodada]);
  const reler = useCallback(() => setRodada((n) => n + 1), []);
  return { ...leitura, reler };
}

function FolhaBloqueio({ tipo, login, onFechar, onConfirmar, enviando, erro }) {
  const t = TEXTOS[tipo];
  const caixa = useRef(null);
  const [motivo, setMotivo] = useState('');
  const aoFechar = useRef(onFechar);
  useEffect(() => { aoFechar.current = onFechar; }, [onFechar]);
  useEffect(() => {
    const anterior = document.activeElement;
    caixa.current?.focus();
    return () => { if (anterior && typeof anterior.focus === 'function') anterior.focus(); };
  }, []);
  const fechar = () => { if (!enviando) aoFechar.current(); };
  const tecla = (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    e.nativeEvent?.stopImmediatePropagation?.();
    fechar();
  };
  return (
    <div className="acao-folha-veu" onMouseDown={(e) => { if (e.target === e.currentTarget) fechar(); }} onKeyDown={tecla}>
      <div ref={caixa} className="acao-folha" role="dialog" aria-modal="true" aria-labelledby="bloq-folha-titulo" tabIndex={-1}>
        <h3 className="acao-folha-titulo" id="bloq-folha-titulo">{t.titulo}</h3>
        <p className="acao-folha-frase">{t.frase}</p>
        <form onSubmit={(e) => { e.preventDefault(); if (!enviando) onConfirmar(motivo.trim()); }}>
          <p className="acao-alvo">Login: <span className="cli-mono">{login || '—'}</span></p>
          {(tipo === 'bloquear' || tipo === 'descartar') && (
            <div className="campo">
              <label className="rotulo" htmlFor="bloq-motivo">{tipo === 'descartar' ? 'Motivo (obrigatório)' : 'Motivo (opcional)'}</label>
              <textarea
                id="bloq-motivo" className="entrada acao-motivo" rows={2} maxLength={MOTIVO_MAX}
                value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: 2 meses em atraso"
              />
            </div>
          )}
          {enviando && <p className="cli-nota" role="status">{tipo === 'bloquear' ? 'Trocando a senha e conferindo a queda… pode levar até 1 minuto.' : 'Devolvendo a senha…'}</p>}
          {erro && <div className="aviso aviso-erro mb-2" role="alert">{erro}</div>}
          <div className="acao-folha-pe">
            <button type="button" className="btn acao-folha-cancelar" onClick={fechar} disabled={enviando}>Cancelar</button>
            <button
              type="submit"
              className={`acao-btn${tipo === 'bloquear' ? ' acao-btn--reversivel' : ''}${tipo === 'descartar' ? ' acao-btn--definitivo' : ''}`}
              disabled={enviando || (tipo === 'descartar' && motivo.trim().length < 3)}
            >
              {enviando ? 'Enviando…' : t.botao}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Situacao({ b }) {
  if (!b) return null;
  if (['bloqueado', 'bloqueando', 'falhou', 'conferir', 'desbloqueando'].includes(b.estado)) {
    const rotulo = { bloqueando: 'Bloqueando…', desbloqueando: 'Desbloqueando…', falhou: 'Bloqueio incerto', conferir: 'Conferir a senha' }[b.estado] || 'Bloqueada';
    const desde = horaDaFoto(b.bloqueado_em);
    return (
      <>
        <p className="acao-estado">
          <span className="cli-con cli-con--off"><span className="cli-con-ponto" aria-hidden="true" />{rotulo}</span>
          {desde && <span className="acao-estado-apoio">desde {desde}</span>}
        </p>
        <dl className="acao-campos">
          <div><dt>Por</dt><dd>{b.bloqueado_por || '—'}</dd></div>
          <div><dt>Login</dt><dd className="cli-mono">{b.login || '—'}</dd></div>
          {b.motivo && <div><dt>Motivo</dt><dd>{b.motivo}</dd></div>}
          {b.origem === 'promessa_vencida' && <div><dt>Origem</dt><dd>Promessa vencida</dd></div>}
        </dl>
      </>
    );
  }
  if (b.estado === 'liberado' && b.aguarda_promessa && b.promessa_ate) {
    return (
      <p className="acao-estado">
        <span className="cli-con cli-con--on"><span className="cli-con-ponto" aria-hidden="true" />Liberada por promessa</span>
        <span className="acao-estado-apoio">até {diaCurto(b.promessa_ate)} · sem pagar, volta a bloquear dia {diaCurto(diaSeguinte(b.promessa_ate))} às 9h</span>
      </p>
    );
  }
  if (b.estado === 'liberado' && b.liberado_em) {
    const quando = horaDaFoto(b.liberado_em);
    const porque = b.liberado_motivo === 'pagou' ? 'pagou' : `por ${b.liberado_por || '—'}`;
    return <p className="cli-nota">Desbloqueada{quando ? ` em ${quando}` : ''} ({porque}).</p>;
  }
  return null;
}

export function BloqueioConexao({ contratoId }) {
  const { estado, dados, erro, reler } = useEstadoBloqueio(contratoId);
  const [loginEscolhido, setLoginEscolhido] = useState(null);
  const [folha, setFolha] = useState(null);   // 'bloquear' | 'desbloquear' | 'descartar'
  const [enviando, setEnviando] = useState(false);
  const [erroFolha, setErroFolha] = useState('');
  const enviandoRef = useRef(false);

  if (!contratoId || estado === 'sumiu' || estado === 'carregando') return null;
  if (estado === 'erro' && !dados) return null;   // leitura falhou: a ficha segue sem o bloco
  if (!dados?.pode_bloquear) return null;
  const b = dados.bloqueio;
  const ativo = Boolean(b && b.estado && b.estado !== 'liberado');
  // Desligado, o bloco so aparece para tirar alguem do bloqueio (nunca fica preso).
  if (!dados.ligado && !ativo && !(b?.aguarda_promessa)) return null;

  const logins = Array.isArray(dados.logins) ? dados.logins : [];
  const velha = travaVelha(b);
  const travado = b && ['bloqueando', 'desbloqueando'].includes(b.estado) && !velha;
  const comSenhaGuardada = b && ['bloqueado', 'falhou', 'conferir'].includes(b.estado);
  const login = ativo ? b.login : (loginEscolhido || logins[0]?.login || null);
  const liberadoParaTeste = logins.find((l) => l.login === login)?.liberado !== false;
  const podeDesbloquear = dados.desbloqueio_disponivel !== false;

  const abrir = (tipo) => { setErroFolha(''); setFolha(tipo); };
  const ROTA = { bloquear: 'bloqueio', desbloquear: 'desbloqueio', descartar: 'bloqueio/descartar-senha' };
  const confirmar = async (motivo) => {
    if (enviandoRef.current) return;   // toque repetido nao manda outro
    enviandoRef.current = true;
    setEnviando(true);
    setErroFolha('');
    const url = `/api/clientes/${encodeURIComponent(contratoId)}/${ROTA[folha]}`;
    const corpo = folha === 'bloquear' ? { login, motivo: motivo || null } : (folha === 'descartar' ? { motivo } : {});
    try {
      const r = await api.post(url, corpo, TIMEOUT_ESCRITA_MS);
      setFolha(null);
      if (r?.ja_estava) avisar(folha === 'bloquear' ? 'Este login já estava bloqueado.' : 'Já estava desbloqueado.', 'info');
      else if (r?.aviso) avisar(r.aviso, 'info');
      else avisar({ bloquear: 'Conexão bloqueada.', desbloquear: 'Conexão desbloqueada. O roteador volta sozinho.', descartar: 'Senha guardada descartada.' }[folha], 'ok');
      reler();
    } catch (e) {
      setErroFolha(textoDoErro(e));
      if (e?.corpo?.codigo === 'conferir') reler();
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  };

  return (
    <section className="acao-bloco" aria-label="Bloqueio da conexão">
      <div className="acao-bloco-cab"><h3 className="acao-bloco-titulo">Bloqueio da conexão</h3></div>

      <Situacao b={b} />
      {b?.alerta && <div className="aviso aviso-alerta" role="alert">{b.alerta}</div>}
      {velha && <p className="cli-nota">A última ação parou no meio há mais de 10 minutos. Dá para retomar.</p>}
      {erro && <div className="aviso aviso-erro" role="alert">{erro}</div>}
      {ativo && !podeDesbloquear && <p className="cli-nota">Desbloqueio indisponível agora (chave ou SGP fora). Tente mais tarde.</p>}

      {!ativo && dados.ligado && logins.length > 1 && (
        <div className="campo acao-login">
          <label className="rotulo" htmlFor="bloq-login">Login PPPoE</label>
          <select id="bloq-login" className="entrada" value={login || ''} onChange={(e) => setLoginEscolhido(e.target.value)}>
            {logins.map((l) => <option key={l.login} value={l.login}>{l.login}</option>)}
          </select>
        </div>
      )}

      <div className="acao-lista">
        {velha && b.estado === 'bloqueando' && dados.ligado && (
          <button type="button" className="acao-btn acao-btn--reversivel" onClick={() => abrir('bloquear')}>
            <FiLock aria-hidden="true" /> Retomar bloqueio
          </button>
        )}
        {velha && b.estado === 'desbloqueando' && podeDesbloquear && (
          <button type="button" className="acao-btn" onClick={() => abrir('desbloquear')}>
            <FiUnlock aria-hidden="true" /> Retomar desbloqueio
          </button>
        )}
        {comSenhaGuardada && podeDesbloquear && (
          <button type="button" className="acao-btn" disabled={travado} onClick={() => abrir('desbloquear')}>
            <FiUnlock aria-hidden="true" /> {b.estado === 'bloqueado' ? 'Desbloquear' : 'Tentar desbloquear de novo'}
          </button>
        )}
        {b && ['falhou', 'conferir'].includes(b.estado) && (
          <button type="button" className="acao-btn acao-btn--definitivo" onClick={() => abrir('descartar')}>
            <FiTrash2 aria-hidden="true" /> Descartar senha guardada
          </button>
        )}
        {!ativo && dados.ligado && (
          <div className="acao-item">
            <button
              type="button" className="acao-btn acao-btn--reversivel"
              disabled={!login || !liberadoParaTeste}
              onClick={() => abrir('bloquear')}
            >
              <FiLock aria-hidden="true" /> Bloquear conexão
            </button>
            {!liberadoParaTeste && <span className="acao-motivo">Por enquanto só o PPPoE de teste pode ser bloqueado.</span>}
            {!login && <span className="acao-motivo">Este contrato não tem login PPPoE.</span>}
          </div>
        )}
      </div>

      {folha && (
        <FolhaBloqueio
          tipo={folha} login={login} enviando={enviando} erro={erroFolha}
          onFechar={() => setFolha(null)} onConfirmar={confirmar}
        />
      )}
    </section>
  );
}
