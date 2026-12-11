// src/components/atendimento/GavetaOcorrencia.jsx — a ocorrencia aberta em gaveta.
//
// Aberta por `?oc=<id>` na URL (voltar fecha, link abre). Mesmo desenho e
// movimento da ficha do cliente (`.cli-ficha`: 600px, tela cheia no celular,
// entra 240ms e fecha sem animar — degrau que ja existe). Cabecalho com
// protocolo, status, prioridade e prazo; depois quem entrou em contato (link
// para a ficha), o relato, o que fazer (so `ocorrencia.gerenciar`), comentar
// (`ocorrencia.abrir`) e a linha do tempo. O SSE `ocorrencias` relê com 10 s
// de espera; resposta de outra ocorrencia (troca rapida de `?oc=`) e descartada.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiX, FiArrowRight } from 'react-icons/fi';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { useAoMudarRecurso } from '../../hooks/useSSEData';
import { avisar } from '../../utils/toast';
import {
  classePrioridade, classeStatus, estadoPrazo, fmtQuando, linkFicha, nomeDe, pedeReler, quemLigou,
  rotuloPrioridade, rotuloStatus, textoErroAtd,
} from '../../utils/atendimento';
import { AcoesOcorrencia, usePessoasAtendimento } from './AcoesOcorrencia';
import { Comentar, LinhaDoTempo } from './LinhaDoTempo';
import { OsDaOcorrencia } from '../os/OsDaOcorrencia';

const ESPERA_SSE_MS = 10000;

function useOcorrencia(id) {
  const [lido, setLido] = useState({ id: null, dados: null, erro: null });
  const [rodada, setRodada] = useState(0);
  useEffect(() => {
    let vivo = true;
    api.get(`/api/atendimento/ocorrencias/${encodeURIComponent(id)}`)
      .then((r) => { if (vivo) setLido({ id, dados: r, erro: null }); })
      .catch((e) => { if (vivo) setLido((a) => ({ id, dados: a.id === id ? a.dados : null, erro: e })); });
    return () => { vivo = false; };
  }, [id, rodada]);
  const reler = useCallback(() => setRodada((n) => n + 1), []);
  const valido = lido.id === id;
  return { dados: valido ? lido.dados : null, erro: valido ? lido.erro : null, carregando: !valido, reler };
}

// Foco preso na gaveta (Tab circula), Escape fecha — como a ficha do cliente.
export function usePrenderFoco(aside, aoFechar) {
  const fechar = useRef(aoFechar);
  useEffect(() => { fechar.current = aoFechar; }, [aoFechar]);
  useEffect(() => {
    const anterior = document.activeElement;
    const tecla = (e) => {
      if (e.key === 'Escape') { fechar.current(); return; }
      if (e.key !== 'Tab' || !aside.current) return;
      const itens = [...aside.current.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')];
      if (!itens.length) return;
      const primeiro = itens[0];
      const ultimo = itens[itens.length - 1];
      const ativo = document.activeElement;
      if (!aside.current.contains(ativo)) { e.preventDefault(); primeiro.focus(); }
      else if (e.shiftKey && ativo === primeiro) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && ativo === ultimo) { e.preventDefault(); primeiro.focus(); }
    };
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('keydown', tecla);
      if (anterior && typeof anterior.focus === 'function') anterior.focus();
    };
  }, [aside]);
}

const TEXTO_RASCUNHO = 'Tem um comentário escrito e não gravado. Fechar mesmo assim?';
const podeFechar = (aside) => !aside?.querySelector('[data-edicao-aberta]') || window.confirm(TEXTO_RASCUNHO);

