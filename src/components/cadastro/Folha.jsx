// src/components/cadastro/Folha.jsx — folha de confirmacao que sobe do pe da ficha.
//
// Mesmo desenho e movimento da folha das acoes do tecnico (`.acao-folha`,
// DESIGN.md "Acoes do tecnico na ficha"): entra 200ms de baixo, fecha sem
// animar, botao de confirmar por ultimo. Aqui so a casca: veu, foco, Escape.
import React, { useEffect, useRef } from 'react';

// `fixa`: aberta fora da gaveta (tela Pendencias): o veu cobre a tela inteira.
export function Folha({ titulo, frase, ocupado = false, onFechar, children, id = 'cad-folha', fixa = false }) {
  const caixa = useRef(null);
  const aoFechar = useRef(onFechar);
  useEffect(() => { aoFechar.current = onFechar; }, [onFechar]);
  const ocupadoRef = useRef(ocupado);
  useEffect(() => { ocupadoRef.current = ocupado; }, [ocupado]);

  // Foco entra na folha (sem abrir o teclado do celular) e volta pra quem abriu.
  useEffect(() => {
    const anterior = document.activeElement;
    caixa.current?.focus();
    return () => { if (anterior && typeof anterior.focus === 'function') anterior.focus(); };
  }, []);

  const fecharSeLivre = () => { if (!ocupadoRef.current) aoFechar.current(); };

  const tecla = (e) => {
    if (e.key !== 'Escape') return;
    // A ficha tambem fecha no Escape (listener no document): aqui fecha so a folha.
    e.stopPropagation();
    e.nativeEvent?.stopImmediatePropagation?.();
    fecharSeLivre();
  };

  return (
    <div className={`acao-folha-veu${fixa ? ' acao-folha-veu--tela' : ''}`} onMouseDown={(e) => { if (e.target === e.currentTarget) fecharSeLivre(); }} onKeyDown={tecla}>
      <div ref={caixa} className="acao-folha" role="dialog" aria-modal="true" aria-labelledby={`${id}-titulo`} tabIndex={-1}>
        <h3 className="acao-folha-titulo" id={`${id}-titulo`}>{titulo}</h3>
        {frase && <p className="acao-folha-frase">{frase}</p>}
        {children}
      </div>
    </div>
  );
}
