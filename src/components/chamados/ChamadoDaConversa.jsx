// src/components/chamados/ChamadoDaConversa.jsx — o chamado aberto daquela
// conversa, dentro dela (F6 de .specs/planos/organizar-painel.md). Antes,
// "Virar chamado" abria o chamado e jogava o dono pra outra tela.
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiTool } from 'react-icons/fi';
import { api } from '../../api/client';

const ATIVOS = ['aberto', 'em_atendimento'];
// Compara pelos ultimos 8 digitos: a conversa pode estar com ou sem 55 e com
// ou sem o 9, e o chamado pode ter vindo de outro fluxo.
const digitos = (n) => String(n || '').split('@')[0].replace(/\D/g, '').slice(-8);

// O chamado ativo mais novo deste numero, ou null.
export function chamadoDaConversa(chamados, numero) {
  const alvo = digitos(numero);
  if (alvo.length < 8) return null;
  return (chamados || [])
    .filter(c => ATIVOS.includes(c.status) && digitos(c.numero) === alvo)
    .sort((a, b) => (Number(b.aberto_em) || 0) - (Number(a.aberto_em) || 0))[0] || null;
}

export function ChamadoDaConversa({ chamado, onMudou, podeOperar = true }) {
  const [agindo, setAgindo] = useState(false);
  const [erro, setErro] = useState(null);
  if (!chamado) return null;

  const agir = async (acao) => {
    setAgindo(true);
    setErro(null);
    try {
      await api.post(`/api/chamados/${chamado.id}/${acao}`);
      onMudou?.();
    } catch (e) {
      setErro(e.message);
    }
    setAgindo(false);
  };

  const emAtendimento = chamado.status === 'em_atendimento';
  return (
    <div className={`aviso ${emAtendimento ? 'aviso-alerta' : 'aviso-erro'} chamado-conversa`} role="status">
      <FiTool aria-hidden="true" />
      <span>
        <strong>{emAtendimento ? 'Chamado em atendimento' : 'Chamado aberto'}</strong>
        {chamado.motivo ? ` · ${chamado.motivo}` : ''}
      </span>
      <span className="page-acoes linha-fim">
        {podeOperar && !emAtendimento && (
          <button type="button" className="btn btn-pequeno" disabled={agindo} onClick={() => agir('assumir')}>Assumir</button>
        )}
        {podeOperar && <button type="button" className="btn btn-ok btn-pequeno" disabled={agindo} onClick={() => agir('fechar')}>Fechar chamado</button>}
        <Link to="/chamados" className="btn btn-fantasma btn-pequeno">Todos os chamados</Link>
      </span>
      {erro && <span className="dica mt-0">{erro}</span>}
    </div>
  );
}
