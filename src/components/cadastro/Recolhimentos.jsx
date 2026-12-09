// src/components/cadastro/Recolhimentos.jsx — aba "Recolhimentos": buscar o
// equipamento na casa do cliente depois de um cancelamento (decisao 2 do dono:
// por enquanto uma tarefa simples). Concluir pede so uma nota opcional.
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import { Spinner } from '../Spinner';
import { usePode } from '../../contexts/AuthContext';
import { ESTADOS_RECOLHER, textoEquipamentos } from '../../utils/cadastro';
import { fmtQuando } from '../../utils/acesso';
import { linkFicha } from '../../utils/rede';
import { avisar } from '../../utils/toast';
import { AvisoCortada, Concluir, FiltroEstado, useFila } from './Tarefas';

const OPCOES = [{ id: 'concluir', rotulo: 'Equipamento recolhido', corpo: {}, classe: 'btn-info' }];

const textoComodato = (n) => (n === 1 ? '1 equipamento' : `${n} equipamentos`);

// Fatia A5: recolhimento que leva equipamento em comodato. Concluir NAO devolve o
// comodato sozinho (decisao 7 do dono): quem recolheu confirma o que voltou.
function comodatoDoItem(it) {
  const n = Array.isArray(it?.comodato_ids) ? it.comodato_ids.length : 0;
  if (!n) return null;
  return {
    campo: 'comodato_devolvido',
    rotulo: `Equipamento devolvido (${textoComodato(n)} em comodato)`,
    dica: 'marque só se voltou mesmo: o comodato do contrato fica como devolvido',
  };
}

export function Recolhimentos() {
  const pode = usePode();
  const [estado, setEstado] = useState('aberto');
  const { itens, erro, cortada, carregar } = useFila('/api/cadastro/recolhimentos', estado);
  const [aviso, setAviso] = useState('');
  const opera = pode('atendimento.operar');

  const aoFeito = (texto, problema) => {
    if (texto) avisar(texto, 'ok');
    setAviso(problema || '');
    carregar();
  };

  return (
    <div>
      <div className="eq-topo">
        <FiltroEstado rotulo="Quais recolhimentos" opcoes={ESTADOS_RECOLHER} valor={estado} onEscolher={(v) => { setAviso(''); setEstado(v); }} />
      </div>
      {aviso && <div className="aviso aviso-alerta mb-3" role="alert"><span className="aviso-corpo">{aviso}</span></div>}
      {erro && (
        <div className="aviso aviso-erro mb-3">
          <span className="aviso-corpo">Não consegui ler os recolhimentos.<span className="aviso-detalhe">{erro}</span></span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={carregar}>Tentar de novo</button>
        </div>
      )}
      {itens === null && <Spinner />}
      <AvisoCortada cortada={cortada} />
      {itens && !erro && itens.length === 0 && (
        <div className="vazio">
          <div className="vazio-emoji">📦</div>
          <div>{estado === 'aberto' ? 'Nenhum equipamento para recolher.' : 'Nenhum recolhimento concluído ainda.'}</div>
          <div className="vazio-dica">Quem cancela um contrato pode abrir o recolhimento; ele aparece aqui.</div>
        </div>
      )}
      {itens && itens.length > 0 && (
        <ul className="cad-lista">
          {itens.map((it) => (
            <li key={it.id} className="cad-item">
              <div className="ped-cab">
                <span className="ped-quem">Recolher equipamento</span>
                <Link className="cad-link" to={linkFicha(it.contrato_id, 'contrato')}>
                  Contrato {it.contrato_id} <FiArrowRight aria-hidden="true" />
                </Link>
                <time className="aud-quando" dateTime={it.criado_em || undefined}>{fmtQuando(it.criado_em)}</time>
              </div>
              <div className="ped-o-que">{textoEquipamentos(it.equipamentos)}</div>
              <div className="aud-meta">
                {it.motivo && <span>{it.motivo === 'cancelamento' ? 'por cancelamento' : it.motivo}</span>}
                {it.criado_por && <span>aberto por <span className="aud-quem">{it.criado_por}</span></span>}
                {it.concluido_por && <span>recolhido por <span className="aud-quem">{it.concluido_por}</span> em {fmtQuando(it.concluido_em)}</span>}
              </div>
              {it.nota && <blockquote className="ped-motivo">{it.nota}</blockquote>}
              {Array.isArray(it.comodato_devolvidos) && it.comodato_devolvidos.length > 0 && (
                <div className="aud-meta"><span>{textoComodato(it.comodato_devolvidos.length)} devolvido no comodato</span></div>
              )}
              {it.estado === 'aberto' && opera && (
                <Concluir
                  url={`/api/cadastro/recolhimentos/${encodeURIComponent(it.id)}/concluir`}
                  opcoes={OPCOES}
                  onFeito={aoFeito}
                  marcavel={comodatoDoItem(it)}
                  textoFeito={(_, { marcado } = {}) => `Contrato ${it.contrato_id}: equipamento recolhido${marcado ? ' e devolvido no comodato' : ''}.`}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
