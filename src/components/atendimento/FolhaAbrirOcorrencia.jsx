// src/components/atendimento/FolhaAbrirOcorrencia.jsx — "Abrir ocorrência" (fatia E1).
//
// Folha que sobe do pe (`.acao-folha`, o mesmo movimento das folhas da ficha:
// 200ms, fecha sem animar). Abre de tres lugares: a fila (escolhe o cliente
// aqui), a aba Atendimento da ficha (o contrato ja vem) e a conversa do
// WhatsApp (origem whatsapp + numero da conversa). O POP sai do contrato no
// servidor, nunca daqui.
//
// Chave de idempotencia: nasce ao abrir a folha e vale ate dar certo — toque
// repetido e retry de rede mandam a MESMA (o backend devolve a mesma
// ocorrencia, 200 `repetido`). 409 `chave_reusada` (a primeira gravou e o corpo
// mudou depois) nao troca sozinha: so o botao "Abrir como ocorrência nova".
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { Folha } from '../cadastro/Folha';
import { novaChave } from '../../utils/acoesRede';
import { avisar } from '../../utils/toast';
import { urlLista } from '../../utils/clientes';
import {
  corpoAbrir, errosAbrir, opcoesAtivas, padraoDoTipo, nomeDe, rotuloPrioridade, textoErroAtd, linkOcorrencia,
  PRIORIDADES, DESCRICAO_MAX,
} from '../../utils/atendimento';

const TIMEOUT_MS = 20000;
const chaveNova = () => `oc-${novaChave()}`;

function Campo({ id, rotulo, opcional, erro, dica, children }) {
  return (
    <div className="wiz-campo">
      <label className="wiz-rotulo" htmlFor={id}>
        {rotulo}{opcional && <span className="wiz-opcional"> (opcional)</span>}
      </label>
      {children}
      {dica && <div className="wiz-dica" id={`${id}-dica`}>{dica}</div>}
      {erro && <div className="wiz-erro" id={`${id}-erro`} role="alert">{erro}</div>}
    </div>
  );
}

