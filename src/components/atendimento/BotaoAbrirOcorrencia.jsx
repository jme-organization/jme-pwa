// src/components/atendimento/BotaoAbrirOcorrencia.jsx — botao + folha "Abrir ocorrência".
//
// Usado na fila, na aba Atendimento da ficha e na conversa do WhatsApp. So
// aparece com o atendimento novo ligado (GET /api/atendimento/config = 200) e
// com `ocorrencia.abrir`; desligado (503), backend antigo (404), sem acesso
// (403) ou erro: o botao nao existe e a tela fica exatamente como era.
import React, { useState } from 'react';
import { FiFileText } from 'react-icons/fi';
import { useEu, usePode } from '../../contexts/AuthContext';
import { useAtendimentoEstado } from '../../hooks/useAtendimentoEstado';
import { FolhaAbrirOcorrencia } from './FolhaAbrirOcorrencia';

/** O botao vai aparecer? (a conversa decide por isso se mostra o "Virar chamado" antigo). */
export function useAbrirOcorrenciaDisponivel() {
  const eu = useEu();
  const pode = usePode();
  const atd = useAtendimentoEstado(!eu?.backendAntigo);
  return { disponivel: atd.estado === 'ligado' && pode('ocorrencia.abrir'), atd };
}

export function BotaoAbrirOcorrencia({ vinculo, inicial, alvo, fixa = false, className = 'btn btn-info', onCriada }) {
  const { disponivel, atd } = useAbrirOcorrenciaDisponivel();
  const [aberta, setAberta] = useState(false);

  if (!disponivel) return null;

  return (
    <>
      <button type="button" className={className} onClick={() => setAberta(true)}>
        <FiFileText aria-hidden="true" /> Abrir ocorrência
      </button>
      {aberta && (
        <FolhaAbrirOcorrencia
          config={atd.config}
          vinculo={vinculo}
          inicial={inicial}
          alvo={alvo}
          fixa={fixa}
          onFechar={() => setAberta(false)}
          onCriada={onCriada}
        />
      )}
    </>
  );
}
