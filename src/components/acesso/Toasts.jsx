// src/components/acesso/Toasts.jsx — avisos curtos no rodape ("Pedido enviado").
// Entra com 200ms (DESIGN.md, escala de movimento), sai sem animar: sumir
// rapido e o que se espera de um aviso que ja foi lido.
import React, { useEffect, useRef, useState } from 'react';
import { EVENTO_TOAST } from '../../utils/toast';

const DURACAO_MS = 4500;

export function Toasts() {
  const [itens, setItens] = useState([]);
  const seq = useRef(0);
  const timers = useRef(new Map());

  useEffect(() => {
    const mapa = timers.current;
    const aoAvisar = (e) => {
      const { texto, tom = 'ok' } = e.detail || {};
      if (!texto) return;
      const id = ++seq.current;
      setItens(atual => [...atual.slice(-2), { id, texto, tom }]);
      mapa.set(id, setTimeout(() => {
        mapa.delete(id);
        setItens(atual => atual.filter(i => i.id !== id));
      }, DURACAO_MS));
    };
    window.addEventListener(EVENTO_TOAST, aoAvisar);
    return () => {
      window.removeEventListener(EVENTO_TOAST, aoAvisar);
      mapa.forEach(clearTimeout);
      mapa.clear();
    };
  }, []);

  const fechar = (id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setItens(atual => atual.filter(i => i.id !== id));
  };

  return (
    <div className="toasts" role="status" aria-live="polite">
      {itens.map(i => (
        <div key={i.id} className={`toast toast--${i.tom}`}>
          <span className="toast-texto">{i.texto}</span>
          <button type="button" className="toast-fechar" onClick={() => fechar(i.id)} aria-label="Fechar aviso">×</button>
        </div>
      ))}
    </div>
  );
}
