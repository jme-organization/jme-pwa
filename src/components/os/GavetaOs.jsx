// src/components/os/GavetaOs.jsx — a OS aberta em gaveta (`?os=<id>`).
//
// Mesma gaveta e mesmo movimento da ocorrencia e da ficha (`.cli-ficha`: 600px,
// tela cheia no celular, entra 240ms e fecha sem animar). Cabecalho com numero,
// status, prioridade e agenda; depois cliente/endereco (mapa e ligar), o
// trabalho no campo (quem executa e esta na equipe, ou quem despacha), o
// despacho (`os.despachar`), "Avisar cliente" e a linha do tempo com
// comentario. O SSE `os` relê com 10 s de espera.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiX, FiArrowRight, FiMapPin, FiPhone } from 'react-icons/fi';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { Folha } from '../cadastro/Folha';
import { useOs, usePessoasOs } from '../../hooks/useOs';
import { usePrenderFoco } from '../atendimento/GavetaOcorrencia';
import { Comentar, LinhaDoTempo } from '../atendimento/LinhaDoTempo';
import { AcoesExecucaoOs } from './AcoesExecucaoOs';
import { AcoesDespachoOs } from './AcoesDespachoOs';
import { FolhaAvisoCliente } from './FolhaAvisoCliente';
import { FotosOs } from './FotosOs';
import { OfertasConcluidaOs } from './OfertasConcluidaOs';
import { DiagnosticoOs } from './DiagnosticoOs';
import { RedeDaOs } from './RedeDaOs';
import { linhasRespostas } from '../../utils/osChecklist';
import { ErroFolha, TIMEOUT_OS_MS, baseOs, useEscreverOs, useFolha } from './comum';
import {
  classePrioridade, fmtQuando, linkFicha, linkOcorrencia, rotuloPrioridade,
} from '../../utils/atendimento';
import { enderecoEmLinha } from '../../utils/edicaoCadastro';
import {
  acaoValeAinda, classeStatusOs, clienteDaOs, descreverEventoOs, ehMembro, linkMapa, linkTelefone, modeloInicial, precisaRevisar, recebidoEmTexto,
  rotuloAgenda, rotuloMotivoOs, rotuloPendencia, rotuloStatusOs, textoDispensa, textoErroOs, textoRevisaoFotos, textoToque,
} from '../../utils/os';

const TEXTO_RASCUNHO = 'Tem um texto escrito e não gravado. Fechar mesmo assim?';
const podeFechar = (aside) => !aside?.querySelector('[data-edicao-aberta]') || window.confirm(TEXTO_RASCUNHO);

/** Resultado do concluir: oferta de encerrar ocorrencia, comodato, recolhimento e ofertas E4. */
export const AvisoConcluida = OfertasConcluidaOs;

/** Erro ao abrir: desligada (404 `os_desligada`) antes do 404 comum, que e "nao existe". */
export function textoAoAbrir(erro) {
  if (erro?.corpo?.codigo === 'os_desligada' || erro?.status === 503) return 'As ordens de serviço foram desligadas no servidor. As ocorrências seguem funcionando.';
  if (erro?.status === 404) return 'Esta OS não existe ou está fora do seu acesso.';
  return `Não consegui abrir a OS. ${textoErroOs(erro)}`;
}

export function DadosDaOs({ os }) {
  const endereco = enderecoEmLinha(os.endereco);
  const mapa = linkMapa(endereco);
  const tel = linkTelefone(os.contato?.telefone);
  return (
    <>
      {os.descricao && <p className="ed-anotacao-texto">{os.descricao}</p>}
      <dl className="ed-dl mt-2">
        <div className="ed-dl-linha"><dt>Motivo</dt><dd>{rotuloMotivoOs(os.motivo)}</dd></div>
        <div className="ed-dl-linha"><dt>Endereço</dt><dd>{endereco}</dd></div>
        {os.contato?.nome && <div className="ed-dl-linha"><dt>Contato</dt><dd>{os.contato.nome}</dd></div>}
        {os.contato?.telefone && <div className="ed-dl-linha"><dt>Telefone</dt><dd className="cli-mono">{os.contato.telefone}</dd></div>}
      </dl>
      {(mapa || tel) && (
        <div className="cad-acoes">
          {mapa && <a className="btn btn-fantasma cad-btn" href={mapa} target="_blank" rel="noopener noreferrer"><FiMapPin aria-hidden="true" /> Abrir no mapa</a>}
          {tel && <a className="btn btn-fantasma cad-btn" href={tel}><FiPhone aria-hidden="true" /> Ligar</a>}
        </div>
      )}
    </>
  );
}

