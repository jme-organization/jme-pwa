// src/components/cadastro/Recolhimentos.jsx — aba "Recolhimentos": buscar o
// equipamento na casa do cliente depois de um cancelamento (decisao 2 do dono:
// por enquanto uma tarefa simples). Concluir pede so uma nota opcional.
// Fatia E4 (OS_ENABLED): botao "Gerar OS de retirada" (`POST /atendimento/recolhimentos/:id/os`).
// Com OS desligada no servidor, tudo fica exatamente como antes.
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { useEu, usePode } from '../../contexts/AuthContext';
import { useOsEstado } from '../../hooks/useOsEstado';
import { usePessoasOs } from '../../hooks/useOs';
import { Folha } from './Folha';
import { Segmentado } from '../novoCliente/Campos';
import { EscolherEquipe } from '../os/EscolherEquipe';
import { AvisoSobreposicao, ErroFolha, TIMEOUT_OS_MS } from '../os/comum';
import { ESTADOS_RECOLHER, textoEquipamentos } from '../../utils/cadastro';
import { fmtQuando } from '../../utils/acesso';
import { linkFicha } from '../../utils/rede';
import { novaChave } from '../../utils/acoesRede';
import { PRIORIDADES, rotuloPrioridade } from '../../utils/atendimento';
import {
  JANELAS, corpoGerarAtalhoOs, errosGerarAtalhoOs, hojeBrt, linkOs, nomesDaEquipe, rotuloStatusOs, somarDias,
  textoErroOs, urlSondaOs,
} from '../../utils/os';
import { avisar } from '../../utils/toast';
import { AvisoCortada, Concluir, FiltroEstado, useFila } from './Tarefas';

const OPCOES = [{ id: 'concluir', rotulo: 'Equipamento recolhido', corpo: {}, classe: 'btn-info' }];

const textoComodato = (n) => (n === 1 ? '1 equipamento' : `${n} equipamentos`);

// Fatia A5: recolhimento que leva equipamento em comodato. Concluir NAO devolve o
// comodato sozinho (decisao 7 do dono): quem recolheu confirma o que voltou.
function comodatoDoItem(it) {
  const n = Array.isArray(it?.comodato_ids) ? it.comodato_ids.length : 0;
  if (!n) return null;
  return {
    campo: 'comodato_devolvido',
    rotulo: `Equipamento devolvido (${textoComodato(n)} em comodato)`,
    dica: 'marque só se voltou mesmo: o comodato do contrato fica como devolvido',
  };
}

