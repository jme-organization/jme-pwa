// src/components/acoes/ConexaoAgora.jsx — bloco "Conexao agora" no topo do Resumo da ficha.
//
// Le ao vivo a previa do backend (GET /api/rede/servico/:contratoId): sessao
// PPPoE, MAC amarrado, ONU, e quais botoes desenhar. O botao nasce da previa;
// quem barra e o backend (o 403 de permissao vira o dialogo "Pedir permissao").
//
// Backend antigo (rota 404), sem `rede.ver` (403) ou resposta vazia: o bloco
// SOME, sem aviso — a ficha continua com os cartoes de situacao de antes. Este
// front sobe antes do backend da fase D, entao isso e o caso normal por um tempo.
// Vocabulario: .specs/DESIGN.md, "Acoes do tecnico na ficha".
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import {
  FiArrowRight, FiCheckCircle, FiCpu, FiRefreshCw, FiRotateCcw, FiRotateCw, FiSlash, FiZapOff,
} from 'react-icons/fi';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { Sinal } from '../fttx/sinal';
import { SEM_DADO, horaDaFoto } from '../../utils/painel';
import {
  planoDeBotoes, previaUtil, textoDoErro, textoDoJob, tomDoJob,
} from '../../utils/acoesRede';
import { useAcompanharJob } from '../../hooks/useAcompanharJob';
import { avisar } from '../../utils/toast';
import { FolhaAcao } from './FolhaAcao';
import { SenhaPppoe } from './SenhaPppoe';

const TIMEOUT_PREVIA_MS = 20000;

const ICONES = {
  derrubar: FiZapOff, reset: FiRotateCw, mac: FiCpu, autorizar: FiCheckCircle, desautorizar: FiSlash,
};
const NOME_JOB = {
  derrubar: 'Derrubar sessão', reset: 'Reiniciar ONU', mac: 'MAC', desautorizar: 'Desautorizar ONU', autorizar: 'Autorizar ONU',
};
const TOM_TOAST = { ok: 'ok', erro: 'erro', alerta: 'info' };

/** Previa: { estado: carregando|ok|erro|sumiu, previa, erro, lidoEm, atualizando }. */
function usePrevia(contratoId, login, onNaoEncontrado) {
  const [leitura, setLeitura] = useState({ estado: 'carregando', previa: null, erro: '', lidoEm: null, atualizando: false });
  const [rodada, setRodada] = useState(0);
  const aoNaoEncontrado = useRef(onNaoEncontrado);
  aoNaoEncontrado.current = onNaoEncontrado;

  useEffect(() => {
    if (!contratoId) return undefined;
    let vivo = true;
    const q = login ? `?login=${encodeURIComponent(login)}` : '';
    api.get(`/api/rede/servico/${encodeURIComponent(contratoId)}${q}`, TIMEOUT_PREVIA_MS)
      .then((r) => {
        if (!vivo) return;
        if (previaUtil(r)) setLeitura({ estado: 'ok', previa: r, erro: '', lidoEm: new Date().toISOString(), atualizando: false });
        else setLeitura({ estado: 'sumiu', previa: null, erro: '', lidoEm: null, atualizando: false });
      })
      .catch((e) => {
        if (!vivo) return;
        // 404 = backend antigo ou contrato fora da copia; 403 = sem `rede.ver`.
        if (e?.status === 404 || e?.status === 403) {
          setLeitura({ estado: 'sumiu', previa: null, erro: '', lidoEm: null, atualizando: false });
          if (e?.status === 404) aoNaoEncontrado.current?.();
        } else {
          setLeitura((l) => ({ ...l, estado: l.previa ? 'ok' : 'erro', erro: textoDoErro(e), atualizando: false }));
        }
      });
    return () => { vivo = false; };
  }, [contratoId, login, rodada]);

  const atualizar = useCallback(() => {
    setLeitura((l) => ({ ...l, atualizando: true, erro: '' }));
    setRodada((r) => r + 1);
  }, []);
  // Trocar de login: a releitura sai pelo efeito (login e dependencia).
  const lendo = useCallback(() => setLeitura((l) => ({ ...l, atualizando: true, erro: '' })), []);

  return { ...leitura, atualizar, lendo };
}

function EstadoSessao({ sessao }) {
  if (!sessao || sessao.disponivel === false) {
    return (
      <p className="acao-estado">
        <span className="cli-con cli-con--sem"><span className="cli-con-ponto" aria-hidden="true" />Sem dado da sessão</span>
      </p>
    );
  }
  if (!sessao.online) {
    return (
      <p className="acao-estado">
        <span className="cli-con cli-con--off"><span className="cli-con-ponto" aria-hidden="true" />Offline</span>
        <span className="acao-estado-apoio">sem sessão PPPoE aberta</span>
      </p>
    );
  }
  const desde = horaDaFoto(sessao.desde);
  return (
    <p className="acao-estado">
      <span className="cli-con cli-con--on"><span className="cli-con-ponto" aria-hidden="true" />Online</span>
      {desde && <span className="acao-estado-apoio">desde {desde}</span>}
    </p>
  );
}