export function GavetaOcorrencia({ id, config, eu, pode, onFechar, onMudou }) {
  const { dados, erro, carregando, reler } = useOcorrencia(id);
  const [msg, setMsg] = useState(null); // { id, tom: 'alerta'|'erro', texto }
  const [ocupado, setOcupado] = useState(false);
  const aside = useRef(null);
  const botaoFechar = useRef(null);
  const fecharSeLivre = useCallback(() => { if (podeFechar(aside.current)) onFechar(); }, [onFechar]);
  usePrenderFoco(aside, fecharSeLivre);
  useEffect(() => { botaoFechar.current?.focus(); }, [id]);
  useAoMudarRecurso('ocorrencias', reler, { debounceMs: ESPERA_SSE_MS });

  const oc = dados?.ocorrencia || null;
  const gerencia = pode('ocorrencia.gerenciar');
  const pessoas = usePessoasAtendimento(gerencia && pode('usuarios.gerenciar'));

  // Uma escrita: grava, troca o item da fila, relê eventos. 409 de versao ou de
  // transicao relê a ocorrencia e diz o porque.
  const escrever = useCallback(async (fazer, { aviso, naFolha = false } = {}) => {
    setOcupado(true);
    setMsg(null);
    try {
      const r = await fazer();
      if (r?.ocorrencia) onMudou?.(r.ocorrencia);
      if (aviso) avisar(aviso);
      reler();
      return { ok: true };
    } catch (e) {
      const texto = textoErroAtd(e);
      if (pedeReler(e)) {
        reler();
        setMsg({ id, tom: 'alerta', texto });
        return { ok: false, reler: true, texto };
      }
      if (!naFolha) setMsg({ id, tom: 'erro', texto });
      return { ok: false, reler: false, texto };
    } finally {
      setOcupado(false);
    }
  }, [id, onMudou, reler]);

  const prazo = estadoPrazo(oc);
  const ficha = linkFicha(oc?.contrato_id);
  const comenta = pode('ocorrencia.abrir');
  const aviso = msg && msg.id === id ? msg : null;

  return (
    <div className="cli-ficha-veu" onMouseDown={(e) => { if (e.target === e.currentTarget) fecharSeLivre(); }}>
      <aside ref={aside} className="cli-ficha" role="dialog" aria-modal="true" aria-label={oc?.protocolo ? `Ocorrência ${oc.protocolo}` : 'Ocorrência'}>
        <header className="cli-ficha-cab">
          <div className="cli-ficha-titulo">
            <span className="cli-ficha-rotulo">Ocorrência</span>
            <h2 className="cli-ficha-nome">{oc?.protocolo || (carregando ? 'Carregando…' : 'Ocorrência')}</h2>
            {oc && (
              <span className="cli-ficha-sub">
                <span className={classeStatus(oc.status)}>{rotuloStatus(oc.status)}</span>
                <span className={classePrioridade(oc.prioridade)}>{rotuloPrioridade(oc.prioridade)}</span>
                <span className="cli-nota">{prazo.texto}</span>
              </span>
            )}
          </div>
          <div className="cli-ficha-botoes">
            <button ref={botaoFechar} type="button" className="cli-ficha-fechar" onClick={fecharSeLivre} aria-label="Fechar ocorrência">
              <FiX aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="cli-ficha-corpo">
          {carregando && <Spinner />}
          {erro && !oc && (
            <div className="ed-bloco">
              <div className="aviso aviso-erro">
                <span className="aviso-corpo">{erro.status === 404 ? 'Esta ocorrência não existe ou está fora do seu acesso.' : `Não consegui abrir a ocorrência. ${textoErroAtd(erro)}`}</span>
                {erro.status !== 404 && <button type="button" className="btn btn-fantasma btn-pequeno" onClick={reler}>Tentar de novo</button>}
              </div>
            </div>
          )}
          {aviso && (
            <div className="ed-bloco">
              <div className={`aviso aviso-${aviso.tom}`} role="status"><span className="aviso-corpo">{aviso.texto}</span></div>
            </div>
          )}

          {oc && (
            <>
              <section className="ed-bloco" aria-labelledby="atd-quem-titulo">
                <div className="ed-bloco-cab">
                  <h3 className="ed-bloco-titulo" id="atd-quem-titulo">{quemLigou(oc)}</h3>
                </div>
                {ficha && (
                  <Link className="cad-link" to={ficha}>Abrir ficha do contrato {oc.contrato_id} <FiArrowRight aria-hidden="true" /></Link>
                )}
                <p className="ed-anotacao-texto">{oc.descricao}</p>
                {(oc.classificacoes || []).length > 0 && (
                  <div className="a5-item-meta mt-2" aria-label="Classificações">
                    {oc.classificacoes.map((t) => <span key={t} className="ed-etiqueta">{nomeDe(config?.classificacoes, t)}</span>)}
                  </div>
                )}
                <dl className="ed-dl mt-2">
                  {oc.contato?.telefone && <div className="ed-dl-linha"><dt>Telefone</dt><dd className="cli-mono">{oc.contato.telefone}</dd></div>}
                  <div className="ed-dl-linha"><dt>Tipo</dt><dd>{nomeDe(config?.tipos, oc.tipo)}</dd></div>
                  <div className="ed-dl-linha"><dt>Setor</dt><dd>{nomeDe(config?.setores, oc.setor)}</dd></div>
                  <div className="ed-dl-linha"><dt>POP</dt><dd>{oc.pop || 'Sem POP'}</dd></div>
                  <div className="ed-dl-linha"><dt>Responsável</dt><dd>{oc.responsavel_nome || 'Ninguém ainda'}</dd></div>
                  <div className="ed-dl-linha"><dt>Chegou por</dt><dd>{nomeDe(config?.origens, oc.origem)}{oc.conversa_numero ? ` · conversa ${oc.conversa_numero}` : ''}</dd></div>
                  <div className="ed-dl-linha"><dt>Aberta</dt><dd>{fmtQuando(oc.criada_em)} por {oc.criada_por?.nome || 'painel'}</dd></div>
                  {oc.obs_interna && <div className="ed-dl-linha"><dt>Obs. interna</dt><dd className="ed-anotacao-texto">{oc.obs_interna}</dd></div>}
                  {oc.solucao && <div className="ed-dl-linha"><dt>Solução</dt><dd className="ed-anotacao-texto">{oc.solucao}</dd></div>}
                  {oc.motivo_cancelamento && <div className="ed-dl-linha"><dt>Motivo</dt><dd className="ed-anotacao-texto">{oc.motivo_cancelamento}</dd></div>}
                </dl>
              </section>

              {gerencia && oc.em_aberto !== false && (
                <AcoesOcorrencia key={oc.id} oc={oc} config={config} eu={eu} pessoas={pessoas} escrever={escrever} ocupado={ocupado} />
              )}

              {/* Fatia E2: as OS da ocorrencia e o "Gerar OS" (some com as OS desligadas). */}
              <OsDaOcorrencia key={`os-${oc.id}`} oc={oc} eu={eu} pode={pode} onGerada={reler} />

              <section className="ed-bloco" aria-labelledby="atd-tempo-titulo">
                <div className="ed-bloco-cab"><h3 className="ed-bloco-titulo" id="atd-tempo-titulo">Linha do tempo</h3></div>
                {comenta && <Comentar key={oc.id} oc={oc} onGravou={reler} />}
                <LinhaDoTempo eventos={dados.eventos} cortados={dados.eventos_cortados} config={config} />
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