function FolhaGerarOsRetirada({ item, onGerada, onFechar }) {
  const hoje = hojeBrt();
  const pessoas = usePessoasOs(true, item.pop_id || item.pop || '') || [];
  const [f, setF] = useState({ prioridade: '', descricao: '', tecnico: '', auxiliares: [], agendar: false, data: hoje, janela: 'manha', hora: '' });
  const [chave, setChave] = useState(() => `rec-${novaChave()}`);
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [osExistente, setOsExistente] = useState(null);
  const [reusada, setReusada] = useState(false);
  const erros = errosGerarAtalhoOs(f, { hoje });
  const campo = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const gerar = async () => {
    setTentou(true);
    if (Object.keys(erros).length || enviando) return;
    setEnviando(true);
    setErro('');
    setOsExistente(null);
    setReusada(false);
    try {
      const r = await api.post(`/api/atendimento/recolhimentos/${encodeURIComponent(item.id)}/os`, corpoGerarAtalhoOs(f, chave), TIMEOUT_OS_MS);
      avisar(r?.repetido ? 'Essa OS de retirada já tinha sido gerada.' : 'OS de retirada gerada.', 'ok');
      onGerada(r);
    } catch (e) {
      if (e?.corpo?.codigo === 'chave_reusada') {
        setReusada(true);
        setErro('Este pedido já gerou uma OS com outros dados. Para gerar outra, toque em "Nova OS".');
      } else {
        if (e?.corpo?.codigo === 'recolhimento_com_os' && e?.corpo?.os_id) {
          setOsExistente({ id: e.corpo.os_id, numero: e.corpo.numero || e.corpo.os_id });
        }
        setErro(textoErroOs(e));
      }
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Folha
      titulo="Gerar OS de retirada"
      frase={`Contrato ${item.contrato_id}: cria a ocorrência e a OS de retirada ligadas a este recolhimento. Concluir a OS fecha o recolhimento junto.`}
      ocupado={enviando} onFechar={onFechar} id="rec-gerar-os" fixa
    >
      <div className="wiz-campo">
        <label className="wiz-rotulo" htmlFor="rec-os-pri">Prioridade</label>
        <select id="rec-os-pri" className="entrada" value={f.prioridade} onChange={campo('prioridade')}>
          <option value="">Padrão do tipo</option>
          {PRIORIDADES.map((p) => <option key={p} value={p}>{rotuloPrioridade(p)}</option>)}
        </select>
      </div>
      <div className="wiz-campo">
        <label className="wiz-rotulo" htmlFor="rec-os-desc">Observação para a visita (opcional)</label>
        <textarea id="rec-os-desc" className="entrada" rows={2} maxLength={2000} value={f.descricao} onChange={campo('descricao')}
          placeholder="Ex.: buscar ONU e fonte no portão" />
      </div>
      <EscolherEquipe pessoas={pessoas} valor={f} onMudar={(eq) => setF({ ...f, ...eq })} idBase="rec-os" rotuloVazio="Sem técnico por enquanto"
        erro={tentou ? erros.tecnico : null} />
      <label className="marcavel wiz-marcavel">
        <input type="checkbox" checked={f.agendar} onChange={(e) => setF({ ...f, agendar: e.target.checked })} />
        Agendar agora
      </label>
      {f.agendar && (
        <>
          <div className="wiz-grade">
            <div className="wiz-campo">
              <label className="wiz-rotulo" htmlFor="rec-os-data">Dia</label>
              <input id="rec-os-data" type="date" className="entrada" min={hoje} max={somarDias(hoje, 180)} value={f.data} onChange={campo('data')}
                aria-invalid={tentou && erros.data ? true : undefined} />
              {tentou && erros.data && <div className="wiz-erro">{erros.data}</div>}
            </div>
            {f.janela === 'horario' && (
              <div className="wiz-campo">
                <label className="wiz-rotulo" htmlFor="rec-os-hora">Hora</label>
                <input id="rec-os-hora" type="time" className="entrada" value={f.hora} onChange={campo('hora')} aria-invalid={tentou && erros.hora ? true : undefined} />
                {tentou && erros.hora && <div className="wiz-erro">{erros.hora}</div>}
              </div>
            )}
          </div>
          <div className="wiz-campo">
            <span className="wiz-rotulo" id="rec-os-janela-rotulo">Janela</span>
            <Segmentado rotuloId="rec-os-janela-rotulo" opcoes={JANELAS} valor={f.janela} onEscolher={(v) => setF({ ...f, janela: v })} id="rec-os-janela" />
          </div>
        </>
      )}
      <ErroFolha texto={erro} />
      {osExistente && (
        <p><Link className="cad-link" to={linkOs(osExistente.id)}>Abrir {osExistente.numero} <FiArrowRight aria-hidden="true" /></Link></p>
      )}
      <div className="acao-folha-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={enviando}>Voltar</button>
        {reusada
          ? <button type="button" className="btn btn-primario ed-btn" onClick={() => { setChave(`rec-${novaChave()}`); setReusada(false); setErro(''); }}>Nova OS</button>
          : <button type="button" className="btn btn-primario ed-btn" disabled={enviando} onClick={gerar}>{enviando ? 'Gerando…' : 'Gerar OS de retirada'}</button>}
      </div>
    </Folha>
  );
}

export function Recolhimentos() {
  const eu = useEu();
  const pode = usePode();
  const [estado, setEstado] = useState('aberto');
  const { itens, erro, cortada, carregar } = useFila('/api/cadastro/recolhimentos', estado);
  const [aviso, setAviso] = useState('');
  const [folhaItem, setFolhaItem] = useState(null);
  const [osGerada, setOsGerada] = useState(null);
  const opera = pode('atendimento.operar');
  const despacha = pode('os.despachar');
  const veOs = pode('os.ver') || despacha;
  const estadoOs = useOsEstado(!eu?.backendAntigo && veOs ? urlSondaOs(pode) : null);
  const osLigada = estadoOs.estado === 'ligado';

  const aoFeito = (texto, problema) => {
    if (texto) avisar(texto, 'ok');
    setAviso(problema || '');
    carregar();
  };

  const aoGerarOs = (r) => {
    setFolhaItem(null);
    setOsGerada(r);
    setAviso('');
    carregar();
  };

  return (
    <div>
      <div className="eq-topo">
        <FiltroEstado rotulo="Quais recolhimentos" opcoes={ESTADOS_RECOLHER} valor={estado} onEscolher={(v) => { setAviso(''); setOsGerada(null); setEstado(v); }} />
      </div>
      {aviso && <div className="aviso aviso-alerta mb-3" role="alert"><span className="aviso-corpo">{aviso}</span></div>}
      {osGerada?.os && (
        <div className="mb-3">
          <div className="aviso aviso-info" role="status">
            <span className="aviso-corpo">
              OS de retirada {osGerada.os.numero || osGerada.os.id} {osGerada.repetido ? 'já existia' : 'gerada'} ({rotuloStatusOs(osGerada.os.status)}).{' '}
              {veOs && <Link className="cad-link" to={linkOs(osGerada.os.id)}>Abrir OS <FiArrowRight aria-hidden="true" /></Link>}
            </span>
          </div>
          <AvisoSobreposicao lista={osGerada.sobreposicao} nomes={nomesDaEquipe(osGerada.os)} />
        </div>
      )}
      {erro && (
        <div className="aviso aviso-erro mb-3">
          <span className="aviso-corpo">Não consegui ler os recolhimentos.<span className="aviso-detalhe">{erro}</span></span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={carregar}>Tentar de novo</button>
        </div>
      )}
      {itens === null && <Spinner />}
      <AvisoCortada cortada={cortada} />
      {itens && !erro && itens.length === 0 && (
        <div className="vazio">
          <div className="vazio-emoji">📦</div>
          <div>{estado === 'aberto' ? 'Nenhum equipamento para recolher.' : 'Nenhum recolhimento concluído ainda.'}</div>
          <div className="vazio-dica">Quem cancela um contrato pode abrir o recolhimento; ele aparece aqui.</div>
        </div>
      )}
      {itens && itens.length > 0 && (
        <ul className="cad-lista">
          {itens.map((it) => (
            <li key={it.id} className="cad-item">
              <div className="ped-cab">
                <span className="ped-quem">Recolher equipamento</span>
                <Link className="cad-link" to={linkFicha(it.contrato_id, 'contrato')}>
                  Contrato {it.contrato_id} <FiArrowRight aria-hidden="true" />
                </Link>
                <time className="aud-quando" dateTime={it.criado_em || undefined}>{fmtQuando(it.criado_em)}</time>
              </div>
              <div className="ped-o-que">{textoEquipamentos(it.equipamentos)}</div>
              <div className="aud-meta">
                {it.motivo && <span>{it.motivo === 'cancelamento' ? 'por cancelamento' : it.motivo}</span>}
                {it.criado_por && <span>aberto por <span className="aud-quem">{it.criado_por}</span></span>}
                {it.concluido_por && <span>recolhido por <span className="aud-quem">{it.concluido_por}</span> em {fmtQuando(it.concluido_em)}</span>}
              </div>
              {it.nota && <blockquote className="ped-motivo">{it.nota}</blockquote>}
              {Array.isArray(it.comodato_devolvidos) && it.comodato_devolvidos.length > 0 && (
                <div className="aud-meta"><span>{textoComodato(it.comodato_devolvidos.length)} devolvido no comodato</span></div>
              )}
              {it.os_id && estadoOs.estado !== 'desligado' && (
                <div className="aud-meta">
                  {osLigada && veOs
                    ? <Link className="cad-link" to={linkOs(it.os_id)}>OS de retirada {it.os_numero || it.os_id} <FiArrowRight aria-hidden="true" /></Link>
                    : <span>OS de retirada {it.os_numero || it.os_id}</span>}
                </div>
              )}
              {it.estado === 'aberto' && osLigada && despacha && !it.os_id && (
                <div className="cad-acoes">
                  <button type="button" className="btn btn-primario cad-btn" onClick={() => setFolhaItem(it)}>
                    Gerar OS de retirada
                  </button>
                </div>
              )}
              {it.estado === 'aberto' && opera && (
                <Concluir
                  url={`/api/cadastro/recolhimentos/${encodeURIComponent(it.id)}/concluir`}
                  opcoes={OPCOES}
                  onFeito={aoFeito}
                  marcavel={comodatoDoItem(it)}
                  aviso={it.os_id && estadoOs.estado !== 'desligado' ? (
                    <>
                      Há OS de retirada aberta ({it.os_numero || it.os_id}). Concluir por aqui fecha só o recolhimento e não encerra a OS
                      {osLigada && veOs && (
                        <>
                          {' · '}
                          <Link className="cad-link" to={linkOs(it.os_id)}>Abrir OS <FiArrowRight aria-hidden="true" /></Link>
                        </>
                      )}
                      .
                    </>
                  ) : null}
                  textoFeito={(_, { marcado } = {}) => `Contrato ${it.contrato_id}: equipamento recolhido${marcado ? ' e devolvido no comodato' : ''}.`}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {folhaItem && <FolhaGerarOsRetirada item={folhaItem} onGerada={aoGerarOs} onFechar={() => setFolhaItem(null)} />}
    </div>
  );
}
