// src/components/os/ListaOs.jsx — lista e agenda das OS (despacho, fatia E2).
//
// Mesmo vocabulario da fila de ocorrencias: abas de status (`.cli-abas-status`),
// filtros numa linha (`.onu-barra` + select com o nome no proprio texto),
// tabela no desktop e cartoes no celular (`.cli-tabela`/`.cli-cartoes`), faixa
// lateral vermelha na atrasada (o texto diz sempre). A "Agenda" mostra 7 dias
// a partir do dia escolhido, cada dia com as OS por tecnico (`.ed-bloco` +
// `.a5-lista` + `.cli-cartao`). Paginada no servidor ("Carregar mais").
// Trocar aba, filtro, visao ou semana nao anima (acao de toda hora).
import React from 'react';
import { Abas, idAba, idPainel } from '../clientes/Abas';
import { Segmentado } from '../novoCliente/Campos';
import { Spinner } from '../Spinner';
import { classePrioridade, rotuloPrioridade } from '../../utils/atendimento';
import {
  ABAS_STATUS_OS, DIAS_AGENDA, MOTIVOS_OS, TEC_EU, VISOES, classeStatusOs, clienteDaOs, diaSemana, hojeBrt, montarAgenda,
  precisaRevisar, rotuloAgenda, rotuloMotivoOs, rotuloStatusOs, somarDias, temFiltroExtraOs, textoErroOs, textoJanela,
} from '../../utils/os';

const ID_ABAS = 'os-st';
const aoTeclar = (fazer) => (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fazer(); }
};
const faixa = (os) => (os.atrasada ? 'cli-st--cancelado' : '');

// OS concluida com foto obrigatoria dispensada (armazenamento fora): o despacho revisa.
const RevisarFotos = () => <span className="badge badge-st-outros" title="Concluída sem foto obrigatória: revisar">Revisar fotos</span>;

function Linha({ os, aberta, onAbrir }) {
  return (
    <tr className={`linha-clicavel ${faixa(os)} ${aberta ? 'cli-linha-aberta' : ''}`} tabIndex={0}
      aria-label={`Abrir ${os.numero || 'OS'} de ${clienteDaOs(os)}`} onClick={() => onAbrir(os.id)} onKeyDown={aoTeclar(() => onAbrir(os.id))}>
      <td className="td-mono">{os.numero || '—'}</td>
      <td className="td-nome td-corta" title={clienteDaOs(os)}>{clienteDaOs(os)}</td>
      <td>{rotuloMotivoOs(os.motivo)}</td>
      <td>{rotuloAgenda(os.agenda)}{os.atrasada ? ' · Atrasada' : ''}</td>
      <td className="td-corta">{os.tecnico_nome || '—'}</td>
      <td><span className={classePrioridade(os.prioridade)}>{rotuloPrioridade(os.prioridade)}</span></td>
      <td><span className={classeStatusOs(os.status)}>{rotuloStatusOs(os.status)}</span>{precisaRevisar(os) && <>{' '}<RevisarFotos /></>}</td>
    </tr>
  );
}

function Cartao({ os, aberta, onAbrir, comDia = true }) {
  return (
    <button type="button" className={`cli-cartao ${faixa(os)} ${aberta ? 'cli-linha-aberta' : ''}`} onClick={() => onAbrir(os.id)}>
      <span className="cli-cartao-cab">
        <span className="cli-cartao-nome">{clienteDaOs(os)}</span>
        <span className="a5-item-meta">
          <span className={classeStatusOs(os.status)}>{rotuloStatusOs(os.status)}</span>
          {precisaRevisar(os) && <RevisarFotos />}
        </span>
      </span>
      <span className="cli-cartao-end">
        {rotuloMotivoOs(os.motivo)} · {comDia ? rotuloAgenda(os.agenda) : (textoJanela(os.agenda) || 'sem janela')}{os.atrasada ? ' · Atrasada' : ''}
      </span>
      <span className="cli-cartao-meta">
        <span className="cli-mono">{os.numero || '—'}</span>
        {comDia && <span>{os.tecnico_nome || 'Sem técnico'}</span>}
        {(os.auxiliares_nomes || []).length > 0 && <span>+ {os.auxiliares_nomes.join(', ')}</span>}
      </span>
    </button>
  );
}

