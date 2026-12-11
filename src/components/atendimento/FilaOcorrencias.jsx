// src/components/atendimento/FilaOcorrencias.jsx — a fila de ocorrencias (fatia E1).
//
// Filtros na URL (status em abas; responsavel, setor, prioridade e "Atrasadas"
// numa linha so, `.onu-barra` como as outras listas). O POP vem do seletor do
// topo. Tabela no desktop, cartoes no celular (as classes da lista de
// clientes). Faixa lateral de 3px pelo prazo: vermelho atrasada, ambar vence
// em ate 2 h; o texto diz sempre. Paginada no servidor: "Carregar mais" pelo
// cursor. Trocar filtro, aba ou pagina nao anima (acao de toda hora).
import React from 'react';
import { Abas, idAba, idPainel } from '../clientes/Abas';
import { Spinner } from '../Spinner';
import {
  ABAS_STATUS, RESP_EU, classePrioridade, classeStatus, estadoPrazo, faixaPrazo, nomeDe, opcoesAtivas,
  podeFiltrarAtrasadas, quemLigou, rotuloPrioridade, rotuloStatus, temFiltroExtra, textoErroAtd, PRIORIDADES,
} from '../../utils/atendimento';

const ID_ABAS = 'atd-st';

const aoTeclar = (fazer) => (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fazer(); }
};

const VAZIO = {
  em_aberto: ['Nada em aberto.', 'Quando alguém abrir uma ocorrência, ela aparece aqui.'],
  encerrada: ['Nenhuma ocorrência encerrada.', 'As encerradas ficam aqui para consulta.'],
  cancelada: ['Nenhuma ocorrência cancelada.', 'As canceladas ficam aqui para consulta.'],
};
const VAZIO_PADRAO = ['Nenhuma ocorrência aqui.', 'Troque a aba ou escolha "Todos" no POP do topo.'];

function Linha({ oc, config, aberta, onAbrir }) {
  const prazo = estadoPrazo(oc);
  return (
    <tr
      className={`linha-clicavel ${faixaPrazo(prazo.tom)} ${aberta ? 'cli-linha-aberta' : ''}`}
      tabIndex={0}
      aria-label={`Abrir ocorrência ${oc.protocolo || ''} de ${quemLigou(oc)}`}
      onClick={() => onAbrir(oc.id)}
      onKeyDown={aoTeclar(() => onAbrir(oc.id))}
    >
      <td className="td-mono">{oc.protocolo || '—'}</td>
      <td className="td-nome td-corta" title={quemLigou(oc)}>{quemLigou(oc)}</td>
      <td className="td-corta">{nomeDe(config?.tipos, oc.tipo)}</td>
      <td>{nomeDe(config?.setores, oc.setor)}</td>
      <td><span className={classePrioridade(oc.prioridade)}>{rotuloPrioridade(oc.prioridade)}</span></td>
      <td><span className={classeStatus(oc.status)}>{rotuloStatus(oc.status)}</span></td>
      <td className="td-corta">{oc.responsavel_nome || '—'}</td>
      <td>{prazo.texto}</td>
    </tr>
  );
}

function Cartao({ oc, config, aberta, onAbrir }) {
  const prazo = estadoPrazo(oc);
  return (
    <li>
      <button type="button" className={`cli-cartao ${faixaPrazo(prazo.tom)} ${aberta ? 'cli-linha-aberta' : ''}`} onClick={() => onAbrir(oc.id)}>
        <span className="cli-cartao-cab">
          <span className="cli-cartao-nome">{quemLigou(oc)}</span>
          <span className={classePrioridade(oc.prioridade)}>{rotuloPrioridade(oc.prioridade)}</span>
        </span>
        <span className="cli-cartao-end">{nomeDe(config?.tipos, oc.tipo)} · {prazo.texto}</span>
        <span className="cli-cartao-meta">
          <span className="cli-mono">{oc.protocolo || '—'}</span>
          <span className={classeStatus(oc.status)}>{rotuloStatus(oc.status)}</span>
          <span>{nomeDe(config?.setores, oc.setor)}</span>
          {oc.responsavel_nome && <span>{oc.responsavel_nome}</span>}
        </span>
      </button>
    </li>
  );
}

