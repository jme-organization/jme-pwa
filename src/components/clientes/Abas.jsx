// src/components/clientes/Abas.jsx — lista de abas acessivel (padrao WAI-ARIA
// "tabs" com ativacao automatica): setas/Home/End movem e ja escolhem, so a
// aba escolhida fica no Tab (tabindex movel). Quem guarda a escolha e a URL.
//
// Trocar de aba nao anima (DESIGN.md, "Abas — lista e ficha"): e acao de toda
// hora e de teclado.
import React, { useRef } from 'react';
import { indiceAbaPorTecla } from '../../utils/clientes';

export const idAba = (base, valor) => `${base}-aba-${valor || 'todos'}`;
export const idPainel = (base) => `${base}-painel`;

export function Abas({ rotulo, opcoes, valor, onEscolher, idBase, className = '', classeAba = '' }) {
  const refs = useRef([]);
  const atual = Math.max(0, opcoes.findIndex(o => o.valor === valor));

  const aoTeclar = (e) => {
    const novo = indiceAbaPorTecla(e.key, atual, opcoes.length);
    if (novo === null) return;
    e.preventDefault();
    const alvo = refs.current[novo];
    alvo?.focus();
    alvo?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    onEscolher(opcoes[novo].valor);
  };

  return (
    <div className={className} role="tablist" aria-label={rotulo} onKeyDown={aoTeclar}>
      {opcoes.map((o, i) => {
        const ativa = i === atual;
        return (
          <button
            key={o.valor || 'todos'}
            ref={el => { refs.current[i] = el; }}
            id={idAba(idBase, o.valor)}
            type="button"
            role="tab"
            aria-selected={ativa}
            aria-controls={idPainel(idBase)}
            tabIndex={ativa ? 0 : -1}
            className={`${classeAba} ${o.classe || ''}`.trim()}
            onClick={() => onEscolher(o.valor)}
          >
            {o.conteudo || o.rotulo}
          </button>
        );
      })}
    </div>
  );
}
