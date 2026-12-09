// src/components/cadastro/ContratoCadastro.jsx — o NOSSO registro do contrato, na aba Contrato da ficha.
//
// Fatia A1 do cadastro proprio (jme-back routes/cadastro.js). Mostra o status
// do nosso banco (com cor), de quem e o registro (nosso x SGP), o que acontece
// com a conexao, o historico de status, e as acoes que a pessoa pode fazer:
// Suspender/Reativar (laranja) e Cancelar (vermelho, com previa e numero
// digitado). Depois de cada escrita, os avisos da resposta ficam na tela.
//
// Backend antigo (404), cadastro desligado (503) ou contrato fora do acesso
// (403): o bloco SOME e a aba fica como era (a copia do SGP logo abaixo).
// Vocabulario: .specs/DESIGN.md, "Cadastro proprio na ficha e Pendencias".
import React, { useCallback, useEffect, useState } from 'react';
import { FiPauseCircle, FiPlayCircle, FiXCircle, FiCheckSquare, FiRefreshCw } from 'react-icons/fi';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { usePode } from '../../contexts/AuthContext';
import { useCadastroEstado } from '../../hooks/useCadastroEstado';
import {
  SEM_DADO, acoesDoContrato, badgeCadastro, cadastroIndisponivel, notaRede, pendentesDoContrato,
  textoPendentes, textoRegistro,
} from '../../utils/cadastro';
import { fmtQuando } from '../../utils/acesso';
import { avisar } from '../../utils/toast';
import { FolhaStatus } from './FolhaStatus';
import { FolhaCancelar } from './FolhaCancelar';
import { HistoricoStatus } from './HistoricoStatus';
import { ResultadoCadastro } from './ResultadoCadastro';

const ICONES = { suspender: FiPauseCircle, reativar: FiPlayCircle, cancelar: FiXCircle, pendentes: FiCheckSquare };

/** { estado: carregando|ok|sumiu|erro, contrato, historico, erroHist, erro } + recarregar. */
function useContrato(contratoId, rodadaExterna = 0) {
  const [leitura, setLeitura] = useState({ estado: 'carregando', contrato: null, historico: null, erroHist: '', erro: '' });
  const [rodada, setRodada] = useState(0);

  useEffect(() => {
    if (!contratoId) return undefined;
    let vivo = true;
    const id = encodeURIComponent(contratoId);
    api.get(`/api/cadastro/contratos/${id}`)
      .then((r) => {
        if (!vivo) return;
        if (!r?.contrato || typeof r.contrato !== 'object') { setLeitura((l) => ({ ...l, estado: 'sumiu' })); return; }
        setLeitura((l) => ({ ...l, estado: 'ok', contrato: r.contrato, erro: '' }));
        api.get(`/api/cadastro/contratos/${id}/status?limite=20`)
          .then((h) => { if (vivo) setLeitura((l) => ({ ...l, historico: Array.isArray(h?.historico) ? h.historico : [], erroHist: '' })); })
          // Falhou a releitura: o historico antigo fica (com o aviso); sem nenhum, so o aviso.
          .catch((e) => { if (vivo) setLeitura((l) => ({ ...l, erroHist: e?.message || 'Erro na requisição' })); });
      })
      .catch((e) => {
        if (!vivo) return;
        if (cadastroIndisponivel(e)) setLeitura((l) => ({ ...l, estado: 'sumiu' }));
        // O historico depende do contrato: sem ele nao ha releitura do historico,
        // entao o historico nunca fica girando (o antigo fica; sem antigo, aviso).
        else {
          const msg = e?.message || 'Erro na requisição';
          setLeitura((l) => ({ ...l, estado: l.contrato ? 'ok' : 'erro', erro: msg, erroHist: l.historico ? l.erroHist : msg }));
        }
      });
    return () => { vivo = false; };
  }, [contratoId, rodada, rodadaExterna]);

  const recarregar = useCallback(() => {
    // O historico antigo fica na tela ate o novo chegar (nada de spinner eterno se a releitura falhar).
    setLeitura((l) => ({ ...l, erroHist: '', erro: '' }));
    setRodada((r) => r + 1);
  }, []);
  return { ...leitura, recarregar };
}

