// src/components/cockpit/BuscaRapida.jsx — paleta de busca (Ctrl/Cmd+K).
// Acha cliente (mesma rota da busca global) e atalha para as telas principais.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiSearch } from 'react-icons/fi';
import { api } from '../../api/client';
import { removerAcentos } from '../../utils/formatadores';
import { useEu } from '../../contexts/AuthContext';
import { GRUPOS } from '../Sidebar';
import { podeVerRota } from '../../utils/acesso';

// Atalhos de tela = o proprio menu (antes era uma lista a parte, que ja tinha
// divergido: "Atendimentos", "/onus"). Mesmas regras de quem ve o que.
export const DESTINOS = GRUPOS.flatMap(g => g.itens.map(({ to, rotulo, precisaCadastro, precisaAtendimento, precisaOs, busca = '' }) => ({ to, rotulo, precisaCadastro, precisaAtendimento, precisaOs, busca })));

export function BuscaRapida({ aberto, onFechar, cadastroLigado = false, atendimentoLigado = false, osLigado = false }) {
  const [q, setQ] = useState('');
  const [clientes, setClientes] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const navigate = useNavigate();
  const campo = useRef(null);
  const eu = useEu();

  useEffect(() => {
    if (!aberto) return undefined;
    campo.current?.focus();
    // Captura: a busca e a camada de cima, entao o Esc e dela e nao chega na gaveta.
    const tecla = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      onFechar();
    };
    document.addEventListener('keydown', tecla, true);
    return () => document.removeEventListener('keydown', tecla, true);
  }, [aberto, onFechar]);

  useEffect(() => {
    if (!aberto || q.trim().length < 2) return undefined;
    let vivo = true;
    const timer = setTimeout(async () => {
      setBuscando(true);
      setFalhou(false);
      try {
        const json = await api.get(`/api/clientes/busca-global?q=${encodeURIComponent(q.trim())}`);
        if (vivo) setClientes(Array.isArray(json) ? json.slice(0, 8) : []);
      } catch (_) {
        if (vivo) { setClientes([]); setFalhou(true); }
      } finally {
        if (vivo) setBuscando(false);
      }
    }, 300);
    return () => { vivo = false; clearTimeout(timer); };
  }, [q, aberto]);

  const destinos = useMemo(() => {
    const alvo = removerAcentos(q.trim().toLowerCase());
    return DESTINOS
      .filter(d => !d.precisaCadastro || cadastroLigado)
      .filter(d => !d.precisaAtendimento || atendimentoLigado)
      .filter(d => !d.precisaOs || osLigado)
      .filter(d => !eu || (d.to === '/painel/equipe' ? !eu.backendAntigo && podeVerRota(eu, d.to) : podeVerRota(eu, d.to)))
      .filter(d => !alvo || removerAcentos(`${d.rotulo} ${d.busca}`.toLowerCase()).includes(alvo));
  }, [q, cadastroLigado, atendimentoLigado, osLigado, eu]);

  if (!aberto) return null;

  const ir = (caminho) => { onFechar(); setQ(''); navigate(caminho); };
  const buscaValida = q.trim().length >= 2;
  const lista = buscaValida ? clientes : [];
  const nada = buscaValida && !buscando && lista.length === 0 && destinos.length === 0;

  const aoEnter = (e) => {
    if (e.key !== 'Enter') return;
    if (lista[0]) ir(`/clientes?base=${lista[0].base_id}&cliente=${lista[0].id}`);
    else if (destinos[0]) ir(destinos[0].to);
  };

  return (
    <div className="busca-rapida-veu" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="busca-rapida" role="dialog" aria-modal="true" aria-label="Busca rápida">
        <div className="busca-rapida-campo">
          <FiSearch aria-hidden="true" />
          <input
            ref={campo}
            value={q}
            onChange={e => setQ(e.target.value)}
            onKeyDown={aoEnter}
            placeholder="Buscar cliente por nome, CPF ou login…"
            aria-label="Buscar"
          />
          <span className="busca-rapida-esc">Esc</span>
        </div>
        <ul className="busca-rapida-lista">
          {buscaValida && (
            <>
              <li className="busca-rapida-grupo">Clientes{buscando ? ' · buscando…' : ''}</li>
              {falhou && <li className="busca-rapida-vazia">Não consegui buscar agora. Tente de novo.</li>}
              {!falhou && !buscando && lista.length === 0 && (
                <li className="busca-rapida-vazia">Nenhum cliente encontrado.</li>
              )}
              {lista.map(c => (
                <li key={c.id}>
                  <button type="button" className="busca-rapida-opcao" onClick={() => ir(`/clientes?base=${c.base_id}&cliente=${c.id}`)}>
                    <span>{c.nome}</span>
                    <span className="busca-rapida-meta">{c.telefone || c.cpf || '—'} · {c.base_nome}</span>
                  </button>
                </li>
              ))}
            </>
          )}
          {destinos.length > 0 && <li className="busca-rapida-grupo">Ir para</li>}
          {destinos.map(d => (
            <li key={d.to}>
              <button type="button" className="busca-rapida-opcao" onClick={() => ir(d.to)}>{d.rotulo}</button>
            </li>
          ))}
          {nada && <li className="busca-rapida-vazia">Nada encontrado.</li>}
        </ul>
      </div>
    </div>
  );
}
