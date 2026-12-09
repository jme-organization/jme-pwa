// src/components/cadastro/AplicarSgp.jsx — aba "Aplicar no SGP": tarefa MANUAL.
//
// Mudanca feita no nosso cadastro que o SGP ainda precisa saber (ponte desligada,
// ponte que recusou, mudanca que a ponte nao cobre). Alguem faz no SGP e marca
// "Feito no SGP" (ou ignora). "Fechar os ja feitos" fecha sozinho os itens que a
// copia do SGP ja mostra iguais ao pedido (backend: fechar-cumpridos).
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { usePode } from '../../contexts/AuthContext';
import { ESTADOS_APLICAR, rotuloTipo, textoCampos, textoErroCadastro } from '../../utils/cadastro';
import { fmtQuando } from '../../utils/acesso';
import { linkFicha } from '../../utils/rede';
import { avisar } from '../../utils/toast';
import { AvisoCortada, Concluir, FiltroEstado, useFila } from './Tarefas';
import { ehRecusaDePermissao } from '../../utils/acoesRede';

const OPCOES = [
  { id: 'ignorar', rotulo: 'Ignorar', corpo: { estado: 'ignorada' }, classe: 'btn-fantasma' },
  { id: 'feita', rotulo: 'Feito no SGP', corpo: { estado: 'feita' }, classe: 'btn-info' },
];

export function AplicarSgp() {
  const pode = usePode();
  const [estado, setEstado] = useState('aberta');
  const { itens, erro, cortada, carregar } = useFila('/api/cadastro/aplicar-sgp', estado);
  const [aviso, setAviso] = useState('');
  const [fechando, setFechando] = useState(false);
  const escreve = pode('cliente.editar');

  const fecharCumpridos = async () => {
    setFechando(true);
    setAviso('');
    try {
      const r = await api.post('/api/cadastro/aplicar-sgp/fechar-cumpridos', {}, 60000);
      const n = Array.isArray(r?.fechados) ? r.fechados.length : 0;
      avisar(n ? `${n} item(ns) fechado(s): a cópia do SGP já mostra feito.` : 'Nenhum item aparece feito na cópia do SGP ainda.', n ? 'ok' : 'info');
      carregar();
    } catch (e) {
      if (!ehRecusaDePermissao(e)) setAviso(textoErroCadastro(e));
    }
    setFechando(false);
  };

  const aoFeito = (texto, problema) => {
    if (texto) avisar(texto, 'ok');
    setAviso(problema || '');
    carregar();
  };

  return (
    <div>
      <div className="eq-topo">
        <FiltroEstado rotulo="Quais tarefas" opcoes={ESTADOS_APLICAR} valor={estado} onEscolher={(v) => { setAviso(''); setEstado(v); }} />
        {estado === 'aberta' && escreve && (
          <button type="button" className="btn btn-fantasma cad-btn" onClick={fecharCumpridos} disabled={fechando}>
            {fechando ? 'Conferindo…' : 'Fechar os que o SGP já mostra feitos'}
          </button>
        )}
      </div>

      {aviso && <div className="aviso aviso-alerta mb-3" role="alert"><span className="aviso-corpo">{aviso}</span></div>}
      {erro && (
        <div className="aviso aviso-erro mb-3">
          <span className="aviso-corpo">Não consegui ler as tarefas.<span className="aviso-detalhe">{erro}</span></span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={carregar}>Tentar de novo</button>
        </div>
      )}
      {itens === null && <Spinner />}
      <AvisoCortada cortada={cortada} />
      {itens && !erro && itens.length === 0 && (
        <div className="vazio">
          <div className="vazio-emoji">✅</div>
          <div>{estado === 'aberta' ? 'Nada para aplicar no SGP.' : 'Nenhuma tarefa neste estado.'}</div>
          <div className="vazio-dica">Quando uma mudança do painel não chegar ao SGP sozinha, ela aparece aqui para alguém fazer lá.</div>
        </div>
      )}
      {itens && itens.length > 0 && (
        <ul className="cad-lista">
          {itens.map((it) => (
            <li key={it.id} className="cad-item">
              <div className="ped-cab">
                <span className="ped-quem">{rotuloTipo(it.tipo)}</span>
                <Link className="cad-link" to={linkFicha(it.contrato_id, 'contrato')}>
                  Contrato {it.contrato_id} <FiArrowRight aria-hidden="true" />
                </Link>
                <time className="aud-quando" dateTime={it.atualizado_em || it.criado_em || undefined}>{fmtQuando(it.atualizado_em || it.criado_em)}</time>
              </div>
              {textoCampos(it.campos) && <div className="ped-o-que">No SGP: {textoCampos(it.campos)}</div>}
              {it.descricao && <div className="cad-descricao">{it.descricao}</div>}
              <div className="aud-meta">
                {it.criado_por && <span>aberto por <span className="aud-quem">{it.criado_por}</span></span>}
                {it.concluido_por && <span>fechado por <span className="aud-quem">{it.concluido_por}</span> em {fmtQuando(it.concluido_em)}</span>}
              </div>
              {it.nota && <blockquote className="ped-motivo">{it.nota}</blockquote>}
              {it.estado === 'aberta' && escreve && (
                <Concluir
                  url={`/api/cadastro/aplicar-sgp/${encodeURIComponent(it.id)}/concluir`}
                  opcoes={OPCOES}
                  onFeito={aoFeito}
                  textoFeito={(o) => (o.id === 'feita' ? `Contrato ${it.contrato_id}: marcado como feito no SGP.` : `Contrato ${it.contrato_id}: tarefa ignorada.`)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