function StatusJob({ acomp, aoTerminar }) {
  const { job, segundos } = useAcompanharJob(acomp.job, acomp.base, aoTerminar);
  const tom = tomDoJob(job?.estado);
  return (
    <p className={`acao-status acao-status--${tom}`} role="status">
      <span className="acao-status-nome">{NOME_JOB[acomp.tipo] || acomp.tipo}</span>
      {textoDoJob(job, segundos)}
    </p>
  );
}

function BotaoAcao({ botao, ocupado, onAbrir }) {
  const Icone = ICONES[botao.id];
  return (
    <div className="acao-item">
      <button
        type="button"
        className={`acao-btn acao-btn--${botao.tom}`}
        disabled={botao.desabilitado || ocupado}
        onClick={() => onAbrir(botao)}
      >
        {Icone && <Icone aria-hidden="true" />}
        {botao.rotulo}
        {botao.pedir && <span className="acao-tag">pede permissão</span>}
      </button>
      {botao.aviso && <span className="acao-motivo">{botao.aviso}</span>}
    </div>
  );
}

export function ConexaoAgora({ contratoId, osId = null, onAcaoEnviada = null, onNaoEncontrado = null }) {
  const inRouter = useInRouterContext();
  const [login, setLogin] = useState(null);
  const { estado, previa, erro, lidoEm, atualizando, atualizar, lendo } = usePrevia(contratoId, login, onNaoEncontrado);
  const [folha, setFolha] = useState(null); // { tipo, pedir, preset }
  const [acomp, setAcomp] = useState(null); // { tipo, job, base, antes, final }
  const [restaurar, setRestaurar] = useState(null); // { mac }
  // O job acompanhado agora (o callback do fim le daqui, sem efeito dentro de setState).
  const acompAtual = useRef(null);
  const aoAcao = useRef(onAcaoEnviada);
  aoAcao.current = onAcaoEnviada;

  const aoTerminar = useCallback((job) => {
    const a = acompAtual.current;
    if (!a || a.job?.id !== job?.id || a.final) return;
    const tom = tomDoJob(job?.estado);
    const fechado = { ...a, final: true };
    acompAtual.current = fechado;
    setAcomp(fechado);
    if (a.tipo === 'mac' && a.antes && tom !== 'erro') setRestaurar({ mac: a.antes.mac ?? null });
    avisar(`${NOME_JOB[a.tipo] || 'Ação'}: ${textoDoJob(job)}`, TOM_TOAST[tom] || 'info');
    atualizar();
  }, [atualizar]);

  const aoEnviado = useCallback(({ tipo, job, base, antes }) => {
    setFolha(null);
    aoAcao.current?.({ tipo, job });
    if (job?.id) {
      const novo = { tipo, job, base, antes, final: false };
      acompAtual.current = novo;
      setRestaurar(null);
      setAcomp(novo);
    } else {
      atualizar();
    }
  }, [atualizar]);

  if (!contratoId || estado === 'sumiu') return null;

  if (estado === 'carregando' || (estado === 'erro' && !previa)) {
    return (
      <section className="acao-bloco" aria-label="Conexão agora">
        <div className="acao-bloco-cab"><h3 className="acao-bloco-titulo">Conexão agora</h3></div>
        {estado === 'carregando' ? <Spinner /> : (
          <div className="aviso aviso-erro">
            <span className="aviso-corpo">
              Não consegui ler a conexão agora.
              <span className="aviso-detalhe">{erro}</span>
            </span>
            <button type="button" className="btn btn-fantasma acao-atualizar" onClick={atualizar}>Tentar de novo</button>
          </div>
        )}
      </section>
    );
  }

  const { sessao, servico, onu } = previa;
  const logins = Array.isArray(previa.logins) ? previa.logins : [];
  const { botoes, avisos } = planoDeBotoes(previa.acoes, { exigeOs: previa.exige_os, osId });
  const algumExigeOs = !osId && botoes.some((b) => b.exigeOs);
  const emAndamento = Boolean(acomp && !acomp.final);
  const botaoMac = botoes.find((b) => b.id === 'mac' && !b.desabilitado);
  const lido = horaDaFoto(lidoEm);
  // A previa na tela tem que ser do login escolhido. Enquanto a do login pedido
  // nao chega (ou falhou), nenhuma acao sai: agir com a previa de outro login
  // mandaria o comando para o cliente errado.
  const coerente = !login || previa.login === login;
  const travado = !coerente || atualizando;

  return (
    <section className="acao-bloco" aria-label="Conexão agora">
      <div className="acao-bloco-cab">
        <h3 className="acao-bloco-titulo">Conexão agora</h3>
        <button type="button" className="btn btn-fantasma acao-atualizar" onClick={atualizar} disabled={atualizando}>
          <FiRefreshCw aria-hidden="true" /> {atualizando ? 'Lendo…' : 'Atualizar'}
        </button>
      </div>

      {logins.length > 1 && (
        <div className="campo acao-login">
          <label className="rotulo" htmlFor="acao-login">Login PPPoE</label>
          <select
            id="acao-login" className="entrada" value={login || previa.login || ''}
            onChange={(e) => { lendo(); setLogin(e.target.value); }}
          >
            {logins.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
      )}

      {!coerente && (atualizando ? (
        <p className="cli-nota" role="status">Lendo o login {login}… as ações ficam travadas até a leitura chegar.</p>
      ) : (
        <div className="aviso aviso-erro" role="alert">
          <span className="aviso-corpo">
            Não consegui ler o login {login}. As ações ficam travadas.
            {erro && <span className="aviso-detalhe">{erro}</span>}
          </span>
          <button type="button" className="btn btn-fantasma acao-atualizar" onClick={atualizar}>Tentar de novo</button>
        </div>
      ))}

      <EstadoSessao sessao={sessao} />

      <dl className="acao-campos">
        <div><dt>IP</dt><dd className="cli-mono">{sessao?.ip || SEM_DADO}</dd></div>
        <div><dt>MAC amarrado</dt><dd className="cli-mono">{servico?.disponivel ? (servico.mac || 'nenhum') : SEM_DADO}</dd></div>
        <div><dt>NAS</dt><dd className="cli-mono">{sessao?.nas || SEM_DADO}</dd></div>
        <div><dt>Sinal da ONU</dt><dd>{onu ? <Sinal rx={onu.rx} /> : SEM_DADO}</dd></div>
      </dl>
      {sessao?.sessoes > 1 && <p className="cli-nota">{sessao.sessoes} sessões abertas com este login.</p>}
      {previa.onusAmbiguas?.length > 1 && <p className="cli-nota">Este contrato tem {previa.onusAmbiguas.length} ONUs: ações de ONU pela tela de ONUs.</p>}
      <p className="cli-nota">Lido ao vivo{lido ? ` às ${lido}` : ''}{login || logins.length > 1 ? ` · login ${previa.login}` : ''}.</p>
      {erro && coerente && <div className="aviso aviso-erro" role="alert">{erro}</div>}

      {/* A linha do job fica acima dos botoes: no celular, e o que se ve quando a folha fecha. */}
      {acomp && <StatusJob key={acomp.job.id} acomp={acomp} aoTerminar={aoTerminar} />}
      {botoes.length > 0 && (
        <div className="acao-lista">
          {botoes.map((b) => (b.id === 'senha'
            ? <SenhaPppoe key={`senha-${previa.login}`} contratoId={contratoId} login={previa.login} pedir={b.pedir} desabilitado={travado} />
            : <BotaoAcao key={b.id} botao={b} ocupado={emAndamento || travado} onAbrir={(x) => { if (!travado) setFolha({ tipo: x.id, pedir: x.pedir }); }} />))}
        </div>
      )}
      {avisos.map((a) => <p key={a} className="cli-nota">{a}</p>)}
      {algumExigeOs && inRouter && (
        <p className="mt-1">
          <Link className="cad-link" to="/painel/os">Abrir ordens de serviço <FiArrowRight aria-hidden="true" /></Link>
        </p>
      )}

      {restaurar && botaoMac && !emAndamento && !travado && (
        <button
          type="button"
          className="acao-btn acao-btn--reversivel"
          onClick={() => setFolha({
            tipo: 'mac',
            pedir: botaoMac.pedir,
            preset: { mac: restaurar.mac ? { novo: restaurar.mac } : { limpar: true }, motivo: 'Voltar ao MAC anterior' },
          })}
        >
          <FiRotateCcw aria-hidden="true" />
          {restaurar.mac ? `Restaurar MAC anterior (${restaurar.mac})` : 'Voltar a ficar sem MAC'}
        </button>
      )}

      {folha && coerente && (
        <FolhaAcao
          tipo={folha.tipo}
          previa={previa}
          pedir={folha.pedir}
          preset={folha.preset}
          osId={osId}
          onFechar={() => setFolha(null)}
          onEnviado={aoEnviado}
        />
      )}
    </section>
  );
}
