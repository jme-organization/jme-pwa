// src/components/os/ComodatoConcluirOs.jsx — campos da fatia E4 na folha Concluir:
// equipamento entregue em comodato (instalacao / troca_equipamento) e
// confirmacao de equipamento devolvido (OS gerada de recolhimento).
// Nenhuma classe nova: `.wiz-sub`, `.wiz-campo`, `.wiz-grade`, `.marcavel`.
import React from 'react';
import { FiPlus } from 'react-icons/fi';
import { TIPOS_EQUIPAMENTO } from '../../utils/cadastroA5';
import { textoEquipamentos } from '../../utils/cadastro';
import { MAX_COMODATO_CONCLUIR, itemComodatoConcluirVazio } from '../../utils/osChecklist';

/** Equipamentos entregues na instalacao ou troca (ate 5; linha vazia e ignorada). */
export function CamposComodatoConcluir({ osId, comodato = [], onMudar, erros = {}, tentou = false }) {
  const lista = comodato.length ? comodato : [itemComodatoConcluirVazio()];
  const atualizar = (idx, campo, valor) => {
    const prox = lista.map((it, i) => (i === idx ? { ...it, [campo]: valor } : it));
    onMudar(prox);
  };
  const adicionar = () => {
    if (lista.length < MAX_COMODATO_CONCLUIR) onMudar([...lista, itemComodatoConcluirVazio()]);
  };
  const tirar = (idx) => {
    const prox = lista.filter((_, i) => i !== idx);
    onMudar(prox.length ? prox : [itemComodatoConcluirVazio()]);
  };

  return (
    <fieldset className="wiz-sub">
      <legend className="wiz-rotulo">Equipamento entregue (comodato · opcional)</legend>
      <p className="cli-nota mb-2">Preencha o serial ou MAC do equipamento que ficou com o cliente. Se falhar, a OS conclui mesmo assim e aparece a oferta para registrar depois.</p>
      {lista.map((item, i) => {
        const base = `os-cmd-${osId}-${i}`;
        const erroSerial = tentou ? erros[`comodato.${i}.serial`] : '';
        const erroMac = tentou ? erros[`comodato.${i}.mac`] : '';
        return (
          <div key={base} className={i > 0 ? 'ed-contato-campos mt-2' : undefined}>
            <div className="wiz-grade">
              <div className="wiz-campo">
                <label className="wiz-rotulo" htmlFor={`${base}-tipo`}>Tipo</label>
                <select id={`${base}-tipo`} className="entrada" value={item.tipo || 'onu'} onChange={(e) => atualizar(i, 'tipo', e.target.value)}>
                  {TIPOS_EQUIPAMENTO.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
                </select>
              </div>
              <div className="wiz-campo">
                <label className="wiz-rotulo" htmlFor={`${base}-serial`}>Serial</label>
                <input
                  id={`${base}-serial`} className="entrada cli-mono" maxLength={40} autoCapitalize="characters" autoComplete="off"
                  value={item.serial || ''} onChange={(e) => atualizar(i, 'serial', e.target.value.toUpperCase())}
                  placeholder="Ex.: ZTEG12345678"
                  aria-invalid={erroSerial ? true : undefined} aria-describedby={erroSerial ? `${base}-serial-erro` : undefined}
                />
                {erroSerial && <div className="wiz-erro" id={`${base}-serial-erro`}>{erroSerial}</div>}
              </div>
            </div>
            <div className="wiz-grade">
              <div className="wiz-campo">
                <label className="wiz-rotulo" htmlFor={`${base}-modelo`}>Modelo (opcional)</label>
                <input id={`${base}-modelo`} className="entrada" maxLength={60} value={item.modelo || ''} onChange={(e) => atualizar(i, 'modelo', e.target.value)} placeholder="Ex.: F660, HG8145" />
              </div>
              <div className="wiz-campo">
                <label className="wiz-rotulo" htmlFor={`${base}-mac`}>MAC (opcional)</label>
                <input
                  id={`${base}-mac`} className="entrada cli-mono" maxLength={17} autoCapitalize="characters" autoComplete="off"
                  value={item.mac || ''} onChange={(e) => atualizar(i, 'mac', e.target.value.toUpperCase())}
                  placeholder="AA:BB:CC:DD:EE:FF"
                  aria-invalid={erroMac ? true : undefined} aria-describedby={erroMac ? `${base}-mac-erro` : undefined}
                />
                {erroMac && <div className="wiz-erro" id={`${base}-mac-erro`}>{erroMac}</div>}
              </div>
            </div>
            {lista.length > 1 && (
              <div className="cad-acoes mb-2">
                <button type="button" className="btn btn-fantasma a5-tirar" onClick={() => tirar(i)}>Tirar equipamento {i + 1}</button>
              </div>
            )}
          </div>
        );
      })}
      {lista.length < MAX_COMODATO_CONCLUIR && (
        <div className="cad-acoes">
          <button type="button" className="btn btn-fantasma cad-btn" onClick={adicionar}>
            <FiPlus aria-hidden="true" /> Outro equipamento
          </button>
        </div>
      )}
    </fieldset>
  );
}

/** OS gerada de um recolhimento: caixa desmarcada por padrao (decisao 7 do dono). */
export function CampoDevolucaoRecolhimento({ os, devolvido, onMudar }) {
  if (!os?.recolhimento_id) return null;
  const n = Array.isArray(os.comodato_recolher_ids) ? os.comodato_recolher_ids.length : 0;
  if (!n) {
    return <p className="cli-nota mb-2">Concluir esta OS também fecha o recolhimento ligado a ela.</p>;
  }
  const quantos = n === 1 ? '1 equipamento' : `${n} equipamentos`;
  return (
    <fieldset className="wiz-sub">
      <legend className="wiz-rotulo">Recolhimento</legend>
      {Array.isArray(os.equipamentos) && os.equipamentos.length > 0 && (
        <p className="cli-nota mb-2">Equipamento na lista: {textoEquipamentos(os.equipamentos)}.</p>
      )}
      <label className="marcavel wiz-marcavel">
        <input type="checkbox" checked={Boolean(devolvido)} onChange={(e) => onMudar(e.target.checked)} />
        <span>
          Equipamento devolvido ({quantos} em comodato)
          <span className="ed-aviso-dica"> · marque só se voltou mesmo: fecha o recolhimento e dá baixa no comodato</span>
        </span>
      </label>
    </fieldset>
  );
}
