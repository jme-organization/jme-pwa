// src/components/atendimento/AcoesOcorrencia.jsx — mudar status, responsavel e
// classificacao de uma ocorrencia (so quem tem `ocorrencia.gerenciar`).
//
// Tudo manda a `versao` que esta na tela: versao velha = 409 e a gaveta relê e
// diz "alguem mudou" (via `escrever`). Encerrar pede a solucao, cancelar pede o
// motivo — as duas numa folha, confirmar por ultimo, embaixo. Cancelar e
// vermelho (definitivo nesta fatia: reabrir e `os.reabrir`, depois); encerrar
// e o fim normal do trabalho, botao primario. Sem animacao nos botoes: sao
// acoes de toda hora.
import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { Folha } from '../cadastro/Folha';
import {
  transicoesDe, verboStatus, opcoesAtivas, rotuloPrioridade, responsaveisPossiveis, PRIORIDADES, TEXTO_MAX,
} from '../../utils/atendimento';

const TIMEOUT_MS = 20000;
const base = (id) => `/api/atendimento/ocorrencias/${encodeURIComponent(id)}`;

function ErroFolha({ texto }) {
  if (!texto) return null;
  return <div className="aviso aviso-erro" role="alert"><span className="aviso-corpo">{texto}</span></div>;
}

function FolhaFechar({ para, ocupado, erro, onConfirmar, onFechar }) {
  const [texto, setTexto] = useState('');
  const encerrar = para === 'encerrada';
  const ok = texto.trim().length >= 3;
  return (
    <Folha
      titulo={encerrar ? 'Encerrar ocorrência' : 'Cancelar ocorrência'}
      frase={encerrar
        ? 'Escreva o que resolveu. Encerrada não volta para a fila e nada é enviado ao cliente.'
        : 'Cancelar é para ocorrência aberta por engano ou repetida. Não volta para a fila.'}
      ocupado={ocupado}
      onFechar={onFechar}
      id="atd-fechar"
    >
      <div className="wiz-campo">
        <label className="wiz-rotulo" htmlFor="atd-fechar-texto">{encerrar ? 'Solução' : 'Motivo'}</label>
        <textarea id="atd-fechar-texto" className="entrada" rows={3} maxLength={TEXTO_MAX} value={texto} onChange={(e) => setTexto(e.target.value)}
          placeholder={encerrar ? 'Ex.: conector trocado na CTO, cliente navegando' : 'Ex.: aberta duas vezes pela mesma ligação'} aria-describedby="atd-fechar-dica" />
        <div className="wiz-dica" id="atd-fechar-dica">Pelo menos 3 letras. Fica na linha do tempo.</div>
      </div>
      <ErroFolha texto={erro} />
      <div className="acao-folha-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={ocupado}>Voltar</button>
        <button
          type="button"
          className={encerrar ? 'btn btn-primario ed-btn' : 'acao-btn acao-btn--definitivo'}
          disabled={!ok || ocupado}
          onClick={() => onConfirmar(texto.trim())}
        >
          {ocupado ? 'Gravando…' : (encerrar ? 'Encerrar' : 'Cancelar ocorrência')}
        </button>
      </div>
    </Folha>
  );
}