function FolhaRevisarFotos({ ocupado, msg, valeAinda, onConfirmar, onFechar }) {
  const [nota, setNota] = useState('');
  return (
    <Folha
      titulo="Marcar fotos como revisadas"
      frase='Tira a marca "Revisar fotos" desta OS e registra a revisão na linha do tempo.'
      ocupado={ocupado} onFechar={onFechar} id="os-revisar-fotos"
    >
      <div className="wiz-campo" {...(nota.trim() ? { 'data-edicao-aberta': '' } : {})}>
        <label className="wiz-rotulo" htmlFor="os-revisar-nota">Nota da revisão (opcional)</label>
        <textarea
          id="os-revisar-nota" className="entrada" rows={3} maxLength={500} value={nota}
          onChange={(e) => setNota(e.target.value)}
          placeholder="Ex.: conferido com o técnico, cliente confirmou instalação"
        />
      </div>
      <ErroFolha texto={msg?.texto} tom={msg?.tom} />
      <div className="acao-folha-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={ocupado}>Voltar</button>
        <button type="button" className="btn btn-primario ed-btn" disabled={ocupado || !valeAinda} onClick={() => onConfirmar(nota.trim())}>
          {ocupado ? 'Gravando…' : 'Marcar fotos como revisadas'}
        </button>
      </div>
    </Folha>
  );
}

/** Checklist respondido, fotos e a marca de revisao (foto dispensada). Some quando nao ha nada disso. */
function ChecklistEFotos({ os, checklist, podeEnviar, podeRemover, escrever, ocupado, onMudou }) {
  const fl = useFolha(os);
  const itens = checklist?.itens || [];
  const respostas = linhasRespostas(itens, os.checklist);
  const fd = os.fotos_dispensadas;
  const temFotos = Number(os.fotos_total ?? 0) > 0;
  const revisar = async (nota) => {
    const corpo = { versao: fl.versao, ...(nota ? { nota } : {}) };
    const r = await escrever(() => api.post(`${baseOs(os.id)}/fotos/revisao`, corpo, TIMEOUT_OS_MS), {
      aviso: 'Fotos marcadas como revisadas', acao: 'revisar_fotos',
    });
    fl.depois(r);
  };
  if (!podeEnviar && !temFotos && !fd && !respostas.length && !fl.folha) return null;
  const textoRev = textoRevisaoFotos(fd);
  return (
    <section className="ed-bloco" aria-labelledby="os-fotos-titulo">
      <div className="ed-bloco-cab"><h3 className="ed-bloco-titulo" id="os-fotos-titulo">Checklist e fotos</h3></div>
      {fd && (
        <div className={`aviso ${fd.revisar ? 'aviso-alerta' : 'aviso-info'}`} role="status">
          <span className="aviso-corpo">
            {fd.revisar ? 'Revisar: ' : ''}{textoDispensa(fd)}
            {textoRev && <span className="aviso-detalhe">{textoRev}</span>}
          </span>
          {fd.revisar && podeRemover && (
            <button type="button" className="btn btn-primario cad-btn" disabled={ocupado} onClick={() => fl.abrir('revisar')}>
              Marcar fotos como revisadas
            </button>
          )}
        </div>
      )}
      {respostas.length > 0 && (
        <dl className="ed-dl mt-2">
          {respostas.map((r) => <div key={r.id} className="ed-dl-linha"><dt>{r.nome}</dt><dd className="ed-anotacao-texto">{r.texto}</dd></div>)}
        </dl>
      )}
      <FotosOs os={os} itens={itens} podeEnviar={podeEnviar} podeRemover={podeRemover} onMudou={onMudou} />
      {fl.folha === 'revisar' && (
        <FolhaRevisarFotos
          ocupado={ocupado} msg={fl.msg} valeAinda={acaoValeAinda(os, 'revisar_fotos')}
          onConfirmar={revisar} onFechar={fl.fechar}
        />
      )}
    </section>
  );
}