function Registro({ contrato, ponte }) {
  const b = badgeCadastro(contrato.status);
  const nosso = contrato.autoridade_registro === 'nosso';
  return (
    <>
      <p className="cad-status">
        <span className={`badge cad-status-badge ${b.classe}`}>{b.rotulo}</span>
        <span className={`badge badge-registro badge-registro--${nosso ? 'nosso' : 'sgp'}`}>{textoRegistro(contrato.autoridade_registro)}</span>
      </p>
      <dl className="acao-campos">
        <div><dt>Desde</dt><dd>{contrato.status_desde ? fmtQuando(contrato.status_desde) : SEM_DADO}</dd></div>
        <div><dt>Motivo</dt><dd>{contrato.motivo_status || contrato.motivo_status_sgp || SEM_DADO}</dd></div>
        <div><dt>Plano</dt><dd>{contrato.plano_nome || SEM_DADO}</dd></div>
        <div><dt>Vencimento</dt><dd>{contrato.vencimento_dia ? `dia ${contrato.vencimento_dia}` : SEM_DADO}</dd></div>
      </dl>
      <p className="cli-nota">
        {nosso
          ? 'O cadastro deste contrato é nosso: mudança feita no SGP aparece em "Pendências do cadastro", nunca sobrescreve sozinha.'
          : 'O cadastro deste contrato ainda é do SGP: o painel atualiza pela cópia.'}
        {' '}{notaRede(contrato.autoridade_rede, ponte)}
      </p>
      {contrato.cobranca_ligacao_em_revisao && (
        <div className="aviso aviso-alerta">
          <span className="aviso-corpo">A ligação deste contrato com a lista de cobrança está em revisão. Resolva em “Pendências do cadastro”.</span>
        </div>
      )}
      {contrato.divergencia_painel && (
        <p className="cli-nota">O painel mudou o status depois do SGP: a diferença está em “Pendências do cadastro”.</p>
      )}
    </>
  );
}

