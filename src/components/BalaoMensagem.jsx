// src/components/BalaoMensagem.jsx — uma fala da conversa.
//
// Mensagem que o dono mandou direto pelo celular chega com `autor: 'celular'` e
// aparece do lado "nosso" com a marca "pelo celular". Apagar tira só do histórico
// do painel (o backend nao mexe no WhatsApp do cliente) e pede confirmacao antes.
import React, { useState } from 'react';
import { FiTrash2 } from 'react-icons/fi';
import { AnexoMensagem } from './AnexoMensagem';
import { fmtDate } from '../utils/formatadores';

export function BalaoMensagem({ numero, mensagem: m, podeApagar = false, onApagar }) {
  const [confirmando, setConfirmando] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [erro, setErro] = useState(null);

  const apagar = async () => {
    setApagando(true);
    setErro(null);
    try {
      await onApagar(m.id);
    } catch (e) {
      setErro(e.message || 'Não consegui apagar');
      setApagando(false);
    }
  };

  return (
    <div className={`balao ${m.direcao === 'saida' ? 'balao-saida' : 'balao-entrada'}`}>
      {/* Imagem com legenda tem os dois: a legenda é o texto. */}
      {m.texto ? <span className="balao-texto">{m.texto}</span> : null}
      {m.midia_id
        ? <AnexoMensagem numero={numero} mensagem={m} />
        : (!m.texto && <span className="balao-anexo">📎 {m.tipo}</span>)}
      <span className="balao-rodape">
        {podeApagar && !confirmando && (
          <button
            type="button"
            className="balao-apagar"
            onClick={() => setConfirmando(true)}
            aria-label="Apagar mensagem do painel"
            title="Apagar do painel"
          >
            <FiTrash2 aria-hidden="true" />
          </button>
        )}
        {m.autor === 'celular' && <span className="balao-origem">pelo celular</span>}
        <span className="balao-hora">{fmtDate(m.criado_em)}</span>
      </span>
      {confirmando && (
        <div className="balao-confirma" role="alert">
          <span>Apagar só do painel? No WhatsApp do cliente a mensagem continua.</span>
          <span className="balao-confirma-acoes">
            <button type="button" className="btn btn-perigo btn-pequeno" onClick={apagar} disabled={apagando}>
              {apagando ? 'Apagando…' : 'Apagar'}
            </button>
            <button type="button" className="btn btn-pequeno" onClick={() => { setConfirmando(false); setErro(null); }} disabled={apagando}>
              Cancelar
            </button>
          </span>
          {erro && <span className="aviso aviso-erro">{erro}</span>}
        </div>
      )}
    </div>
  );
}
