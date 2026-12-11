// src/components/atendimento/ConfigAtendimento.jsx — cadastros do atendimento (so acesso total).
//
// Setores, tipos (com setor e prioridade padrao), classificacoes, origens e o
// prazo (SLA) por prioridade, e o checklist por motivo de OS (ConfigChecklists).
// PUT /api/atendimento/config/:tipo com a `versao`
// lida: 409 versao = alguem gravou antes, a tela relê e recomeca do que o
// servidor tem. Item NAO se apaga (o historico le o nome): tira-se com
// "Ativo" desmarcado. So o item novo, ainda nao salvo, tem "Tirar".
// Mesmo desenho das listas da tela Cadastro · Configuracoes (`.a5-*`).
import React, { useState } from 'react';
import { api } from '../../api/client';
import { avisar } from '../../utils/toast';
import { configAtendimentoMudou } from '../../hooks/useAtendimentoEstado';
import { ConfigChecklists } from './ConfigChecklists';
import {
  PRIORIDADES, fmtHoras, idDoNome, itensParaSalvar, lerSla, problemaLista, rotuloPrioridade, textoErroAtd,
} from '../../utils/atendimento';

const TIMEOUT_MS = 20000;

const FRASE = {
  setores: 'Para onde a ocorrência vai. Setor que é padrão de um tipo ativo não se desativa.',
  tipos: 'O assunto da ocorrência. O setor e a prioridade padrão vêm preenchidos ao abrir (quem abre pode trocar).',
  classificacoes: 'As etiquetas de "por que entram em contato". Servem para contar depois.',
  origens: 'Por onde a ocorrência chegou.',
};

function Mensagem({ msg }) {
  if (!msg) return null;
  return <div className={`aviso aviso-${msg.tom} mb-2`} role="status"><span className="aviso-corpo">{msg.texto}</span></div>;
}

// Gravou (ou alguem gravou antes): todo hook montado relê — menu, fila, folhas abertas
// em outra parte do painel — e o rascunho daqui remonta da versao nova.
async function salvar(tipo, corpo, { setMsg, setSalvando }) {
  setSalvando(true);
  setMsg(null);
  try {
    await api.put(`/api/atendimento/config/${tipo}`, corpo, TIMEOUT_MS);
    avisar('Cadastro salvo');
    configAtendimentoMudou();
  } catch (e) {
    if (e?.status === 409 && e?.corpo?.codigo === 'versao') {
      setMsg({ tom: 'alerta', texto: 'Alguém mudou este cadastro agora. Recarreguei: confira e refaça a mudança.' });
      configAtendimentoMudou();
    } else {
      setMsg({ tom: 'erro', texto: textoErroAtd(e) });
    }
  } finally {
    setSalvando(false);
  }
}

