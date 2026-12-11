// src/components/os/AcoesExecucaoOs.jsx — o trabalho no campo (os.executar):
// A caminho -> Cheguei (check-in) -> Concluir, ou Pendente.
//
// Botoes de 48px (`.ed-btn`), um por linha e largura cheia no celular (`.ed-pe`),
// na ordem do trabalho; o proximo passo e o primario. Sem animacao: sao acoes
// de toda hora. A localizacao do navegador e pedida SO no toque de check-in e
// de check-out (concluir, ou pendente saindo da execucao); negou, sem sinal ou
// demorou: segue com `sem_gps` e o motivo curto — nunca trava o tecnico.
//
// Concluir e Pendente abrem folha. O texto fica no aparelho (localStorage) ate
// gravar: sinal ruim ou 409 nao perdem o digitado. No 409 `versao` a folha
// FICA aberta, diz o status e a versao nova, e o proximo toque usa a versao nova.
import React, { useState } from 'react';
import { api } from '../../api/client';
import { Folha } from '../cadastro/Folha';
import { Segmentado } from '../novoCliente/Campos';
import { ErroFolha, TIMEOUT_OS_MS, baseOs, useFolha } from './comum';
import {
  MOTIVOS_PENDENCIA, acaoValeAinda, acoesExecucao, apagarRascunho, gravarRascunho, lerRascunho, pedeGps, pedirLocalizacao,
} from '../../utils/os';

const TEXTO_OS_MAX = 2000;

/** Corpo com a localizacao (ou o motivo de nao ter). */
async function comGps(corpo, acao, status) {
  if (!pedeGps(acao, status)) return corpo;
  const loc = await pedirLocalizacao();
  return loc.geo ? { ...corpo, geo: loc.geo } : { ...corpo, motivo_sem_gps: loc.motivo_sem_gps };
}

function FolhaConcluir({ os, ocupado, gps, msg, valeAinda, fixa, onConfirmar, onFechar }) {
  const [texto, setTexto] = useState(() => lerRascunho(os.id, 'concluir'));
  const mudar = (v) => { setTexto(v); gravarRascunho(os.id, 'concluir', v); };
  return (
    <Folha titulo={`Concluir ${os.numero || 'OS'}`} frase="Diga o que foi feito. A localização é pedida agora, uma vez; se negar, conclui sem ela."
      ocupado={ocupado} onFechar={onFechar} id="os-concluir" fixa={fixa}>
      <div className="wiz-campo">
        <label className="wiz-rotulo" htmlFor="os-concluir-texto">Serviço prestado</label>
        <textarea id="os-concluir-texto" className="entrada" rows={4} maxLength={TEXTO_OS_MAX} value={texto} onChange={(e) => mudar(e.target.value)}
          placeholder="Ex.: conector trocado na CTO, sinal -19 dBm, cliente navegando" aria-describedby="os-concluir-dica" />
        <div className="wiz-dica" id="os-concluir-dica">Fica guardado neste aparelho até gravar.</div>
      </div>
      <ErroFolha texto={msg?.texto} tom={msg?.tom} />
      <div className="acao-folha-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={ocupado}>Voltar</button>
        <button type="button" className="btn btn-primario ed-btn" disabled={ocupado || !valeAinda} onClick={() => onConfirmar(texto.trim())}>
          {gps ? 'Pegando localização…' : ocupado ? 'Gravando…' : 'Concluir OS'}
        </button>
      </div>
    </Folha>
  );
}

function FolhaPendente({ os, ocupado, gps, msg, valeAinda, fixa, onConfirmar, onFechar }) {
  const [motivo, setMotivo] = useState('');
  const [texto, setTexto] = useState(() => lerRascunho(os.id, 'pendente'));
  const mudar = (v) => { setTexto(v); gravarRascunho(os.id, 'pendente', v); };
  const precisaTexto = motivo === 'outro';
  const ok = motivo && (!precisaTexto || texto.trim());
  return (
    <Folha titulo="Deixar pendente" frase="A OS volta para o despacho reagendar. Diga o porquê." ocupado={ocupado} onFechar={onFechar} id="os-pendente" fixa={fixa}>
      <div className="wiz-campo">
        <span className="wiz-rotulo" id="os-pendente-motivo-rotulo">Motivo</span>
        <Segmentado rotuloId="os-pendente-motivo-rotulo" opcoes={MOTIVOS_PENDENCIA} valor={motivo} onEscolher={setMotivo} id="os-pendente-motivo" grade />
      </div>
      <div className="wiz-campo">
        <label className="wiz-rotulo" htmlFor="os-pendente-texto">{precisaTexto ? 'O que aconteceu' : 'O que aconteceu (opcional)'}</label>
        <textarea id="os-pendente-texto" className="entrada" rows={3} maxLength={500} value={texto} onChange={(e) => mudar(e.target.value)}
          placeholder="Ex.: ninguém em casa, vizinho disse que volta às 17h" />
      </div>
      <ErroFolha texto={msg?.texto} tom={msg?.tom} />
      <div className="acao-folha-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={ocupado}>Voltar</button>
        <button type="button" className="btn btn-primario ed-btn" disabled={!ok || ocupado || !valeAinda} onClick={() => onConfirmar({ motivo, texto: texto.trim() })}>
          {gps ? 'Pegando localização…' : ocupado ? 'Gravando…' : 'Deixar pendente'}
        </button>
      </div>
    </Folha>
  );
}

