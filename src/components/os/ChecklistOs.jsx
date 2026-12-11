// src/components/os/ChecklistOs.jsx — campos do checklist da OS (fatia E3).
//
// Um campo por item ativo do motivo, no vocabulario do formulario
// (`.wiz-campo`, `.marcavel`, `.entrada`). Item de foto mostra quantas ja
// chegaram ao servidor e quantas estao na fila, com o botao da camera.
// "Falta preencher" aparece so depois do 409 do servidor (ou da conferencia
// local no toque de concluir) — nunca enquanto a pessoa ainda esta digitando.
import React from 'react';
import { BotaoFoto } from './FotosOs';

const sufixo = (it) => (it.obrigatorio ? ' · obrigatório' : '');

function contagemFotos(enviadas, naFila) {
  const partes = [];
  partes.push(enviadas === 1 ? '1 foto enviada' : `${enviadas} fotos enviadas`);
  if (naFila) partes.push(`${naFila} na fila do aparelho`);
  return partes.join(' · ');
}

/**
 * `respostas` = rascunho (valor digitado); `onResponder(id, valor)`.
 * `marcados` = { id: frase } dos itens a destacar (falta ou valor errado).
 * `fotosPorItem` = o da OS; `naFila` = { item_id: n } das fotos ainda no aparelho.
 */
export function CamposChecklist({ itens, respostas, onResponder, marcados = {}, fotosPorItem = {}, naFila = {}, podeFotografar, preparando, onFoto, idBase = 'os-ck' }) {
  const ativos = (Array.isArray(itens) ? itens : []).filter((it) => it && it.ativo !== false);
  if (!ativos.length) return null;
  return (
    <fieldset className="wiz-sub">
      <legend className="wiz-rotulo">Checklist</legend>
      {ativos.map((it) => {
        const id = `${idBase}-${it.id}`;
        const erro = marcados[it.id] || null;
        const idErro = erro ? `${id}-erro` : undefined;
        const v = respostas?.[it.id];
        if (it.tipo === 'marcar') {
          return (
            <div key={it.id} className="wiz-campo">
              <label className="marcavel wiz-marcavel" htmlFor={id}>
                <input id={id} type="checkbox" checked={v === true} onChange={(e) => onResponder(it.id, e.target.checked)}
                  aria-invalid={erro ? true : undefined} aria-describedby={idErro} />
                {it.nome}{sufixo(it)}
              </label>
              {erro && <div className="wiz-erro" id={idErro}>{erro}</div>}
            </div>
          );
        }
        if (it.tipo === 'foto') {
          const enviadas = Number(fotosPorItem?.[it.id] ?? 0);
          return (
            <div key={it.id} className="wiz-campo">
              <span className="wiz-rotulo" id={`${id}-rotulo`}>{it.nome}{sufixo(it)}</span>
              <div className="os-ck-foto">
                <span className="wiz-dica" role="status">{contagemFotos(enviadas, naFila[it.id] || 0)}</span>
                {podeFotografar && (
                  <BotaoFoto id={id} rotulo={preparando ? 'Preparando foto…' : `Foto: ${it.nome}`} desabilitado={preparando} onArquivo={(f) => onFoto(f, it.id)} />
                )}
              </div>
              {erro && <div className="wiz-erro" id={idErro}>{erro}</div>}
            </div>
          );
        }
        const comum = {
          id, className: 'entrada', value: typeof v === 'string' ? v : (v ?? ''),
          onChange: (e) => onResponder(it.id, e.target.value), 'aria-invalid': erro ? true : undefined, 'aria-describedby': idErro,
        };
        return (
          <div key={it.id} className="wiz-campo">
            <label className="wiz-rotulo" htmlFor={id}>{it.nome}{sufixo(it)}</label>
            {it.tipo === 'opcao' && (
              <select {...comum}>
                <option value="">Escolha…</option>
                {(it.opcoes || []).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
              </select>
            )}
            {it.tipo === 'numero' && <input {...comum} type="text" inputMode="decimal" autoComplete="off" />}
            {it.tipo !== 'opcao' && it.tipo !== 'numero' && <input {...comum} type="text" maxLength={500} autoComplete="off" />}
            {erro && <div className="wiz-erro" id={idErro}>{erro}</div>}
          </div>
        );
      })}
    </fieldset>
  );
}
