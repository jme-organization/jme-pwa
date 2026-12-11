// src/components/os/AcoesDespachoOs.jsx — despacho de uma OS (so `os.despachar`):
// agendar/reagendar, trocar a equipe e cancelar.
//
// Cada folha guarda a versao de QUANDO abriu: o SSE pode reler a OS por baixo
// enquanto a pessoa escolhe, e mandar a versao nova gravaria por cima do que
// ela nao viu. No 409 a folha FICA aberta com o que foi escolhido, diz o que
// mudou e passa a usar a versao nova. Depois de agendar ou trocar a equipe, o
// aviso de sobreposicao (do servidor) aparece no bloco. Cancelar e definitivo:
// vermelho. Botoes sem animacao (acao de toda hora).
import React, { useState } from 'react';
import { api } from '../../api/client';
import { Folha } from '../cadastro/Folha';
import { Segmentado } from '../novoCliente/Campos';
import { EscolherEquipe } from './EscolherEquipe';
import { AvisoSobreposicao, ErroFolha, TIMEOUT_OS_MS, baseOs, useFolha } from './comum';
import {
  JANELAS, acaoValeAinda, acoesDespacho, corpoAgendar, corpoEquipe, errosAgenda, hojeBrt, nomesDaEquipe, somarDias,
} from '../../utils/os';

function FolhaAgendar({ os, pessoas, reagendar, ocupado, msg, valeAinda, onConfirmar, onFechar }) {
  const hoje = hojeBrt();
  const ag = os.agenda || {};
  const [f, setF] = useState({
    data: ag.data && ag.data >= hoje ? ag.data : hoje,
    janela: ag.janela || 'manha',
    hora: ag.hora || '',
    tecnico: '', auxiliares: [],
  });
  const [tentou, setTentou] = useState(false);
  const temEquipe = Array.isArray(os.equipe) && os.equipe.length > 0;
  const erros = errosAgenda(f, { hoje, temEquipe });
  const confirmar = () => {
    setTentou(true);
    if (!Object.keys(erros).length) onConfirmar(f);
  };
  return (
    <Folha titulo={reagendar ? 'Reagendar visita' : 'Agendar visita'}
      frase="Dia e janela. Agenda cheia é só aviso: o servidor não bloqueia." ocupado={ocupado} onFechar={onFechar} id="os-agendar">
      <div className="wiz-grade">
        <div className="wiz-campo">
          <label className="wiz-rotulo" htmlFor="os-agendar-data">Dia</label>
          <input id="os-agendar-data" type="date" className="entrada" min={hoje} max={somarDias(hoje, 180)} value={f.data}
            onChange={(e) => setF({ ...f, data: e.target.value })} aria-invalid={tentou && erros.data ? true : undefined} />
          {tentou && erros.data && <div className="wiz-erro">{erros.data}</div>}
        </div>
        {f.janela === 'horario' && (
          <div className="wiz-campo">
            <label className="wiz-rotulo" htmlFor="os-agendar-hora">Hora</label>
            <input id="os-agendar-hora" type="time" className="entrada" value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })}
              aria-invalid={tentou && erros.hora ? true : undefined} />
            {tentou && erros.hora && <div className="wiz-erro">{erros.hora}</div>}
          </div>
        )}
      </div>
      <div className="wiz-campo">
        <span className="wiz-rotulo" id="os-agendar-janela-rotulo">Janela</span>
        <Segmentado rotuloId="os-agendar-janela-rotulo" opcoes={JANELAS} valor={f.janela} onEscolher={(v) => setF({ ...f, janela: v })} id="os-agendar-janela" />
      </div>
      <EscolherEquipe
        pessoas={pessoas}
        salvos={nomesDaEquipe(os)}
        valor={f}
        onMudar={(eq) => setF({ ...f, ...eq })}
        idBase="os-agendar"
        rotuloVazio={temEquipe ? `Manter: ${os.tecnico_nome || 'a equipe atual'}` : 'Escolha o técnico…'}
        erro={tentou ? erros.tecnico : null}
      />
      <ErroFolha texto={msg?.texto} tom={msg?.tom} />
      <div className="acao-folha-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={ocupado}>Voltar</button>
        <button type="button" className="btn btn-primario ed-btn" disabled={ocupado || !valeAinda} onClick={confirmar}>
          {ocupado ? 'Gravando…' : (reagendar ? 'Reagendar' : 'Agendar')}
        </button>
      </div>
    </Folha>
  );
}

function FolhaEquipe({ os, pessoas, ocupado, msg, valeAinda, onConfirmar, onFechar }) {
  const [f, setF] = useState({ tecnico: os.tecnico_id || '', auxiliares: os.auxiliares || [] });
  const agendada = os.status === 'agendada';
  const semTecnico = !f.tecnico;
  return (
    <Folha titulo="Trocar a equipe" frase="Só antes de sair para o campo. Quem sai da OS deixa de vê-la na Minhas OS." ocupado={ocupado} onFechar={onFechar} id="os-equipe">
      <EscolherEquipe pessoas={pessoas} salvos={nomesDaEquipe(os)} valor={f} onMudar={setF} idBase="os-equipe" rotuloVazio="Sem técnico"
        erro={agendada && semTecnico ? 'OS agendada precisa de técnico: reagende ou cancele para tirar.' : null} />
      <ErroFolha texto={msg?.texto} tom={msg?.tom} />
      <div className="acao-folha-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={ocupado}>Voltar</button>
        <button type="button" className="btn btn-primario ed-btn" disabled={ocupado || !valeAinda || (agendada && semTecnico)} onClick={() => onConfirmar(f)}>
          {ocupado ? 'Gravando…' : 'Salvar equipe'}
        </button>
      </div>
    </Folha>
  );
}

