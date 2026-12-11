// src/components/os/OsDaOcorrencia.jsx — bloco "Ordens de serviço" na gaveta da
// ocorrencia: as OS dela e o "Gerar OS" (so `os.despachar`).
//
// Com as OS desligadas no servidor (404 `os_desligada`) o bloco NAO aparece e
// a gaveta da ocorrencia segue igual a da E1. A OS so nasce de ocorrencia em
// aberto e com contrato (endereco e POP saem do contrato, no servidor). Tecnico
// e agenda sao opcionais: com os dois, ela ja nasce agendada. A `chave` nasce
// uma vez por OS que se quer gerar e vale ate o servidor confirmar (ou ate a
// pessoa tocar em "Nova OS"): fechar a folha, mudar um campo ou a rede cair no
// meio nunca gera duas OS. Se a primeira ja tinha gravado com outros dados, o
// servidor diz `chave_reusada` e a folha oferece "Nova OS". O SSE `os` relê a
// lista do bloco (30 s de espera) enquanto ele esta na tela.
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import { api } from '../../api/client';
import { Folha } from '../cadastro/Folha';
import { Segmentado } from '../novoCliente/Campos';
import { useOsEstado } from '../../hooks/useOsEstado';
import { usePessoasOs } from '../../hooks/useOs';
import { novaChave } from '../../utils/acoesRede';
import { useAoMudarRecurso } from '../../hooks/useSSEData';
import { avisar } from '../../utils/toast';
import { PRIORIDADES, rotuloPrioridade } from '../../utils/atendimento';
import {
  JANELAS, MOTIVOS_OS, classeStatusOs, corpoGerarOs, errosGerarOs, hojeBrt, linkOs, nomesDaEquipe, rotuloAgenda,
  rotuloMotivoOs, rotuloStatusOs, somarDias, tecnicosConhecidos, textoErroOs, urlListaOs, urlSondaOs,
} from '../../utils/os';
import { EscolherEquipe } from './EscolherEquipe';
import { AvisoSobreposicao, ErroFolha, TIMEOUT_OS_MS } from './comum';