function Filtros({ config, filtros, eu, pessoas, onFiltrar }) {
  const setores = opcoesAtivas(config?.setores, filtros.setor || null);
  const atrasadasOk = podeFiltrarAtrasadas(filtros.status);
  const outrasPessoas = (pessoas || []).filter((p) => p.id !== eu?.id);
  // Responsavel pedido pela URL que nao esta na lista (sem /api/usuarios): aparece pelo id.
  const respDesconhecido = filtros.resp && filtros.resp !== RESP_EU && !outrasPessoas.some((p) => p.id === filtros.resp);
  return (
    <div className="onu-barra" role="group" aria-label="Filtros da fila">
      <select className="entrada entrada-auto" aria-label="Responsável" value={filtros.resp} onChange={(e) => onFiltrar({ resp: e.target.value })}>
        <option value="">Responsável: todos</option>
        {eu?.id && <option value={RESP_EU}>Só as minhas</option>}
        {outrasPessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        {respDesconhecido && <option value={filtros.resp}>{filtros.resp}</option>}
      </select>
      <select className="entrada entrada-auto" aria-label="Setor" value={filtros.setor} onChange={(e) => onFiltrar({ setor: e.target.value })}>
        <option value="">Setor: todos</option>
        {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
      </select>
      <select className="entrada entrada-auto" aria-label="Prioridade" value={filtros.prioridade} onChange={(e) => onFiltrar({ prioridade: e.target.value })}>
        <option value="">Prioridade: todas</option>
        {PRIORIDADES.map((p) => <option key={p} value={p}>{rotuloPrioridade(p)}</option>)}
      </select>
      {atrasadasOk && (
        <div className="cli-chips">
          <button type="button" className="cli-chip" aria-pressed={filtros.atrasadas} onClick={() => onFiltrar({ atrasadas: !filtros.atrasadas })}>Atrasadas</button>
        </div>
      )}
      {temFiltroExtra(filtros) && (
        <button type="button" className="btn btn-fantasma cad-btn" onClick={() => onFiltrar({ setor: '', prioridade: '', resp: '', atrasadas: false })}>
          Limpar filtros
        </button>
      )}
    </div>
  );
}

// `fila` vem de useFilaOcorrencias (a pagina guarda: a gaveta troca o item depois de gravar).
export function FilaOcorrencias({ config, filtros, pop, eu, pessoas, aberta, onFiltrar, onAbrir, fila }) {
  const extra = temFiltroExtra(filtros);
  const [frase, dica] = extra
    ? ['Nenhuma ocorrência com estes filtros.', 'Limpe um filtro para ver mais.']
    : (VAZIO[filtros.status] || VAZIO_PADRAO);

  return (
    <>
      <Abas
        rotulo="Status das ocorrências"
        opcoes={ABAS_STATUS}
        valor={filtros.status}
        onEscolher={(v) => onFiltrar({ status: v })}
        idBase={ID_ABAS}
        className="cli-abas-status mb-2"
        classeAba="cli-aba-st"
      />

      <Filtros config={config} filtros={filtros} eu={eu} pessoas={pessoas} onFiltrar={onFiltrar} />
      <p className="cli-nota">
        POP: <b>{pop && pop !== 'Todos' ? pop : 'todos os seus'}</b> (seletor do topo).{' '}
        {filtros.atrasadas && podeFiltrarAtrasadas(filtros.status) ? 'Mais atrasada primeiro.' : 'Mais nova primeiro.'}
      </p>

      <div role="tabpanel" id={idPainel(ID_ABAS)} aria-labelledby={idAba(ID_ABAS, filtros.status)}>
        {fila.carregando && <Spinner />}
        {!fila.carregando && fila.erro && (
          <div className="aviso aviso-erro mb-2" role="alert">
            <span className="aviso-corpo">Não consegui ler a fila. {textoErroAtd(fila.erro)}</span>
            <button type="button" className="btn btn-fantasma btn-pequeno" onClick={fila.recarregar}>Tentar de novo</button>
          </div>
        )}
        {!fila.carregando && !fila.erro && fila.itens.length === 0 && (
          <div className="vazio">
            <div className="vazio-emoji">📋</div>
            <div>{frase}</div>
            <div className="vazio-dica">{dica}</div>
          </div>
        )}
        {!fila.carregando && fila.itens.length > 0 && (
          <>
            <div className="tabela-scroll">
              <table className="tabela cli-tabela">
                <thead>
                  <tr>
                    <th>Protocolo</th><th>Quem</th><th>Tipo</th><th>Setor</th><th>Prioridade</th><th>Status</th><th>Responsável</th><th>Prazo</th>
                  </tr>
                </thead>
                <tbody>
                  {fila.itens.map((oc) => <Linha key={oc.id} oc={oc} config={config} aberta={aberta === oc.id} onAbrir={onAbrir} />)}
                </tbody>
              </table>
            </div>
            <ul className="cli-cartoes">
              {fila.itens.map((oc) => <Cartao key={oc.id} oc={oc} config={config} aberta={aberta === oc.id} onAbrir={onAbrir} />)}
            </ul>
          </>
        )}
        {!fila.carregando && fila.erroMais && (
          <div className="aviso aviso-erro mt-2" role="alert">
            <span className="aviso-corpo">Não consegui carregar mais. {textoErroAtd(fila.erroMais)}</span>
          </div>
        )}
        {!fila.carregando && fila.proximo && (
          <div className="cli-mais">
            <button type="button" className="btn btn-fantasma cad-btn" onClick={fila.carregarMais} disabled={fila.maisCarregando}>
              {fila.maisCarregando ? 'Carregando…' : 'Carregar mais'}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
