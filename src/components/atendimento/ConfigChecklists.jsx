// src/components/atendimento/ConfigChecklists.jsx — checklist por motivo de OS
// (cadastro `checklists`, fatia E3; so acesso total).
//
// Um motivo por vez (select), a lista de itens com nome, tipo, obrigatorio e
// ativo; item de "escolha" ganha as opcoes, uma por linha. PUT
// /api/atendimento/config/checklists com a `versao` lida e SO o motivo
// editado (o servidor deixa os outros como estavam). Item NAO se apaga (o
// historico le o nome): "Ativo" desmarcado. So o item novo, ainda nao salvo,
// tem "Tirar". Mesmo desenho das outras listas do atendimento (`.a5-*`).
// Trocar de motivo com mudanca nao salva pergunta antes.
import React, { useRef, useState } from 'react';
import { idDoNome } from '../../utils/atendimento';
import { MOTIVOS_OS, rotuloMotivoOs } from '../../utils/os';
import {
  MAX_ITENS_CHECKLIST, TIPOS_ITEM_CHECKLIST, itensChecklistParaSalvar, opcoesDoTexto, problemaChecklist, textoDasOpcoes,
} from '../../utils/osChecklist';

const TEXTO_TROCAR = 'Tem uma mudança não salva neste checklist. Trocar de motivo mesmo assim? O que foi editado se perde.';

const copiar = (lista) => (Array.isArray(lista) ? lista : []).map((x) => ({ ...x, opcoesTexto: textoDasOpcoes(x.opcoes) }));