function FolhaGerarOs({ oc, pessoas, chave, onNovaChave, onGerada, onFechar }) {
  const hoje = hojeBrt();
  const [f, setF] = useState({ motivo: '', prioridade: '', descricao: '', tecnico: '', auxiliares: [], agendar: false, data: hoje, janela: 'manha', hora: '' });
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [reusada, setReusada] = useState(false);
  const erros = errosGerarOs(f, { hoje });
  const campo = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const gerar = async () => {
    setTentou(true);
    if (Object.keys(erros).length || enviando) return;
    setEnviando(true);
    setErro('');
    setReusada(false);
    try {
      const r = await api.post(`/api/atendimento/ocorrencias/${encodeURIComponent(oc.id)}/os`, corpoGerarOs(f, chave), TIMEOUT_OS_MS);
      avisar(r?.repetido ? 'Essa OS já tinha sido gerada' : 'OS gerada');
      onGerada(r);
    } catch (e) {
      if (e?.corpo?.codigo === 'chave_reusada') {
        setReusada(true);
        setErro('A OS deste pedido já foi gerada com outros dados: confira a lista. Para gerar outra, toque em "Nova OS".');
      } else {
        setErro(textoErroOs(e));
      }
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Folha titulo="Gerar OS" frase="A visita nasce desta ocorrência. Endereço e POP vêm do contrato. Técnico e agenda podem ficar para depois."
      ocupado={enviando} onFechar={onFechar} id="os-gerar">
      <div className="wiz-grade">
        <div className="wiz-campo">
          <label className="wiz-rotulo" htmlFor="os-gerar-motivo">Motivo</label>
          <select id="os-gerar-motivo" className="entrada" value={f.motivo} onChange={campo('motivo')} aria-invalid={tentou && erros.motivo ? true : undefined}>
            <option value="">Escolha…</option>
            {MOTIVOS_OS.map((m) => <option key={m} value={m}>{rotuloMotivoOs(m)}</option>)}
          </select>
          {tentou && erros.motivo && <div className="wiz-erro">{erros.motivo}</div>}
        </div>
        <div className="wiz-campo">
          <label className="wiz-rotulo" htmlFor="os-gerar-pri">Prioridade</label>
          <select id="os-gerar-pri" className="entrada" value={f.prioridade} onChange={campo('prioridade')}>
            <option value="">A da ocorrência ({rotuloPrioridade(oc.prioridade)})</option>
            {PRIORIDADES.map((p) => <option key={p} value={p}>{rotuloPrioridade(p)}</option>)}
          </select>
        </div>
      </div>
      <div className="wiz-campo">
        <label className="wiz-rotulo" htmlFor="os-gerar-desc">O que fazer na visita (opcional)</label>
        <textarea id="os-gerar-desc" className="entrada" rows={3} maxLength={2000} value={f.descricao} onChange={campo('descricao')}
          placeholder={oc.descricao ? `Vazio = o relato da ocorrência: ${oc.descricao.slice(0, 80)}` : 'Ex.: trocar o conector da CTO'} />
      </div>
      <EscolherEquipe pessoas={pessoas} valor={f} onMudar={(eq) => setF({ ...f, ...eq })} idBase="os-gerar" rotuloVazio="Sem técnico por enquanto"
        erro={tentou ? erros.tecnico : null} />
      <label className="marcavel wiz-marcavel">
        <input type="checkbox" checked={f.agendar} onChange={(e) => setF({ ...f, agendar: e.target.checked })} />
        Agendar agora
      </label>
      {f.agendar && (
        <>
          <div className="wiz-grade">
            <div className="wiz-campo">
              <label className="wiz-rotulo" htmlFor="os-gerar-data">Dia</label>
              <input id="os-gerar-data" type="date" className="entrada" min={hoje} max={somarDias(hoje, 180)} value={f.data} onChange={campo('data')}
                aria-invalid={tentou && erros.data ? true : undefined} />
              {tentou && erros.data && <div className="wiz-erro">{erros.data}</div>}
            </div>
            {f.janela === 'horario' && (
              <div className="wiz-campo">
                <label className="wiz-rotulo" htmlFor="os-gerar-hora">Hora</label>
                <input id="os-gerar-hora" type="time" className="entrada" value={f.hora} onChange={campo('hora')} aria-invalid={tentou && erros.hora ? true : undefined} />
                {tentou && erros.hora && <div className="wiz-erro">{erros.hora}</div>}
              </div>
            )}
          </div>
          <div className="wiz-campo">
            <span className="wiz-rotulo" id="os-gerar-janela-rotulo">Janela</span>
            <Segmentado rotuloId="os-gerar-janela-rotulo" opcoes={JANELAS} valor={f.janela} onEscolher={(v) => setF({ ...f, janela: v })} id="os-gerar-janela" />
          </div>
        </>
      )}
      <ErroFolha texto={erro} />
      <div className="acao-folha-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={enviando}>Voltar</button>
        {reusada
          ? <button type="button" className="btn btn-primario ed-btn" onClick={() => { onNovaChave(); setReusada(false); setErro(''); }}>Nova OS</button>
          : <button type="button" className="btn btn-primario ed-btn" disabled={enviando} onClick={gerar}>{enviando ? 'Gerando…' : 'Gerar OS'}</button>}
      </div>
    </Folha>
  );
}

function useOsDaOcorrencia(oc, ativo) {
  const ids = Array.isArray(oc?.os_ids) ? oc.os_ids.join(',') : '';
  const [lido, setLido] = useState({ chave: null, itens: [], erro: null });
  const [rodada, setRodada] = useState(0);
  const chave = `${oc?.id}|${ids}`;
  const reler = useCallback(() => setRodada((n) => n + 1), []);
  useAoMudarRecurso('os', reler, { debounceMs: 30000, maxEsperaMs: 30000, ativo: Boolean(ativo && ids) });
  useEffect(() => {
    if (!ativo || !ids) return undefined;
    let vivo = true;
    api.get(urlListaOs({ status: 'todas', ocorrencia: oc.id, limite: 20 }))
      .then((r) => { if (vivo) setLido({ chave, itens: Array.isArray(r?.itens) ? r.itens : [], erro: null }); })
      .catch((e) => { if (vivo) setLido({ chave, itens: [], erro: e }); });
    return () => { vivo = false; };
  }, [ativo, ids, oc?.id, chave, rodada]);
  return lido.chave === chave ? lido : { chave, itens: [], erro: null, carregando: Boolean(ativo && ids) };
}

export function OsDaOcorrencia({ oc, eu, pode, onGerada }) {
  const estado = useOsEstado(eu?.backendAntigo ? null : urlSondaOs(pode));
  const ligado = estado.estado === 'ligado';
  const ve = pode('os.ver');
  const despacha = pode('os.despachar');
  const lista = useOsDaOcorrencia(oc, ligado && ve);
  const pessoasApi = usePessoasOs(ligado && despacha, oc.pop_id || oc.pop || '');
  const [folha, setFolha] = useState(false);
  const [gerada, setGerada] = useState(null); // resposta do POST
  // Chave da OS que se quer gerar: vale ate o servidor confirmar ou "Nova OS".
  const [chave, setChave] = useState(() => `os-${novaChave()}`);
  const novaChaveOs = () => setChave(`os-${novaChave()}`);

  if (!ligado || (!ve && !despacha)) return null;
  const pessoas = tecnicosConhecidos({ pessoas: pessoasApi, itens: lista.itens, eu, euExecuta: pode('os.executar') });
  const podeGerar = despacha && oc.em_aberto !== false;
  const aoGerar = (r) => { novaChaveOs(); setFolha(false); setGerada(r); onGerada?.(r); };

  return (
    <section className="ed-bloco" aria-labelledby="atd-os-titulo">
      <div className="ed-bloco-cab">
        <h3 className="ed-bloco-titulo" id="atd-os-titulo">Ordens de serviço</h3>
        {podeGerar && oc.contrato_id && <button type="button" className="btn btn-primario cad-btn" onClick={() => setFolha(true)}>Gerar OS</button>}
      </div>
      {podeGerar && !oc.contrato_id && <p className="cli-nota">Para gerar OS, a ocorrência precisa estar ligada a um contrato (endereço e POP vêm dele).</p>}
      {gerada?.os && (
        <>
          <div className="aviso aviso-info" role="status">
            <span className="aviso-corpo">
              {gerada.os.numero} {gerada.repetido ? 'já existia' : 'gerada'} ({rotuloStatusOs(gerada.os.status)}).{' '}
              {ve && <Link className="cad-link" to={linkOs(gerada.os.id)}>Abrir OS <FiArrowRight aria-hidden="true" /></Link>}
            </span>
          </div>
          <AvisoSobreposicao lista={gerada.sobreposicao} nomes={nomesDaEquipe(gerada.os)} />
        </>
      )}
      {lista.erro && <p className="cli-nota">Não consegui ler as OS desta ocorrência. {textoErroOs(lista.erro)}</p>}
      {lista.itens.length > 0 && (
        <ul className="a5-lista">
          {lista.itens.map((os) => (
            <li key={os.id} className="a5-item">
              <div className="a5-item-cab">
                <div className="a5-item-texto">
                  <span className="a5-item-titulo">{os.numero} · {rotuloMotivoOs(os.motivo)}</span>
                  <span className="a5-item-meta">{rotuloAgenda(os.agenda)} · {os.tecnico_nome || 'Sem técnico'}</span>
                </div>
                <span className={classeStatusOs(os.status)}>{rotuloStatusOs(os.status)}</span>
              </div>
              <Link className="cad-link" to={linkOs(os.id)}>Abrir OS <FiArrowRight aria-hidden="true" /></Link>
            </li>
          ))}
        </ul>
      )}
      {!lista.itens.length && !lista.erro && !gerada && !(oc.os_ids || []).length && <p className="cli-nota">Nenhuma OS ainda.</p>}
      {folha && <FolhaGerarOs oc={oc} pessoas={pessoas} chave={chave} onNovaChave={novaChaveOs} onGerada={aoGerar} onFechar={() => setFolha(false)} />}
    </section>
  );
}