export function GavetaOs({ id, eu, pode, pessoas, onFechar, onMudou }) {
  const { dados, erro, carregando, reler, trocar } = useOs(id);
  const [aviso, setAviso] = useState(false);
  const [concluida, setConcluida] = useState(null);
  const aside = useRef(null);
  const botaoFechar = useRef(null);
  const fecharSeLivre = useCallback(() => { if (podeFechar(aside.current)) onFechar(); }, [onFechar]);
  usePrenderFoco(aside, fecharSeLivre);
  useEffect(() => { botaoFechar.current?.focus(); setConcluida(null); setAviso(false); }, [id]);

  const mudou = useCallback((o) => { trocar(o); onMudou?.(o); }, [trocar, onMudou]);
  const { escrever, ocupado } = useEscreverOs({ onMudou: mudou, reler });

  const os = dados?.os || null;
  const despacha = pode('os.despachar');
  // Tecnicos do POP DESTA OS (o servidor confere a mesma regra); backend sem a rota: os que a tela conhece.
  const doPop = usePessoasOs(Boolean(os) && despacha, os?.pop_id || os?.pop || '');
  const equipePossivel = doPop ?? pessoas;
  const membro = ehMembro(os, eu?.id);
  const executa = pode('os.executar') && (membro || despacha);
  const modelo = os ? modeloInicial(os, despacha) : null;
  const avisa = os && modelo && (despacha || (pode('os.executar') && membro));
  const ficha = linkFicha(os?.contrato_id);

  return (
    <div className="cli-ficha-veu" onMouseDown={(e) => { if (e.target === e.currentTarget) fecharSeLivre(); }}>
      <aside ref={aside} className="cli-ficha" role="dialog" aria-modal="true" aria-label={os?.numero ? `Ordem de serviço ${os.numero}` : 'Ordem de serviço'}>
        <header className="cli-ficha-cab">
          <div className="cli-ficha-titulo">
            <span className="cli-ficha-rotulo">Ordem de serviço</span>
            <h2 className="cli-ficha-nome">{os?.numero || (carregando ? 'Carregando…' : 'OS')}</h2>
            {os && (
              <span className="cli-ficha-sub">
                <span className={classeStatusOs(os.status)}>{rotuloStatusOs(os.status)}</span>
                <span className={classePrioridade(os.prioridade)}>{rotuloPrioridade(os.prioridade)}</span>
                {os.atrasada && <span className="badge badge-st-cancelado">Atrasada</span>}
                {precisaRevisar(os) && <span className="badge badge-st-outros">Revisar fotos</span>}
                <span className="cli-nota">{rotuloAgenda(os.agenda)}</span>
              </span>
            )}
          </div>
          <div className="cli-ficha-botoes">
            <button ref={botaoFechar} type="button" className="cli-ficha-fechar" onClick={fecharSeLivre} aria-label="Fechar OS">
              <FiX aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="cli-ficha-corpo">
          {carregando && <Spinner />}
          {erro && !os && (
            <div className="ed-bloco">
              <div className="aviso aviso-erro">
                <span className="aviso-corpo">{textoAoAbrir(erro)}</span>
                {erro.status !== 404 && erro.status !== 503 && <button type="button" className="btn btn-fantasma btn-pequeno" onClick={reler}>Tentar de novo</button>}
              </div>
            </div>
          )}

          {os && (
            <>
              <section className="ed-bloco" aria-labelledby="os-quem-titulo">
                <div className="ed-bloco-cab"><h3 className="ed-bloco-titulo" id="os-quem-titulo">{clienteDaOs(os)}</h3></div>
                {ficha && <Link className="cad-link" to={ficha}>Abrir ficha do contrato {os.contrato_id} <FiArrowRight aria-hidden="true" /></Link>}
                <DadosDaOs os={os} />
                <dl className="ed-dl mt-2">
                  <div className="ed-dl-linha"><dt>Agenda</dt><dd>{rotuloAgenda(os.agenda)}</dd></div>
                  <div className="ed-dl-linha"><dt>Técnico</dt><dd>{os.tecnico_nome || 'Ninguém ainda'}</dd></div>
                  {(os.auxiliares_nomes || []).length > 0 && <div className="ed-dl-linha"><dt>Auxiliares</dt><dd>{os.auxiliares_nomes.join(', ')}</dd></div>}
                  <div className="ed-dl-linha"><dt>POP</dt><dd>{os.pop || 'Sem POP'}</dd></div>
                  {os.protocolo && (
                    <div className="ed-dl-linha"><dt>Ocorrência</dt><dd>
                      {pode('ocorrencia.ver') && os.ocorrencia_id ? <Link className="cad-link" to={linkOcorrencia(os.ocorrencia_id)}>{os.protocolo}</Link> : os.protocolo}
                    </dd></div>
                  )}
                  <div className="ed-dl-linha"><dt>Gerada</dt><dd>{fmtQuando(os.criada_em)} por {os.criada_por?.nome || 'painel'}</dd></div>
                  {textoToque(os.checkin) && <div className="ed-dl-linha"><dt>Check-in</dt><dd>{textoToque(os.checkin)}</dd></div>}
                  {os.pendencia && <div className="ed-dl-linha"><dt>Pendência</dt><dd className="ed-anotacao-texto">{rotuloPendencia(os.pendencia.motivo)}{os.pendencia.texto ? `: ${os.pendencia.texto}` : ''}</dd></div>}
                  {os.servico_prestado && <div className="ed-dl-linha"><dt>Serviço prestado</dt><dd className="ed-anotacao-texto">{os.servico_prestado}</dd></div>}
                  {recebidoEmTexto(os.recebido_por) && <div className="ed-dl-linha"><dt>Recebido por</dt><dd>{recebidoEmTexto(os.recebido_por)}</dd></div>}
                  {os.motivo_cancelamento && <div className="ed-dl-linha"><dt>Motivo do cancelamento</dt><dd className="ed-anotacao-texto">{os.motivo_cancelamento}</dd></div>}
                </dl>
              </section>

              <DiagnosticoOs diagnostico={os.diagnostico} />

              {(executa || concluida) && (
                <section className="ed-bloco" aria-labelledby="os-campo-titulo">
                  <div className="ed-bloco-cab"><h3 className="ed-bloco-titulo" id="os-campo-titulo">No campo</h3></div>
                  <AvisoConcluida resultado={concluida} podeEncerrar={pode('ocorrencia.gerenciar')} />
                  {executa && <AcoesExecucaoOs key={os.id} os={os} escrever={escrever} ocupado={ocupado} checklist={dados.checklist || null} onConcluida={setConcluida} onMudou={mudou} />}
                </section>
              )}

              {os.em_aberto && (os.sgp_contrato_id || os.contrato_id) && pode('rede.ver') && (despacha || membro) && (
                <RedeDaOs os={os} podeClientesVer={pode('clientes.ver')} onAcaoEnviada={reler} />
              )}

              <ChecklistEFotos
                os={os} checklist={dados.checklist} podeEnviar={executa && os.status === 'em_execucao'} podeRemover={despacha}
                escrever={escrever} ocupado={ocupado} onMudou={mudou}
              />

              {despacha && <AcoesDespachoOs key={`d-${os.id}`} os={os} pessoas={equipePossivel} escrever={escrever} ocupado={ocupado} />}

              {avisa && (
                <section className="ed-bloco" aria-labelledby="os-cliente-titulo">
                  <div className="ed-bloco-cab">
                    <h3 className="ed-bloco-titulo" id="os-cliente-titulo">Cliente</h3>
                    <button type="button" className="btn btn-fantasma cad-btn" onClick={() => setAviso(true)}>Avisar cliente</button>
                  </div>
                </section>
              )}

              <section className="ed-bloco" aria-labelledby="os-tempo-titulo">
                <div className="ed-bloco-cab"><h3 className="ed-bloco-titulo" id="os-tempo-titulo">Linha do tempo</h3></div>
                {(despacha || (pode('os.executar') && membro)) && (
                  <Comentar key={os.id} oc={os} onGravou={reler} url={`${baseOs(os.id)}/comentarios`} idCampo="os-comentario" alvo="OS" />
                )}
                <LinhaDoTempo eventos={dados.eventos} cortados={dados.eventos_cortados} descrever={descreverEventoOs} />
              </section>
            </>
          )}
        </div>
        {aviso && os && <FolhaAvisoCliente os={os} modelo={modelo} onEnviado={reler} onFechar={() => setAviso(false)} />}
      </aside>
    </div>
  );
}