function Filtros({ filtros, tecnicos, eu, onFiltrar }) {
  const outros = (tecnicos || []).filter((p) => p.id !== eu?.id);
  const desconhecido = filtros.tec && filtros.tec !== TEC_EU && !outros.some((p) => p.id === filtros.tec);
  return (
    <div className="onu-barra" role="group" aria-label="Filtros das OS">
      <select className="entrada entrada-auto" aria-label="Técnico" value={filtros.tec} onChange={(e) => onFiltrar({ tec: e.target.value })}>
        <option value="">Técnico: todos</option>
        {eu?.id && <option value={TEC_EU}>Só as minhas</option>}
        {outros.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        {desconhecido && <option value={filtros.tec}>{filtros.tec}</option>}
      </select>
      <select className="entrada entrada-auto" aria-label="Motivo" value={filtros.motivo} onChange={(e) => onFiltrar({ motivo: e.target.value })}>
        <option value="">Motivo: todos</option>
        {MOTIVOS_OS.map((m) => <option key={m} value={m}>{rotuloMotivoOs(m)}</option>)}
      </select>
      {temFiltroExtraOs(filtros) && (
        <button type="button" className="btn btn-fantasma cad-btn" onClick={() => onFiltrar({ tec: '', motivo: '' })}>Limpar filtros</button>
      )}
    </div>
  );
}

function Semana({ dia, onFiltrar }) {
  const hoje = hojeBrt();
  return (
    <div className="onu-barra" role="group" aria-label="Semana da agenda">
      <button type="button" className="btn btn-fantasma cad-btn" onClick={() => onFiltrar({ dia: somarDias(dia, -DIAS_AGENDA) })}>← Semana anterior</button>
      <input type="date" className="entrada entrada-auto" aria-label="Começar a agenda no dia" value={dia}
        onChange={(e) => { if (e.target.value) onFiltrar({ dia: e.target.value }); }} />
      {dia !== hoje && <button type="button" className="btn btn-fantasma cad-btn" onClick={() => onFiltrar({ dia: '' })}>Hoje</button>}
      <button type="button" className="btn btn-fantasma cad-btn" onClick={() => onFiltrar({ dia: somarDias(dia, DIAS_AGENDA) })}>Próxima semana →</button>
    </div>
  );
}

function Agenda({ itens, dia, aberta, onAbrir }) {
  const dias = montarAgenda(itens, dia);
  return dias.map((d) => (
    <section key={d.data} className="ed-bloco" aria-labelledby={`os-dia-${d.data}`}>
      <div className="ed-bloco-cab">
        <h3 className="ed-bloco-titulo" id={`os-dia-${d.data}`}>{diaSemana(d.data)}{d.data === hojeBrt() ? ' · hoje' : ''}</h3>
        <span className="cli-nota">{d.total ? `${d.total} OS` : 'Livre'}</span>
      </div>
      {d.tecnicos.map((t) => (
        <div key={t.tecnico_id || 'sem'}>
          <p className="a5-item-titulo">{t.nome} · {t.itens.length} OS</p>
          <ul className="a5-lista">
            {t.itens.map((os) => <li key={os.id}><Cartao os={os} aberta={aberta === os.id} onAbrir={onAbrir} comDia={false} /></li>)}
          </ul>
        </div>
      ))}
    </section>
  ));
}

// `lista` vem de useListaOs (a pagina guarda: a gaveta troca o item depois de gravar).
export function ListaOs({ filtros, pop, eu, tecnicos, aberta, onFiltrar, onAbrir, lista }) {
  const agenda = filtros.visao === 'agenda';
  const extra = temFiltroExtraOs(filtros);
  return (
    <>
      <div className="mb-2">
        <Segmentado rotulo="Ver como" opcoes={VISOES} valor={filtros.visao} onEscolher={(v) => onFiltrar({ visao: v })} id="os-visao" />
      </div>
      <Abas rotulo="Status das OS" opcoes={ABAS_STATUS_OS} valor={filtros.status} onEscolher={(v) => onFiltrar({ status: v })}
        idBase={ID_ABAS} className="cli-abas-status mb-2" classeAba="cli-aba-st" />
      <Filtros filtros={filtros} tecnicos={tecnicos} eu={eu} onFiltrar={onFiltrar} />
      {agenda && <Semana dia={filtros.dia} onFiltrar={onFiltrar} />}
      <p className="cli-nota">
        POP: <b>{pop && pop !== 'Todos' ? pop : 'todos os seus'}</b> (seletor do topo).{' '}
        {agenda ? 'Por dia e técnico, na ordem da janela.' : 'Mais nova primeiro.'}
      </p>

      <div role="tabpanel" id={idPainel(ID_ABAS)} aria-labelledby={idAba(ID_ABAS, filtros.status)}>
        {lista.carregando && <Spinner />}
        {!lista.carregando && lista.erro && (
          <div className="aviso aviso-erro mb-2" role="alert">
            <span className="aviso-corpo">Não consegui ler as OS. {textoErroOs(lista.erro)}</span>
            <button type="button" className="btn btn-fantasma btn-pequeno" onClick={lista.recarregar}>Tentar de novo</button>
          </div>
        )}
        {!lista.carregando && !lista.erro && agenda && <Agenda itens={lista.itens} dia={filtros.dia} aberta={aberta} onAbrir={onAbrir} />}
        {!lista.carregando && !lista.erro && !agenda && lista.itens.length === 0 && (
          <div className="vazio">
            <div className="vazio-emoji">🧰</div>
            <div>{extra ? 'Nenhuma OS com estes filtros.' : 'Nenhuma OS aqui.'}</div>
            <div className="vazio-dica">{extra ? 'Limpe um filtro para ver mais.' : 'A OS nasce na ocorrência: abra uma e toque em "Gerar OS".'}</div>
          </div>
        )}
        {!lista.carregando && !agenda && lista.itens.length > 0 && (
          <>
            <div className="tabela-scroll">
              <table className="tabela cli-tabela">
                <thead>
                  <tr><th>Número</th><th>Cliente</th><th>Motivo</th><th>Agenda</th><th>Técnico</th><th>Prioridade</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {lista.itens.map((os) => <Linha key={os.id} os={os} aberta={aberta === os.id} onAbrir={onAbrir} />)}
                </tbody>
              </table>
            </div>
            <ul className="cli-cartoes">
              {lista.itens.map((os) => <li key={os.id}><Cartao os={os} aberta={aberta === os.id} onAbrir={onAbrir} /></li>)}
            </ul>
          </>
        )}
        {!lista.carregando && lista.erroMais && (
          <div className="aviso aviso-erro mt-2" role="alert"><span className="aviso-corpo">Não consegui carregar mais. {textoErroOs(lista.erroMais)}</span></div>
        )}
        {!lista.carregando && lista.proximo && (
          <div className="cli-mais">
            <button type="button" className="btn btn-fantasma cad-btn" onClick={lista.carregarMais} disabled={lista.maisCarregando}>
              {lista.maisCarregando ? 'Carregando…' : 'Carregar mais'}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
