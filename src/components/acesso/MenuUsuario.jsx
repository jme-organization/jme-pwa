// src/components/acesso/MenuUsuario.jsx — quem esta logado, no topo das duas
// cascas: nome, papel, Equipe, Trocar senha, Sair de todos, Sair.
//
// Abre no clique, fecha no Esc e no clique fora. Entra com 150ms a partir do
// botao (canto de cima, a direita); fecha sem animar.
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiChevronDown, FiKey, FiLogOut, FiUsers, FiSmartphone } from 'react-icons/fi';
import { useAuth } from '../../contexts/AuthContext';
import { ehPessoa, PERM_EQUIPE } from '../../utils/acesso';
import { avisar } from '../../utils/toast';
import { BadgePapel } from './BadgePapel';
import { ModalTrocarSenha } from './TrocarSenha';

const iniciais = (nome) => String(nome || '?').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();

export function MenuUsuario({ pendentes = 0 }) {
  const { eu, pode, sair, sairDeTodos } = useAuth();
  const [aberto, setAberto] = useState(false);
  const [trocando, setTrocando] = useState(false);
  const [confirmarTodos, setConfirmarTodos] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!aberto) return undefined;
    const clique = (e) => { if (ref.current && !ref.current.contains(e.target)) setAberto(false); };
    const tecla = (e) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('mousedown', clique);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', clique);
      document.removeEventListener('keydown', tecla);
    };
  }, [aberto]);

  if (!eu) return null;
  const pessoa = ehPessoa(eu);
  const verEquipe = !eu.backendAntigo && pode(PERM_EQUIPE);

  const fecharTudo = () => { setAberto(false); setConfirmarTodos(false); };

  const sairTodos = async () => {
    setSaindo(true);
    try {
      await sairDeTodos();
    } catch (e) {
      avisar(e.message || 'Não consegui encerrar as sessões', 'erro');
      setSaindo(false);
    }
  };

  return (
    <div className="menu-usuario" ref={ref}>
      <button
        type="button"
        className="menu-usuario-gatilho"
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => { setAberto(a => !a); setConfirmarTodos(false); }}
        title={eu.nome}
      >
        <span className={`menu-usuario-avatar${eu.emergencia ? ' menu-usuario-avatar--emergencia' : ''}`} aria-hidden="true">
          {iniciais(eu.nome)}
        </span>
        <span className="menu-usuario-nome">{eu.nome}</span>
        {pendentes > 0 && <span className="menu-usuario-contagem" aria-label={`${pendentes} pedido(s) esperando`}>{pendentes}</span>}
        <FiChevronDown aria-hidden="true" className="menu-usuario-seta" />
      </button>

      {aberto && (
        <div className="menu-usuario-painel" role="menu" aria-label="Sua conta">
          <div className="menu-usuario-quem">
            <span className="menu-usuario-quem-nome">{eu.nome}</span>
            <BadgePapel papeis={eu.papeis} acessoTotal={eu.acesso_total} emergencia={eu.emergencia} />
            {eu.backendAntigo && <span className="dica mt-0">Senha única do painel (servidor sem login por pessoa)</span>}
          </div>

          {verEquipe && (
            <Link to="/painel/equipe" className="menu-usuario-item" role="menuitem" onClick={fecharTudo}>
              <FiUsers aria-hidden="true" /> Equipe
              {pendentes > 0 && <span className="menu-usuario-contagem">{pendentes}</span>}
            </Link>
          )}
          {pessoa && (
            <button type="button" className="menu-usuario-item" role="menuitem" onClick={() => { fecharTudo(); setTrocando(true); }}>
              <FiKey aria-hidden="true" /> Trocar senha
            </button>
          )}
          {pessoa && !confirmarTodos && (
            <button type="button" className="menu-usuario-item" role="menuitem" onClick={() => setConfirmarTodos(true)}>
              <FiSmartphone aria-hidden="true" /> Sair de todos os aparelhos
            </button>
          )}
          {pessoa && confirmarTodos && (
            <div className="menu-usuario-confirma">
              <span>Encerra a sua sessão em todos os celulares e computadores, inclusive este.</span>
              <div className="linha">
                <button type="button" className="btn btn-pequeno" onClick={() => setConfirmarTodos(false)} disabled={saindo}>Cancelar</button>
                <button type="button" className="btn btn-suspende btn-pequeno" onClick={sairTodos} disabled={saindo}>
                  {saindo ? 'Saindo…' : 'Sair de todos'}
                </button>
              </div>
            </div>
          )}
          <button type="button" className="menu-usuario-item" role="menuitem" onClick={sair}>
            <FiLogOut aria-hidden="true" /> Sair
          </button>
        </div>
      )}

      {trocando && <ModalTrocarSenha onFechar={() => setTrocando(false)} />}
    </div>
  );
}