// Busca do cliente (so quando a folha abre sem contrato): a mesma lista da tela
// Clientes. Resposta de um texto que ja mudou e descartada.
function EscolherCliente({ escolhido, onEscolher }) {
  const [q, setQ] = useState('');
  const [busca, setBusca] = useState({ texto: '', itens: [], estado: 'parado' }); // parado | buscando | falhou

  useEffect(() => {
    const texto = q.trim();
    if (texto.length < 2) return undefined;
    let vivo = true;
    const t = setTimeout(async () => {
      setBusca({ texto, itens: [], estado: 'buscando' });
      try {
        const r = await api.get(urlLista({ busca: texto, limite: 6 }), TIMEOUT_MS);
        if (vivo) setBusca({ texto, itens: Array.isArray(r?.clientes) ? r.clientes.slice(0, 6) : [], estado: 'parado' });
      } catch {
        if (vivo) setBusca({ texto, itens: [], estado: 'falhou' });
      }
    }, 300);
    return () => { vivo = false; clearTimeout(t); };
  }, [q]);

  if (escolhido) {
    return (
      <div className="a5-item">
        <div className="a5-item-cab">
          <div className="a5-item-texto">
            <span className="a5-item-titulo">{escolhido.nome}</span>
            <span className="a5-item-meta">Contrato {escolhido.id}{escolhido.pop ? ` · ${escolhido.pop}` : ''}</span>
          </div>
          <button type="button" className="btn btn-fantasma cad-btn" onClick={() => onEscolher(null)}>Trocar</button>
        </div>
      </div>
    );
  }
  const atual = q.trim().length >= 2 && busca.texto === q.trim() ? busca : { itens: [], estado: q.trim().length >= 2 ? 'buscando' : 'parado' };
  return (
    <>
      <input
        id="atd-abrir-cliente" className="entrada" value={q} onChange={(e) => setQ(e.target.value)}
        placeholder="Nome, CPF ou login" autoComplete="off" aria-describedby="atd-abrir-cliente-dica"
      />
      {atual.estado === 'buscando' && <p className="cli-nota" role="status">Buscando…</p>}
      {atual.estado === 'falhou' && <p className="cli-nota" role="status">Não consegui buscar agora. Escreva o contato abaixo ou tente de novo.</p>}
      {atual.estado === 'parado' && q.trim().length >= 2 && atual.itens.length === 0 && <p className="cli-nota" role="status">Nenhum cliente com esse texto.</p>}
      {atual.itens.length > 0 && (
        <ul className="a5-lista" aria-label="Clientes encontrados">
          {atual.itens.map((c) => (
            <li key={c.id} className="a5-item">
              <div className="a5-item-cab">
                <div className="a5-item-texto">
                  <span className="a5-item-titulo">{c.nome || 'Sem nome'}</span>
                  <span className="a5-item-meta">{[c.login, c.pop, c.status].filter(Boolean).join(' · ') || `Contrato ${c.id}`}</span>
                </div>
                <button type="button" className="btn btn-fantasma cad-btn" onClick={() => onEscolher({ id: String(c.id), nome: c.nome || `Contrato ${c.id}`, pop: c.pop || null })}>
                  Escolher
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/**
 * vinculo: { contrato_id?, cliente_id?, conversa_numero?, origem? }
 * inicial: { contato_nome?, contato_telefone? }
 * alvo: frase de quem e (ficha/conversa); sem contrato no vinculo, a folha busca o cliente.
 */
export function FolhaAbrirOcorrencia({ config, vinculo = {}, inicial = {}, alvo = null, fixa = false, onFechar, onCriada }) {
  const [chave, setChave] = useState(chaveNova);
  const [form, setForm] = useState(() => ({
    tipo: '', descricao: '', contato_nome: inicial.contato_nome || '', contato_telefone: inicial.contato_telefone || '',
    origem: '', setor: '', prioridade: '', classificacoes: [], obs_interna: '', contrato_id: '',
  }));
  const [cliente, setCliente] = useState(null);
  const [erros, setErros] = useState({});
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);
  const [criada, setCriada] = useState(null);

  const tipos = opcoesAtivas(config?.tipos);
  const setores = opcoesAtivas(config?.setores);
  const origens = opcoesAtivas(config?.origens);
  const tags = opcoesAtivas(config?.classificacoes);
  const padrao = useMemo(() => padraoDoTipo(config, form.tipo), [config, form.tipo]);
  const temContrato = Boolean(vinculo.contrato_id);

  const mudar = (campo, valor) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    // Trocar o tipo muda o setor padrao: o erro do setor e do tipo anterior.
    setErros((e) => (e[campo] || (campo === 'tipo' && e.setor) ? { ...e, [campo]: undefined, ...(campo === 'tipo' ? { setor: undefined } : {}) } : e));
    setErro(null);
  };
  const marcarTag = (id) => mudar('classificacoes', form.classificacoes.includes(id) ? form.classificacoes.filter((t) => t !== id) : [...form.classificacoes, id]);
  // O nome do titular entra como contato so se o campo estiver vazio; trocar o
  // cliente tira o nome que veio dele (nunca o que a pessoa digitou).
  const escolherCliente = (c) => {
    const anterior = cliente;
    setCliente(c);
    setForm((f) => {
      let nome = f.contato_nome;
      if (!c && anterior && nome === anterior.nome) nome = '';
      if (c && !nome.trim()) nome = c.nome;
      return { ...f, contrato_id: c ? c.id : '', contato_nome: nome };
    });
    setErros((e) => ({ ...e, contato_nome: undefined }));
    setErro(null);
  };

  const enviar = async (e) => {
    e.preventDefault();
    if (enviando) return;
    const achados = errosAbrir(form, vinculo, config);
    setErros(achados);
    if (Object.keys(achados).length) {
      const campo = Object.keys(achados)[0];
      document.getElementById(`atd-abrir-${campo}`)?.focus();
      return;
    }
    setEnviando(true);
    setErro(null);
    try {
      const r = await api.post('/api/atendimento/ocorrencias', corpoAbrir(form, vinculo, chave), TIMEOUT_MS);
      const oc = r?.ocorrencia || null;
      setCriada(oc || {});
      avisar(oc?.protocolo ? `Ocorrência ${oc.protocolo} aberta` : 'Ocorrência aberta');
      onCriada?.(oc);
    } catch (err) {
      setErro(err);
    } finally {
      setEnviando(false);
    }
  };

  const novaTentativa = () => { setChave(chaveNova()); setErro(null); };

  if (criada) {
    return (
      <Folha titulo="Ocorrência aberta" fixa={fixa} onFechar={onFechar} id="atd-abrir">
        <p className="acao-folha-frase">Protocolo para passar ao cliente:</p>
        <p className="a5-doc cli-mono" data-testid="protocolo">{criada.protocolo || '—'}</p>
        <p className="cli-nota">
          Prioridade {rotuloPrioridade(criada.prioridade)} · setor {nomeDe(config?.setores, criada.setor)}. Nada foi enviado ao cliente.
        </p>
        <div className="acao-folha-pe">
          <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar}>Fechar</button>
          {criada.id && (
            <Link className="btn btn-primario ed-btn" to={linkOcorrencia(criada.id)} onClick={onFechar}>Ver na fila</Link>
          )}
        </div>
      </Folha>
    );
  }

  const reusada = erro?.corpo?.codigo === 'chave_reusada';
  const ariaErro = (c) => (erros[c] ? { 'aria-invalid': true, 'aria-describedby': `atd-abrir-${c}-erro` } : {});

  return (
    <Folha
      titulo="Abrir ocorrência"
      frase={alvo || 'Registre o que o cliente relatou. O protocolo sai na hora; nada é enviado ao cliente.'}
      ocupado={enviando}
      fixa={fixa}
      onFechar={onFechar}
      id="atd-abrir"
    >
      <form onSubmit={enviar} noValidate>
        {!temContrato && (
          <Campo id="atd-abrir-cliente" rotulo="Cliente" opcional dica="Com o cliente escolhido, a ocorrência entra no POP dele e aparece na ficha.">
            <EscolherCliente escolhido={cliente} onEscolher={escolherCliente} />
          </Campo>
        )}

        <Campo id="atd-abrir-tipo" rotulo="Tipo" erro={erros.tipo}>
          <select id="atd-abrir-tipo" className={`entrada ${erros.tipo ? 'entrada--erro' : ''}`} value={form.tipo} onChange={(e) => mudar('tipo', e.target.value)} {...ariaErro('tipo')}>
            <option value="">Escolha…</option>
            {tipos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </select>
        </Campo>

        <Campo id="atd-abrir-descricao" rotulo="O que o cliente relatou" erro={erros.descricao}>
          <textarea
            id="atd-abrir-descricao" className={`entrada ${erros.descricao ? 'entrada--erro' : ''}`} rows={3} maxLength={DESCRICAO_MAX}
            value={form.descricao} onChange={(e) => mudar('descricao', e.target.value)} placeholder="Ex.: sem internet desde ontem à noite, luz da ONU vermelha"
            {...ariaErro('descricao')}
          />
        </Campo>

        <fieldset className="wiz-sub">
          <legend className="wiz-rotulo">Quem entrou em contato</legend>
          <div className="wiz-grade">
            <Campo id="atd-abrir-contato_nome" rotulo="Nome" opcional={temContrato || Boolean(cliente)} erro={erros.contato_nome}>
              <input id="atd-abrir-contato_nome" className={`entrada ${erros.contato_nome ? 'entrada--erro' : ''}`} value={form.contato_nome} maxLength={80}
                onChange={(e) => mudar('contato_nome', e.target.value)} autoComplete="off" {...ariaErro('contato_nome')} />
            </Campo>
            <Campo id="atd-abrir-contato_telefone" rotulo="Telefone" opcional erro={erros.contato_telefone}>
              <input id="atd-abrir-contato_telefone" className={`entrada ${erros.contato_telefone ? 'entrada--erro' : ''}`} value={form.contato_telefone}
                inputMode="tel" maxLength={20} onChange={(e) => mudar('contato_telefone', e.target.value)} placeholder="DDD + número" {...ariaErro('contato_telefone')} />
            </Campo>
          </div>
        </fieldset>

        <div className="wiz-grade">
          <Campo id="atd-abrir-prioridade" rotulo="Prioridade">
            <select id="atd-abrir-prioridade" className="entrada" value={form.prioridade} onChange={(e) => mudar('prioridade', e.target.value)}>
              <option value="">{form.tipo ? `Padrão do tipo (${rotuloPrioridade(padrao.prioridade)})` : 'Padrão do tipo'}</option>
              {PRIORIDADES.map((p) => <option key={p} value={p}>{rotuloPrioridade(p)}</option>)}
            </select>
          </Campo>
          <Campo id="atd-abrir-setor" rotulo="Setor" erro={erros.setor}>
            <select id="atd-abrir-setor" className={`entrada ${erros.setor ? 'entrada--erro' : ''}`} value={form.setor} onChange={(e) => mudar('setor', e.target.value)} {...ariaErro('setor')}>
              <option value="">{!form.tipo ? 'Padrão do tipo' : padrao.setor ? `Padrão do tipo (${nomeDe(config?.setores, padrao.setor)})` : 'Escolha… (o tipo não tem padrão)'}</option>
              {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </select>
          </Campo>
        </div>

        {vinculo.origem ? (
          <p className="cli-nota">Chegou por: <b>{nomeDe(config?.origens, vinculo.origem)}</b>.</p>
        ) : (
          <Campo id="atd-abrir-origem" rotulo="Por onde chegou">
            <select id="atd-abrir-origem" className="entrada" value={form.origem} onChange={(e) => mudar('origem', e.target.value)}>
              <option value="">{nomeDe(config?.origens, 'telefone')} (padrão)</option>
              {origens.filter((o) => o.id !== 'telefone').map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
            </select>
          </Campo>
        )}

        <details className="wiz-detalhe">
          <summary>Classificações e observação interna{form.classificacoes.length ? ` · ${form.classificacoes.length} marcada(s)` : ''}</summary>
          {tags.length > 0 && (
            <fieldset className="wiz-sub">
              <legend className="wiz-rotulo">Por que entrou em contato (até 10)</legend>
              {tags.map((t) => (
                <label key={t.id} className="marcavel wiz-marcavel">
                  <input type="checkbox" checked={form.classificacoes.includes(t.id)} onChange={() => marcarTag(t.id)}
                    disabled={!form.classificacoes.includes(t.id) && form.classificacoes.length >= 10} />
                  {t.nome}
                </label>
              ))}
            </fieldset>
          )}
          <Campo id="atd-abrir-obs" rotulo="Observação interna" opcional dica="Só a equipe vê.">
            <textarea id="atd-abrir-obs" className="entrada" rows={2} maxLength={DESCRICAO_MAX} value={form.obs_interna} onChange={(e) => mudar('obs_interna', e.target.value)} />
          </Campo>
        </details>

        {erro && (
          <div className="aviso aviso-erro" role="alert">
            <span className="aviso-corpo">
              {textoErroAtd(erro)}
              {reusada && <span className="aviso-detalhe">Se for mesmo outra ocorrência, abra como nova. Se não, feche: a primeira já está na fila.</span>}
            </span>
          </div>
        )}

        <div className="acao-folha-pe">
          <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={enviando}>Cancelar</button>
          {reusada
            ? <button type="button" className="btn btn-primario ed-btn" onClick={novaTentativa}>Abrir como ocorrência nova</button>
            : <button type="submit" className="btn btn-primario ed-btn" disabled={enviando}>{enviando ? 'Abrindo…' : 'Abrir ocorrência'}</button>}
        </div>
      </form>
    </Folha>
  );
}