/**
 * `escrever` vem de useEscreverOs. `fixa`: folhas cobrem a tela (Minhas OS,
 * fora da gaveta). `onConcluida(resposta)` recebe `ocorrencia.sugerir_encerrar`.
 */
export function AcoesExecucaoOs({ os, escrever, ocupado, fixa = false, onConcluida }) {
  const fl = useFolha(os);
  const [gps, setGps] = useState(false);
  const [msg, setMsg] = useState(null); // erro de botao direto (sem folha)
  const acoes = acoesExecucao(os);
  const url = baseOs(os.id);
  const ocupadoTudo = ocupado || gps;

  const direto = async (acao, caminho, aviso) => {
    setMsg(null);
    setGps(pedeGps(acao, os.status));
    const corpo = await comGps({ versao: os.versao }, acao, os.status);
    setGps(false);
    const r = await escrever(() => api.post(`${url}/${caminho}`, corpo, TIMEOUT_OS_MS), { aviso, acao });
    if (!r.ok) setMsg({ tom: r.conflito ? 'alerta' : 'erro', texto: r.texto });
  };
  const naFolha = async (acao, caminho, corpoBase, aviso) => {
    setGps(pedeGps(acao, os.status));
    const corpo = await comGps({ versao: fl.versao, ...corpoBase }, acao, os.status);
    setGps(false);
    const r = await escrever(() => api.post(`${url}/${caminho}`, corpo, TIMEOUT_OS_MS), { aviso, acao });
    if (r.ok) apagarRascunho(os.id, acao);
    fl.depois(r);
    if (r.ok && acao === 'concluir') onConcluida?.(r.r);
  };
  const concluir = (texto) => naFolha('concluir', 'concluir', texto ? { servico_prestado: texto } : {}, 'OS concluída');
  const pendente = ({ motivo, texto }) => naFolha('pendente', 'pendente', { motivo, ...(texto ? { texto } : {}) }, 'OS pendente');

  // Folha aberta (ou aviso de 409) fica na tela mesmo se a OS mudou para um
  // status sem botao: o texto digitado e a frase do conflito nunca somem.
  if (!acoes.length && !fl.folha && !msg) return null;
  const temCaminho = acoes.includes('a_caminho');
  return (
    <div>
      {msg && <ErroFolha texto={msg.texto} tom={msg.tom} />}
      <div className="ed-pe">
        {temCaminho && (
          <button type="button" className="btn btn-primario ed-btn" disabled={ocupadoTudo} onClick={() => direto('a_caminho', 'a-caminho', 'A caminho')}>
            A caminho
          </button>
        )}
        {acoes.includes('checkin') && (
          <button type="button" className={`btn ${temCaminho ? 'btn-fantasma' : 'btn-primario'} ed-btn`} disabled={ocupadoTudo} onClick={() => direto('checkin', 'checkin', 'Check-in feito')}>
            {gps && !fl.folha ? 'Pegando localização…' : 'Cheguei (check-in)'}
          </button>
        )}
        {acoes.includes('concluir') && (
          <button type="button" className="btn btn-primario ed-btn" disabled={ocupadoTudo} onClick={() => fl.abrir('concluir')}>Concluir</button>
        )}
        {acoes.includes('pendente') && (
          <button type="button" className="btn btn-fantasma ed-btn" disabled={ocupadoTudo} onClick={() => fl.abrir('pendente')}>Pendente</button>
        )}
      </div>
      {fl.folha === 'concluir' && (
        <FolhaConcluir os={os} ocupado={ocupadoTudo} gps={gps} msg={fl.msg} valeAinda={acaoValeAinda(os, 'concluir')} fixa={fixa} onConfirmar={concluir} onFechar={fl.fechar} />
      )}
      {fl.folha === 'pendente' && (
        <FolhaPendente os={os} ocupado={ocupadoTudo} gps={gps} msg={fl.msg} valeAinda={acaoValeAinda(os, 'pendente')} fixa={fixa} onConfirmar={pendente} onFechar={fl.fechar} />
      )}
    </div>
  );
}