// `rodada`: a edicao por bloco (A3) mudou o contrato — relê. `onMudou`: este bloco
// mudou o status (a versao subiu) — a edicao por bloco relê o dela.
export function ContratoCadastro({ contratoId, rodada = 0, onMudou }) {
  const { estado, contrato, historico, erroHist, erro, recarregar } = useContrato(contratoId, rodada);
  const pode = usePode();
  const cad = useCadastroEstado(estado === 'ok');
  const [folha, setFolha] = useState(null); // { id, para }
  // Cada escrita e um resultado novo (chave propria): o estado do anterior
  // (ONU ja enviada, folha aberta) nao vaza para o proximo.
  const [resultado, setResultado] = useState(null); // { n, resposta }
  const [conflito, setConflito] = useState('');

  const feito = useCallback((r, rotulo) => {
    setFolha(null);
    setConflito('');
    setResultado((a) => (r ? { n: (a?.n || 0) + 1, resposta: r } : null));
    avisar(`${rotulo}: feito no cadastro.`, 'ok');
    recarregar();
    onMudou?.();
  }, [recarregar, onMudou]);

  const aoConflito = useCallback((texto) => {
    setFolha(null);
    setConflito(texto);
    recarregar();
  }, [recarregar]);

  if (!contratoId || estado === 'sumiu') return null;

  if (estado === 'carregando' || (estado === 'erro' && !contrato)) {
    return (
      <section className="acao-bloco cad-bloco" aria-label="Contrato no nosso cadastro">
        <div className="acao-bloco-cab"><h3 className="acao-bloco-titulo">Nosso cadastro</h3></div>
        {estado === 'carregando' ? <Spinner /> : (
          <div className="aviso aviso-erro">
            <span className="aviso-corpo">Não consegui ler o contrato no nosso cadastro.<span className="aviso-detalhe">{erro}</span></span>
            <button type="button" className="btn btn-fantasma acao-atualizar" onClick={recarregar}>Tentar de novo</button>
          </div>
        )}
      </section>
    );
  }

  // Sem o /estado (carregando ou falhou) nao se sabe a ponte nem as regras:
  // nenhum botao e nenhuma nota de acao; falhou, oferece "Tentar de novo".
  const estadoOk = cad.estado === 'ligado';
  const { botoes, nota } = estadoOk ? acoesDoContrato(contrato, { pode, estado: cad.dados }) : { botoes: [], nota: null };
  const pend = pendentesDoContrato(contrato);
  const ponte = cad.estado === 'ligado' ? cad.dados?.ponte_sgp_status === true : null;

  return (
    <section className="acao-bloco cad-bloco" aria-label="Contrato no nosso cadastro">
      <div className="acao-bloco-cab">
        <h3 className="acao-bloco-titulo">Nosso cadastro</h3>
        <button type="button" className="btn btn-fantasma acao-atualizar" onClick={recarregar}>
          <FiRefreshCw aria-hidden="true" /> Atualizar
        </button>
      </div>

      <Registro contrato={contrato} ponte={ponte} />
      {erro && <div className="aviso aviso-erro" role="alert">{erro}</div>}
      {conflito && <div className="aviso aviso-alerta" role="alert"><span className="aviso-corpo">{conflito}</span></div>}

      {contrato.status === 'cancelado' && pend.algum && (
        <div className="aviso aviso-alerta">
          <span className="aviso-corpo">Cancelado, mas ainda falta: {textoPendentes(pend)}.</span>
        </div>
      )}

      {resultado && <ResultadoCadastro key={resultado.n} resposta={resultado.resposta} contratoId={String(contrato.id)} onFechar={() => setResultado(null)} />}

      {botoes.length > 0 && (
        <div className="acao-lista">
          {botoes.map((b) => {
            const Icone = ICONES[b.id];
            return (
              <button
                key={b.id} type="button" className={`acao-btn acao-btn--${b.tom}`}
                onClick={() => { setConflito(''); setFolha({ id: b.id, para: b.para }); }}
              >
                {Icone && <Icone aria-hidden="true" />}
                {b.rotulo}
              </button>
            );
          })}
        </div>
      )}
      {nota && <p className="cli-nota">{nota}</p>}
      {cad.estado === 'carregando' && <p className="cli-nota" role="status">Conferindo o que dá para fazer neste contrato…</p>}
      {cad.estado === 'erro' && (
        <div className="aviso aviso-erro">
          <span className="aviso-corpo">Não consegui conferir as regras do cadastro: as ações ficam escondidas.</span>
          <button type="button" className="btn btn-fantasma acao-atualizar" onClick={cad.tentar}>Tentar de novo</button>
        </div>
      )}

      <h4 className="cli-sub">Histórico de status</h4>
      <HistoricoStatus historico={historico} erro={erroHist} onTentar={recarregar} />

      {folha && (folha.id === 'cancelar' || folha.id === 'pendentes') && (
        <FolhaCancelar
          contrato={contrato}
          onFechar={() => setFolha(null)}
          onFeito={(r) => feito(r, folha.id === 'pendentes' ? 'Efeitos pendentes' : 'Cancelamento')}
          onConflito={aoConflito}
        />
      )}
      {folha && (folha.id === 'suspender' || folha.id === 'reativar') && (
        <FolhaStatus
          contrato={contrato}
          para={folha.para}
          onFechar={() => setFolha(null)}
          onFeito={(r) => feito(r, folha.id === 'suspender' ? 'Suspensão' : 'Reativação')}
          onConflito={aoConflito}
        />
      )}
    </section>
  );
}