function FolhaClassificar({ oc, config, ocupado, erro, onConfirmar, onFechar }) {
  const [f, setF] = useState({ tipo: oc.tipo || '', setor: oc.setor || '', prioridade: oc.prioridade || 'normal', classificacoes: oc.classificacoes || [] });
  const tipos = opcoesAtivas(config?.tipos, oc.tipo);
  const setores = opcoesAtivas(config?.setores, oc.setor);
  // Etiqueta que saiu do cadastro continua marcada (e da para tirar); nao se marca de novo.
  const tags = (config?.classificacoes || []).filter((t) => t && (t.ativo !== false || (oc.classificacoes || []).includes(t.id)));
  const mudou = {};
  for (const k of ['tipo', 'setor', 'prioridade']) if ((f[k] || '') !== (oc[k] || '')) mudou[k] = f[k];
  if (JSON.stringify([...f.classificacoes].sort()) !== JSON.stringify([...(oc.classificacoes || [])].sort())) mudou.classificacoes = f.classificacoes;
  const marcar = (id) => setF((x) => ({ ...x, classificacoes: x.classificacoes.includes(id) ? x.classificacoes.filter((t) => t !== id) : [...x.classificacoes, id] }));

  return (
    <Folha titulo="Classificar" frase="Mudar a prioridade recalcula o prazo a partir da abertura." ocupado={ocupado} onFechar={onFechar} id="atd-class">
      <div className="wiz-grade">
        <div className="wiz-campo">
          <label className="wiz-rotulo" htmlFor="atd-class-tipo">Tipo</label>
          <select id="atd-class-tipo" className="entrada" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
            {tipos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </select>
        </div>
        <div className="wiz-campo">
          <label className="wiz-rotulo" htmlFor="atd-class-setor">Setor</label>
          <select id="atd-class-setor" className="entrada" value={f.setor} onChange={(e) => setF({ ...f, setor: e.target.value })}>
            {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
        </div>
      </div>
      <div className="wiz-campo">
        <label className="wiz-rotulo" htmlFor="atd-class-pri">Prioridade</label>
        <select id="atd-class-pri" className="entrada" value={f.prioridade} onChange={(e) => setF({ ...f, prioridade: e.target.value })}>
          {PRIORIDADES.map((p) => <option key={p} value={p}>{rotuloPrioridade(p)}</option>)}
        </select>
      </div>
      {tags.length > 0 && (
        <fieldset className="wiz-sub">
          <legend className="wiz-rotulo">Classificações</legend>
          {tags.map((t) => {
            const marcada = f.classificacoes.includes(t.id);
            return (
              <label key={t.id} className="marcavel wiz-marcavel">
                <input type="checkbox" checked={marcada} onChange={() => marcar(t.id)}
                  disabled={!marcada && (f.classificacoes.length >= 10 || t.ativo === false)} />
                {t.nome}{t.ativo === false ? ' (fora do cadastro)' : ''}
              </label>
            );
          })}
        </fieldset>
      )}
      <ErroFolha texto={erro} />
      <div className="acao-folha-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={ocupado}>Voltar</button>
        <button type="button" className="btn btn-primario ed-btn" disabled={!Object.keys(mudou).length || ocupado} onClick={() => onConfirmar(mudou)}>
          {ocupado ? 'Gravando…' : 'Salvar classificação'}
        </button>
      </div>
    </Folha>
  );
}

// Lista de quem pode ser responsavel: so quem le /api/usuarios (dono/administrador).
// Sem isso, sobram "Assumir" e "Tirar responsável".
export function usePessoasAtendimento(ativo) {
  const [pessoas, setPessoas] = useState(null);
  useEffect(() => {
    if (!ativo) return undefined;
    let vivo = true;
    api.get('/api/usuarios')
      .then((r) => { if (vivo) setPessoas(responsaveisPossiveis(r?.usuarios)); })
      .catch(() => { if (vivo) setPessoas(null); });
    return () => { vivo = false; };
  }, [ativo]);
  return ativo ? pessoas : null;
}

/**
 * `escrever(fazer, { aviso, naFolha })` vem da gaveta e devolve
 * { ok, reler, texto }. Deu certo ou a gaveta releu (409 versao/transicao): a
 * folha fecha e o aviso fica na gaveta. Outro erro com folha aberta: a frase
 * fica dentro dela (o texto digitado nao se perde); sem folha, a gaveta mostra.
 */
export function AcoesOcorrencia({ oc, config, eu, pessoas, escrever, ocupado }) {
  const [folha, setFolha] = useState(null); // 'encerrada' | 'cancelada' | 'classificar'
  const [escolhido, setEscolhido] = useState('');
  const [erroFolha, setErroFolha] = useState('');
  // A folha (encerrar, cancelar, classificar) guarda a versao de QUANDO abriu:
  // o SSE pode reler a ocorrencia por baixo enquanto a pessoa digita, e mandar a
  // versao nova gravaria por cima do que ela nao viu. Assim vem o 409 e a gaveta avisa.
  const [versaoFolha, setVersaoFolha] = useState(null);
  const versao = oc.versao;

  const abrirFolha = (f) => { setErroFolha(''); setVersaoFolha(oc.versao); setFolha(f); };
  const depoisDaFolha = (r) => {
    if (r.ok || r.reler) { setFolha(null); return; }
    setErroFolha(r.texto);
  };

  const status = async (para, texto) => {
    const naFolha = para === 'encerrada' || para === 'cancelada';
    const corpo = { versao: naFolha ? versaoFolha : versao, status: para };
    if (para === 'encerrada') corpo.solucao = texto;
    if (para === 'cancelada') corpo.motivo = texto;
    const aviso = para === 'encerrada' ? 'Ocorrência encerrada' : para === 'cancelada' ? 'Ocorrência cancelada' : null;
    const r = await escrever(() => api.post(`${base(oc.id)}/status`, corpo, TIMEOUT_MS), { aviso, naFolha });
    if (naFolha) depoisDaFolha(r);
  };
  const responsavel = async (id) => {
    const r = await escrever(() => api.post(`${base(oc.id)}/responsavel`, { versao, responsavel_id: id }, TIMEOUT_MS), { aviso: id ? 'Responsável trocado' : 'Responsável retirado' });
    if (r.ok) setEscolhido('');
  };
  const classificar = async (mudou) => {
    depoisDaFolha(await escrever(() => api.patch(base(oc.id), { versao: versaoFolha, ...mudou }, TIMEOUT_MS), { aviso: 'Classificação salva', naFolha: true }));
  };

  const destinos = transicoesDe(oc.status);
  const leves = destinos.filter((d) => d !== 'encerrada' && d !== 'cancelada');
  const souEu = eu?.id && oc.responsavel_id === eu.id;
  const outras = Array.isArray(pessoas) ? pessoas.filter((p) => p.id !== oc.responsavel_id) : [];

  return (
    <section className="ed-bloco" aria-labelledby="atd-acoes-titulo">
      <div className="ed-bloco-cab"><h3 className="ed-bloco-titulo" id="atd-acoes-titulo">O que fazer</h3></div>

      <div className="cad-acoes">
        {leves.map((d) => (
          <button key={d} type="button" className="btn btn-fantasma cad-btn" disabled={ocupado} onClick={() => status(d)}>
            {verboStatus(d)}
          </button>
        ))}
        {destinos.includes('encerrada') && (
          <button type="button" className="btn btn-primario cad-btn" disabled={ocupado} onClick={() => abrirFolha('encerrada')}>Encerrar</button>
        )}
      </div>

      <dl className="ed-dl mt-3">
        <div className="ed-dl-linha"><dt>Responsável</dt><dd>{oc.responsavel_nome || 'Ninguém ainda'}</dd></div>
      </dl>
      <div className="cad-acoes">
        {eu?.id && !souEu && (
          <button type="button" className="btn btn-fantasma cad-btn" disabled={ocupado} onClick={() => responsavel(eu.id)}>Assumir</button>
        )}
        {oc.responsavel_id && (
          <button type="button" className="btn btn-fantasma cad-btn" disabled={ocupado} onClick={() => responsavel(null)}>Tirar responsável</button>
        )}
      </div>
      {outras.length > 0 && (
        <div className="a5-busca mt-2">
          <div className="a5-busca-linha">
            <div className="wiz-campo">
              <label className="wiz-rotulo" htmlFor="atd-atribuir">Passar para</label>
              <select id="atd-atribuir" className="entrada" value={escolhido} onChange={(e) => setEscolhido(e.target.value)} aria-describedby="atd-atribuir-dica">
                <option value="">Escolha a pessoa…</option>
                {outras.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
              <div className="wiz-dica" id="atd-atribuir-dica">Só aparece quem gerencia ocorrências. Quem não vê o POP desta é recusado pelo servidor.</div>
            </div>
            <button type="button" className="btn btn-primario cad-btn a5-busca-btn" disabled={!escolhido || ocupado} onClick={() => responsavel(escolhido)}>Atribuir</button>
          </div>
        </div>
      )}

      <div className="cad-acoes mt-3">
        <button type="button" className="btn btn-fantasma cad-btn" disabled={ocupado} onClick={() => abrirFolha('classificar')}>Classificar</button>
        {destinos.includes('cancelada') && (
          <button type="button" className="acao-btn acao-btn--definitivo" disabled={ocupado} onClick={() => abrirFolha('cancelada')}>Cancelar ocorrência</button>
        )}
      </div>

      {(folha === 'encerrada' || folha === 'cancelada') && (
        <FolhaFechar para={folha} ocupado={ocupado} erro={erroFolha} onConfirmar={(t) => status(folha, t)} onFechar={() => setFolha(null)} />
      )}
      {folha === 'classificar' && (
        <FolhaClassificar oc={oc} config={config} ocupado={ocupado} erro={erroFolha} onConfirmar={classificar} onFechar={() => setFolha(null)} />
      )}
    </section>
  );
}