function EditarLista({ tipo, config, msg, setMsg }) {
  const original = Array.isArray(config?.[tipo]) ? config[tipo] : [];
  const idsOriginais = new Set(original.map((x) => x.id));
  const [itens, setItens] = useState(() => original.map((x) => ({ ...x })));
  const [novo, setNovo] = useState('');
  const [salvando, setSalvando] = useState(false);
  const setores = config?.setores || [];
  const mudou = JSON.stringify(itensParaSalvar(tipo, itens)) !== JSON.stringify(itensParaSalvar(tipo, original));
  const problema = mudou ? problemaLista(tipo, itens, setores) : null;

  const mudar = (i, campo, valor) => setItens((l) => l.map((x, j) => (j === i ? { ...x, [campo]: valor } : x)));
  const adicionar = () => {
    const nome = novo.trim();
    if (!nome) return;
    const item = { id: idDoNome(nome, itens.map((x) => x.id)), nome, ativo: true };
    if (tipo === 'tipos') { item.setor_padrao = setores.find((s) => s.ativo !== false)?.id || null; item.prioridade_padrao = 'normal'; }
    setItens((l) => [...l, item]);
    setNovo('');
  };
  const enviar = () => salvar(tipo, { versao: Number(config?.versoes?.[tipo] ?? 0), itens: itensParaSalvar(tipo, itens) }, { setMsg, setSalvando });

  return (
    <div {...(mudou ? { 'data-edicao-aberta': '' } : {})}>
      <p className="cli-nota">{FRASE[tipo]}</p>
      <ul className="a5-lista">
        {itens.map((x, i) => (
          <li key={x.id} className="a5-item">
            <div className={tipo === 'tipos' ? 'wiz-grade' : undefined}>
              <div className="wiz-campo">
                <label className="wiz-rotulo" htmlFor={`atd-cfg-${tipo}-${x.id}`}>Nome</label>
                <input id={`atd-cfg-${tipo}-${x.id}`} className="entrada" value={x.nome} maxLength={80} onChange={(e) => mudar(i, 'nome', e.target.value)} />
              </div>
              {tipo === 'tipos' && (
                <div className="wiz-campo">
                  <label className="wiz-rotulo" htmlFor={`atd-cfg-setor-${x.id}`}>Setor padrão</label>
                  <select id={`atd-cfg-setor-${x.id}`} className="entrada" value={x.setor_padrao || ''} onChange={(e) => mudar(i, 'setor_padrao', e.target.value || null)}>
                    <option value="">Nenhum</option>
                    {setores.filter((s) => s.ativo !== false || s.id === x.setor_padrao).map((s) => <option key={s.id} value={s.id}>{s.nome}{s.ativo === false ? ' (inativo)' : ''}</option>)}
                  </select>
                </div>
              )}
              {tipo === 'tipos' && (
                <div className="wiz-campo">
                  <label className="wiz-rotulo" htmlFor={`atd-cfg-pri-${x.id}`}>Prioridade padrão</label>
                  <select id={`atd-cfg-pri-${x.id}`} className="entrada" value={x.prioridade_padrao || 'normal'} onChange={(e) => mudar(i, 'prioridade_padrao', e.target.value)}>
                    {PRIORIDADES.map((p) => <option key={p} value={p}>{rotuloPrioridade(p)}</option>)}
                  </select>
                </div>
              )}
            </div>
            <div className="a5-item-cab">
              <label className="marcavel wiz-marcavel">
                <input type="checkbox" checked={x.ativo !== false} onChange={() => mudar(i, 'ativo', x.ativo === false)} />
                Ativo{x.ativo === false ? ' (não aparece para escolher; o histórico continua lendo)' : ''}
              </label>
              {!idsOriginais.has(x.id) && (
                <button type="button" className="btn btn-fantasma cad-btn a5-tirar" onClick={() => setItens((l) => l.filter((_, j) => j !== i))}>Tirar</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="a5-busca">
        <div className="a5-busca-linha">
          <div className="wiz-campo">
            <label className="wiz-rotulo" htmlFor={`atd-cfg-novo-${tipo}`}>Novo item</label>
            <input id={`atd-cfg-novo-${tipo}`} className="entrada" value={novo} maxLength={80} onChange={(e) => setNovo(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); adicionar(); } }} placeholder="Nome do item" />
          </div>
          <button type="button" className="btn btn-fantasma cad-btn a5-busca-btn" onClick={adicionar} disabled={!novo.trim()}>Adicionar</button>
        </div>
      </div>
      {problema && <div className="aviso aviso-alerta mt-2" role="status"><span className="aviso-corpo">{problema}</span></div>}
      <div className="mt-2"><Mensagem msg={msg} /></div>
      <div className="ed-pe">
        <button type="button" className="btn btn-fantasma ed-btn" disabled={!mudou || salvando} onClick={() => { setItens(original.map((x) => ({ ...x }))); setMsg(null); }}>Desfazer</button>
        <button type="button" className="btn btn-primario ed-btn" disabled={!mudou || Boolean(problema) || salvando} onClick={enviar}>{salvando ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </div>
  );
}

function EditarSla({ config, msg, setMsg }) {
  const original = config?.sla || {};
  const [horas, setHoras] = useState(() => Object.fromEntries(PRIORIDADES.map((p) => [p, String(original[p] ?? '')])));
  const [salvando, setSalvando] = useState(false);
  const lido = lerSla(horas);
  const mudou = PRIORIDADES.some((p) => String(original[p] ?? '') !== String(horas[p]).trim());

  return (
    <div {...(mudou ? { 'data-edicao-aberta': '' } : {})}>
      <p className="cli-nota">Prazo para atender, em horas, contado da abertura. É só prazo e cor (“atrasada”): nada acontece sozinho. Vale para as próximas ocorrências e para quem mudar de prioridade.</p>
      <div className="wiz-grade">
        {PRIORIDADES.map((p) => (
          <div key={p} className="wiz-campo">
            <label className="wiz-rotulo" htmlFor={`atd-sla-${p}`}>{rotuloPrioridade(p)} (horas)</label>
            <input id={`atd-sla-${p}`} className="entrada" inputMode="numeric" value={horas[p]} onChange={(e) => setHoras((h) => ({ ...h, [p]: e.target.value }))} aria-describedby={`atd-sla-${p}-dica`} />
            <div className="wiz-dica" id={`atd-sla-${p}-dica`}>{fmtHoras(Number(horas[p]))}</div>
          </div>
        ))}
      </div>
      {mudou && lido.erro && <div className="aviso aviso-alerta mt-2" role="status"><span className="aviso-corpo">{lido.erro}</span></div>}
      <div className="mt-2"><Mensagem msg={msg} /></div>
      <div className="ed-pe">
        <button type="button" className="btn btn-primario ed-btn" disabled={!mudou || Boolean(lido.erro) || salvando}
          onClick={() => salvar('sla', { versao: Number(config?.versoes?.sla ?? 0), valores: lido.valores }, { setMsg, setSalvando })}>
          {salvando ? 'Salvando…' : 'Salvar prazos'}
        </button>
      </div>
    </div>
  );
}

function EditarChecklists({ config, msg, setMsg }) {
  const [salvando, setSalvando] = useState(false);
  return <ConfigChecklists config={config} msg={msg} salvando={salvando} Mensagem={Mensagem} onSalvar={(corpo) => salvar('checklists', corpo, { setMsg, setSalvando })} />;
}

export function ConfigAtendimento({ config, cadastro }) {
  // Rascunho nasce da versao lida: gravou (ou alguem gravou), recomeca do que o servidor tem.
  const chave = `${cadastro}-${config?.versoes?.[cadastro] ?? 0}`;
  // A mensagem mora aqui: o 409 relê a config e o rascunho remonta, a frase fica.
  const [msg, setMsg] = useState(null);
  const [deQual, setDeQual] = useState(cadastro);
  if (deQual !== cadastro) { setDeQual(cadastro); setMsg(null); }
  return (
    <section className="card card-pad a5-cfg" aria-label="Cadastros do atendimento">
      {cadastro === 'sla' && <EditarSla key={chave} config={config} msg={msg} setMsg={setMsg} />}
      {cadastro === 'checklists' && <EditarChecklists config={config} msg={msg} setMsg={setMsg} />}
      {cadastro !== 'sla' && cadastro !== 'checklists' && <EditarLista key={chave} tipo={cadastro} config={config} msg={msg} setMsg={setMsg} />}
    </section>
  );
}
