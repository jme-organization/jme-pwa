// src/components/novoCliente/Campos.jsx — pecas do wizard "Novo cliente".
// Vocabulario no .specs/DESIGN.md, "Novo cliente (wizard, fatia A2)".
import React, { useState } from 'react';
import { FiCheck, FiChevronDown } from 'react-icons/fi';
import { PASSOS } from '../../utils/novoCliente';

/** id do input a partir do caminho do campo ("quem.nome" -> "nc-quem-nome"). */
export const idCampo = (campo) => `nc-${String(campo).replace(/\./g, '-')}`;

/**
 * Campo com rotulo, erro e dica. `children` = o controle; sem children, um
 * <input class="entrada"> ligado a valor/onMudar.
 */
export function Campo({
  campo, rotulo, valor, onMudar, erro, dica, opcional = false, tipo = 'text', children,
  onBlur, inputMode, autoComplete, autoCapitalize, placeholder, maxLength, className = '', status,
}) {
  const id = idCampo(campo);
  const idErro = `${id}-erro`;
  const idDica = `${id}-dica`;
  const descrito = [erro ? idErro : null, dica ? idDica : null, status ? `${id}-status` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`wiz-campo ${className}`.trim()}>
      <label className="wiz-rotulo" htmlFor={id}>
        {rotulo}{opcional && <span className="wiz-opcional"> (opcional)</span>}
      </label>
      {children
        ? React.cloneElement(children, { id, 'aria-invalid': erro ? true : undefined, 'aria-describedby': descrito })
        : (
          <input
            id={id}
            className={`entrada ${erro ? 'entrada--erro' : ''}`.trim()}
            type={tipo}
            value={valor ?? ''}
            onChange={(e) => onMudar(e.target.value)}
            onBlur={onBlur}
            inputMode={inputMode}
            autoCapitalize={autoCapitalize}
            autoComplete={autoComplete}
            placeholder={placeholder}
            maxLength={maxLength}
            aria-invalid={erro ? true : undefined}
            aria-describedby={descrito}
          />
        )}
      {status && <div id={`${id}-status`} className={`wiz-status wiz-status--${status.tom}`} role="status">{status.texto}</div>}
      {erro && <div id={idErro} className="wiz-erro">{erro}</div>}
      {dica && <div id={idDica} className="wiz-dica">{dica}</div>}
    </div>
  );
}

/**
 * Seletor segmentado de escolha unica (radiogroup, tabindex movel, setas).
 * opcoes: [{ valor, rotulo }]. Alvo de 48px; a escolhida usa o fundo solido de
 * acao. `rotuloId` liga ao rotulo visivel; `erro`/`legendaId` entram no
 * aria-describedby. `grade` deixa quebrar linha (4 opcoes no celular).
 */
export function Segmentado({ rotulo, rotuloId, opcoes, valor, onEscolher, id, erro, legendaId, grade = false, obrigatorio = false }) {
  // Setas andam em circulo; Home/End vao para a primeira/ultima (padrao WAI-ARIA radiogroup).
  const aoTeclar = (e, i) => {
    const n = opcoes.length;
    let alvo = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') alvo = (i + 1) % n;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') alvo = (i - 1 + n) % n;
    else if (e.key === 'Home') alvo = 0;
    else if (e.key === 'End') alvo = n - 1;
    if (alvo === null) return;
    e.preventDefault();
    onEscolher(opcoes[alvo].valor);
    e.currentTarget.parentElement?.querySelectorAll('button')[alvo]?.focus();
  };
  const algumaEscolhida = opcoes.some((o) => o.valor === valor);
  const idErro = id ? `${id}-erro` : undefined;
  const descrito = [erro ? idErro : null, legendaId].filter(Boolean).join(' ') || undefined;
  return (
    <>
    <div
      className={`segmentado ${grade ? 'segmentado--grade' : ''} ${erro ? 'segmentado--erro' : ''}`.trim()}
      role="radiogroup"
      aria-label={rotuloId ? undefined : rotulo}
      aria-labelledby={rotuloId}
      aria-describedby={descrito}
      aria-invalid={erro ? true : undefined}
      aria-required={obrigatorio ? true : undefined}
      id={id}
    >
      {opcoes.map((o, i) => {
        const escolhida = o.valor === valor;
        return (
          <button
            key={String(o.valor)}
            type="button"
            role="radio"
            aria-checked={escolhida}
            tabIndex={escolhida || (!algumaEscolhida && i === 0) ? 0 : -1}
            onClick={() => onEscolher(o.valor)}
            onKeyDown={(e) => aoTeclar(e, i)}
          >
            {o.rotulo}
          </button>
        );
      })}
    </div>
    {erro && <div id={idErro} className="wiz-erro">{erro}</div>}
    </>
  );
}

/**
 * "Avancado · N campos · K preenchidos", recolhido. Abre sozinho quando um
 * campo de dentro tem erro (`forcarAberto`), para o erro nunca ficar escondido.
 */
export function Avancado({ contagem, rotulo, forcarAberto = false, children, id }) {
  const [aberto, setAberto] = useState(false);
  const mostra = aberto || forcarAberto;
  return (
    <div className="avancado">
      <button
        type="button"
        className="avancado-gatilho"
        aria-expanded={mostra}
        aria-controls={id}
        onClick={() => setAberto(!mostra)}
      >
        <span>{rotulo(contagem)}</span>
        <FiChevronDown aria-hidden="true" className={`avancado-seta ${mostra ? 'avancado-seta--aberta' : ''}`} />
      </button>
      {mostra && <div className="avancado-corpo" id={id}>{children}</div>}
    </div>
  );
}

/**
 * Indicador dos 4 passos. Passo ja feito volta com um toque (botao); o atual e
 * os futuros sao texto. No celular so o atual mostra o nome.
 */
export function Passos({ atual, onIr, feitos }) {
  return (
    <ol className="passos" aria-label="Passos do cadastro">
      {PASSOS.map((p, i) => {
        const feito = feitos.includes(i) && i !== atual;
        const classe = `passo ${i === atual ? 'passo--atual' : ''} ${feito ? 'passo--feito' : ''}`.trim();
        const conteudo = (
          <>
            <span className="passo-num" aria-hidden="true">{feito ? <FiCheck /> : i + 1}</span>
            <span className="passo-rotulo">{p.rotulo}</span>
          </>
        );
        return (
          <li key={p.id} className={classe} aria-current={i === atual ? 'step' : undefined}>
            {feito
              ? <button type="button" className="passo-botao" onClick={() => onIr(i)} aria-label={`Voltar para ${p.rotulo} (feito)`}>{conteudo}</button>
              : <span className="passo-botao passo-botao--texto">{conteudo}</span>}
          </li>
        );
      })}
    </ol>
  );
}
