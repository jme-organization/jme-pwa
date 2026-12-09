// src/components/rede/Gaveta.jsx — gaveta lateral da tela Rede.
//
// Mesmo desenho e movimento da ficha do cliente (.cli-ficha: 600px no desktop,
// tela cheia no celular, entra em 240ms com --ease-gaveta e fecha sem animar).
// Quem abre e fecha e a URL (voltar do celular fecha). Escape, X e o veu
// fecham; o foco fica preso dentro e volta pra quem abriu.
import React, { useEffect, useRef } from 'react';
import { FiX } from 'react-icons/fi';

const FOCAVEIS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Gaveta({ rotulo, titulo, sub = null, onFechar, children }) {
  const aside = useRef(null);
  const fechar = useRef(null);
  const aoFechar = useRef(onFechar);
  aoFechar.current = onFechar;

  useEffect(() => {
    const anterior = document.activeElement;
    fechar.current?.focus();
    return () => { if (anterior && typeof anterior.focus === 'function') anterior.focus(); };
  }, []);

  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'Escape') { aoFechar.current(); return; }
      if (e.key !== 'Tab' || !aside.current) return;
      const itens = [...aside.current.querySelectorAll(FOCAVEIS)];
      if (!itens.length) return;
      const primeiro = itens[0];
      const ultimo = itens[itens.length - 1];
      const ativo = document.activeElement;
      if (!aside.current.contains(ativo)) { e.preventDefault(); primeiro.focus(); }
      else if (e.shiftKey && ativo === primeiro) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && ativo === ultimo) { e.preventDefault(); primeiro.focus(); }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, []);

  return (
    <div className="cli-ficha-veu" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <aside ref={aside} className="cli-ficha" role="dialog" aria-modal="true" aria-label={titulo}>
        <header className="cli-ficha-cab">
          <div className="cli-ficha-titulo">
            <span className="cli-ficha-rotulo">{rotulo}</span>
            <h2 className="cli-ficha-nome">{titulo}</h2>
            {sub && <div className="cli-ficha-sub">{sub}</div>}
          </div>
          <button ref={fechar} type="button" className="cli-ficha-fechar" onClick={onFechar} aria-label="Fechar">
            <FiX aria-hidden="true" />
          </button>
        </header>
        <div className="cli-ficha-corpo">{children}</div>
      </aside>
    </div>
  );
}