function FolhaCancelarOs({ ocupado, msg, valeAinda, onConfirmar, onFechar }) {
  const [texto, setTexto] = useState('');
  const ok = texto.trim().length >= 3;
  return (
    <Folha titulo="Cancelar OS" frase="A visita não acontece. Não volta, e nada é enviado ao cliente sozinho (use Avisar cliente)." ocupado={ocupado} onFechar={onFechar} id="os-cancelar">
      <div className="wiz-campo" {...(texto.trim() ? { 'data-edicao-aberta': '' } : {})}>
        <label className="wiz-rotulo" htmlFor="os-cancelar-texto">Motivo</label>
        <textarea id="os-cancelar-texto" className="entrada" rows={3} maxLength={500} value={texto} onChange={(e) => setTexto(e.target.value)}
          placeholder="Ex.: cliente resolveu sozinho, OS aberta duas vezes" aria-describedby="os-cancelar-dica" />
        <div className="wiz-dica" id="os-cancelar-dica">Pelo menos 3 letras. Fica na linha do tempo da OS e da ocorrência.</div>
      </div>
      <ErroFolha texto={msg?.texto} tom={msg?.tom} />
      <div className="acao-folha-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={ocupado}>Voltar</button>
        <button type="button" className="acao-btn acao-btn--definitivo" disabled={!ok || ocupado || !valeAinda} onClick={() => onConfirmar(texto.trim())}>
          {ocupado ? 'Gravando…' : 'Cancelar OS'}
        </button>
      </div>
    </Folha>
  );
}

/** `escrever` vem de useEscreverOs (a gaveta). `pessoas` = tecnicos possiveis. */
export function AcoesDespachoOs({ os, pessoas, escrever, ocupado }) {
  const fl = useFolha(os);
  const [sobreposicao, setSobreposicao] = useState(null); // { lista, nomes }
  const acoes = acoesDespacho(os);
  const url = baseOs(os.id);

  const gravar = async (fazer, aviso, acao) => {
    const r = await escrever(fazer, { aviso, acao });
    if (r.ok && Array.isArray(r.r?.sobreposicao)) setSobreposicao({ lista: r.r.sobreposicao, nomes: nomesDaEquipe(r.r.os) });
    fl.depois(r);
  };
  const agendar = (f) => gravar(() => api.post(`${url}/agendar`, corpoAgendar(f, fl.versao), TIMEOUT_OS_MS), 'Visita agendada', 'agendar');
  const equipe = (f) => gravar(() => api.post(`${url}/atribuir`, { versao: fl.versao, ...corpoEquipe(f) }, TIMEOUT_OS_MS), 'Equipe salva', 'atribuir');
  const cancelar = (motivo) => gravar(() => api.post(`${url}/cancelar`, { versao: fl.versao, motivo }, TIMEOUT_OS_MS), 'OS cancelada', 'cancelar');

  // Folha aberta fica mesmo se a OS mudou para um status sem despacho (o 409 e a escolha nao somem).
  if (!acoes.length && !sobreposicao && !fl.folha) return null;
  const reagendar = acoes.includes('reagendar');
  return (
    <section className="ed-bloco" aria-labelledby="os-despacho-titulo">
      <div className="ed-bloco-cab"><h3 className="ed-bloco-titulo" id="os-despacho-titulo">Despacho</h3></div>
      {sobreposicao && <AvisoSobreposicao lista={sobreposicao.lista} nomes={sobreposicao.nomes} />}
      <div className="cad-acoes">
        {(acoes.includes('agendar') || reagendar) && (
          <button type="button" className="btn btn-primario cad-btn" disabled={ocupado} onClick={() => fl.abrir('agendar')}>{reagendar ? 'Reagendar' : 'Agendar'}</button>
        )}
        {acoes.includes('atribuir') && (
          <button type="button" className="btn btn-fantasma cad-btn" disabled={ocupado} onClick={() => fl.abrir('equipe')}>Trocar equipe</button>
        )}
        {acoes.includes('cancelar') && (
          <button type="button" className="acao-btn acao-btn--definitivo" disabled={ocupado} onClick={() => fl.abrir('cancelar')}>Cancelar OS</button>
        )}
      </div>
      {fl.folha === 'agendar' && (
        <FolhaAgendar os={os} pessoas={pessoas} reagendar={reagendar} ocupado={ocupado} msg={fl.msg} valeAinda={acaoValeAinda(os, 'agendar')} onConfirmar={agendar} onFechar={fl.fechar} />
      )}
      {fl.folha === 'equipe' && (
        <FolhaEquipe os={os} pessoas={pessoas} ocupado={ocupado} msg={fl.msg} valeAinda={acaoValeAinda(os, 'atribuir')} onConfirmar={equipe} onFechar={fl.fechar} />
      )}
      {fl.folha === 'cancelar' && (
        <FolhaCancelarOs ocupado={ocupado} msg={fl.msg} valeAinda={acaoValeAinda(os, 'cancelar')} onConfirmar={cancelar} onFechar={fl.fechar} />
      )}
    </section>
  );
}