function EditarMotivo({ motivo, original, versao, salvando, Mensagem, msg, onSalvar }) {
  const idsOriginais = new Set(original.map((x) => x.id));
  const [itens, setItens] = useState(() => copiar(original));
  const [novo, setNovo] = useState('');
  const mudou = JSON.stringify(itensChecklistParaSalvar(itens)) !== JSON.stringify(itensChecklistParaSalvar(original));
  const problema = mudou ? problemaChecklist(itens) : null;
  const cheio = itens.length >= MAX_ITENS_CHECKLIST;

  const mudar = (i, campo, valor) => setItens((l) => l.map((x, j) => {
    if (j !== i) return x;
    if (campo === 'tipo' && idsOriginais.has(x.id)) return x;
    return { ...x, [campo]: valor };
  }));
  const mudarOpcoes = (i, texto) => setItens((l) => l.map((x, j) => {
    if (j !== i) return x;
    const antigas = original.find((o) => o.id === x.id)?.opcoes || [];
    return { ...x, opcoesTexto: texto, opcoes: opcoesDoTexto(texto, antigas) };
  }));
  const adicionar = () => {
    const nome = novo.trim();
    if (!nome || cheio) return;
    setItens((l) => [...l, { id: idDoNome(nome, l.map((x) => x.id)), nome, tipo: 'marcar', obrigatorio: false, ativo: true, opcoesTexto: '' }]);
    setNovo('');
  };
  return (
    <div {...(mudou ? { 'data-edicao-aberta': '' } : {})}>
      {!itens.length && <p className="cli-nota">{rotuloMotivoOs(motivo)} ainda não tem checklist: a OS conclui sem perguntar nada.</p>}
      <ul className="a5-lista">
        {itens.map((x, i) => {
          const base = `atd-ck-${motivo}-${x.id}`;
          const salvo = idsOriginais.has(x.id);
          return (
            <li key={x.id} className="a5-item">
              <div className="wiz-grade">
                <div className="wiz-campo">
                  <label className="wiz-rotulo" htmlFor={`${base}-nome`}>Item</label>
                  <input id={`${base}-nome`} className="entrada" value={x.nome} maxLength={80} onChange={(e) => mudar(i, 'nome', e.target.value)} />
                </div>
                <div className="wiz-campo">
                  <label className="wiz-rotulo" htmlFor={`${base}-tipo`}>Tipo</label>
                  <select id={`${base}-tipo`} className="entrada" value={x.tipo} disabled={salvo} aria-describedby={salvo ? `${base}-tipo-dica` : undefined}
                    onChange={(e) => mudar(i, 'tipo', e.target.value)}>
                    {TIPOS_ITEM_CHECKLIST.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
                  </select>
                  {salvo && <div className="wiz-dica" id={`${base}-tipo-dica`}>Tipo travado depois de salvo. Para mudar, desative e crie outro item.</div>}
                </div>
              </div>
              {x.tipo === 'opcao' && (
                <div className="wiz-campo">
                  <label className="wiz-rotulo" htmlFor={`${base}-opcoes`}>Opções (uma por linha)</label>
                  <textarea id={`${base}-opcoes`} className="entrada" rows={4} value={x.opcoesTexto || ''} onChange={(e) => mudarOpcoes(i, e.target.value)}
                    placeholder={'Drop rompido\nConector sujo\nOutro'} />
                </div>
              )}
              <div className="a5-item-cab">
                <label className="marcavel wiz-marcavel">
                  <input type="checkbox" checked={x.obrigatorio === true} onChange={() => mudar(i, 'obrigatorio', x.obrigatorio !== true)} />
                  Obrigatório (trava o concluir)
                </label>
                <label className="marcavel wiz-marcavel">
                  <input type="checkbox" checked={x.ativo !== false} onChange={() => mudar(i, 'ativo', x.ativo === false)} />
                  Ativo{x.ativo === false ? ' (não aparece para o técnico; o histórico continua lendo)' : ''}
                </label>
                {!idsOriginais.has(x.id) && (
                  <button type="button" className="btn btn-fantasma cad-btn a5-tirar" onClick={() => setItens((l) => l.filter((_, j) => j !== i))}>Tirar</button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="a5-busca">
        <div className="a5-busca-linha">
          <div className="wiz-campo">
            <label className="wiz-rotulo" htmlFor={`atd-ck-novo-${motivo}`}>Novo item</label>
            <input id={`atd-ck-novo-${motivo}`} className="entrada" value={novo} maxLength={80} disabled={cheio} onChange={(e) => setNovo(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); adicionar(); } }} placeholder={cheio ? `Limite de ${MAX_ITENS_CHECKLIST} itens` : 'Ex.: Foto da CTO'} />
          </div>
          <button type="button" className="btn btn-fantasma cad-btn a5-busca-btn" onClick={adicionar} disabled={!novo.trim() || cheio}>Adicionar</button>
        </div>
      </div>
      {problema && <div className="aviso aviso-alerta mt-2" role="status"><span className="aviso-corpo">{problema}</span></div>}
      <div className="mt-2"><Mensagem msg={msg} /></div>
      <div className="ed-pe">
        <button type="button" className="btn btn-fantasma ed-btn" disabled={!mudou || salvando} onClick={() => setItens(copiar(original))}>Desfazer</button>
        <button type="button" className="btn btn-primario ed-btn" disabled={!mudou || Boolean(problema) || salvando}
          onClick={() => onSalvar({ versao, valores: { [motivo]: itensChecklistParaSalvar(itens) } })}>
          {salvando ? 'Salvando…' : 'Salvar checklist'}
        </button>
      </div>
    </div>
  );
}

/** `salvar(corpo)` = o PUT do ConfigAtendimento (com o 409 de versao tratado la). */
export function ConfigChecklists({ config, msg, salvando, Mensagem, onSalvar }) {
  const [motivo, setMotivo] = useState(MOTIVOS_OS[0]);
  const caixa = useRef(null);
  const valores = config?.checklists && typeof config.checklists === 'object' ? config.checklists : {};
  const versao = Number(config?.versoes?.checklists ?? 0);
  const trocar = (m) => {
    if (m === motivo) return;
    if (caixa.current?.querySelector('[data-edicao-aberta]') && !window.confirm(TEXTO_TROCAR)) return;
    setMotivo(m);
  };
  return (
    <div ref={caixa}>
      <p className="cli-nota">
        O que o técnico preenche antes de concluir a OS, por motivo. Item obrigatório trava o concluir; foto obrigatória pede a foto pela câmera.
        Até {MAX_ITENS_CHECKLIST} itens por motivo.
      </p>
      <div className="wiz-campo">
        <label className="wiz-rotulo" htmlFor="atd-ck-motivo">Motivo da OS</label>
        <select id="atd-ck-motivo" className="entrada entrada-auto" value={motivo} onChange={(e) => trocar(e.target.value)}>
          {MOTIVOS_OS.map((m) => <option key={m} value={m}>{rotuloMotivoOs(m)} ({(valores[m] || []).filter((x) => x.ativo !== false).length})</option>)}
        </select>
      </div>
      <EditarMotivo key={`${motivo}-${versao}`} motivo={motivo} original={Array.isArray(valores[motivo]) ? valores[motivo] : []} versao={versao}
        salvando={salvando} Mensagem={Mensagem} msg={msg} onSalvar={onSalvar} />
    </div>
  );
}
