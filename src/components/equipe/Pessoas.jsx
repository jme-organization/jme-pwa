// src/components/equipe/Pessoas.jsx — aba "Pessoas" da Equipe: quem entra no
// painel, com papel, estado e ultimo login, e o que da para fazer com cada um.
//
// Acao destrutiva confirma antes e tem a cor da consequencia (DESIGN.md):
// desativar e revogar sessoes sao reversiveis -> laranja.
import React, { useCallback, useEffect, useState } from 'react';
import { FiPlus } from 'react-icons/fi';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { BadgePapel } from '../acesso/BadgePapel';
import { FormUsuario } from './FormUsuario';
import { SenhaTemporaria } from './SenhaTemporaria';
import { fmtQuando } from '../../utils/acesso';
import { avisar } from '../../utils/toast';

const ACOES = {
  'resetar-senha': {
    titulo: 'Gerar senha nova?',
    texto: 'A senha atual para de valer, a pessoa sai de todos os aparelhos e troca a senha no próximo login. Você recebe uma senha temporária para passar a ela.',
    botao: 'Gerar senha nova', classe: 'btn-alerta',
  },
  desativar: {
    titulo: 'Desativar esta pessoa?',
    texto: 'Ela sai de todos os aparelhos e não entra mais até você reativar. Nada do que ela fez é apagado.',
    botao: 'Desativar', classe: 'btn-suspende',
  },
  reativar: { titulo: 'Reativar esta pessoa?', texto: 'Ela volta a entrar com a senha que já tinha.', botao: 'Reativar', classe: 'btn-primario' },
  'revogar-sessoes': {
    titulo: 'Tirar de todos os aparelhos?',
    texto: 'A pessoa precisa entrar de novo em cada celular e computador. A senha continua a mesma.',
    botao: 'Tirar de todos', classe: 'btn-suspende',
  },
};

function Estado({ u }) {
  if (u.ativo === false) return <span className="badge badge-st-suspenso">Desativado</span>;
  if (u.trocar_senha) return <span className="badge badge-st-outros">Senha temporária</span>;
  return <span className="eq-estado-ok">Ativo</span>;
}

function Confirmar({ acao, usuario, onFechar, onFeito }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const def = ACOES[acao];
  const fazer = async () => {
    setEnviando(true);
    setErro('');
    try {
      const r = await api.post(`/api/usuarios/${encodeURIComponent(usuario.id || usuario.login)}/${acao}`);
      onFeito(r || {});
    } catch (e) {
      setErro(e.message || 'Não consegui');
      setEnviando(false);
    }
  };
  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !enviando) onFechar(); }}>
      <div className="modal-box modal-estreito" role="alertdialog" aria-modal="true" aria-labelledby="eq-conf-titulo">
        <div className="modal-title" id="eq-conf-titulo">{def.titulo}</div>
        <p className="page-sub mt-0"><strong>{usuario.nome || usuario.login}</strong> — {def.texto}</p>
        {erro && <div className="aviso aviso-erro" role="alert">{erro}</div>}
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onFechar} disabled={enviando}>Cancelar</button>
          <button type="button" className={`btn ${def.classe}`} onClick={fazer} disabled={enviando}>
            {enviando ? 'Aguarde…' : def.botao}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Pessoas({ catalogo, eu }) {
  const [usuarios, setUsuarios] = useState(null);
  const [erro, setErro] = useState('');
  const [editando, setEditando] = useState(undefined); // undefined fechado, null criando, objeto editando
  const [confirmando, setConfirmando] = useState(null); // { acao, usuario }
  const [senha, setSenha] = useState(null); // { nome, login, senha }

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const r = await api.get('/api/usuarios');
      setUsuarios(Array.isArray(r?.usuarios) ? r.usuarios : []);
    } catch (e) {
      setErro(e.message || 'Não consegui ler a equipe');
      setUsuarios([]);
    }
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const aoSalvar = (r) => {
    const criou = editando === null;
    setEditando(undefined);
    carregar();
    if (r.senha_temporaria) setSenha({ nome: r.usuario?.nome, login: r.usuario?.login || r.usuario?.id, senha: r.senha_temporaria });
    else avisar(criou ? 'Pessoa criada.' : 'Alterações salvas.');
  };

  const aoFazer = (acao, r) => {
    const u = confirmando?.usuario;
    setConfirmando(null);
    carregar();
    if (acao === 'resetar-senha' && r.senha_temporaria) {
      setSenha({ nome: u?.nome, login: u?.login || u?.id, senha: r.senha_temporaria });
    } else {
      avisar({ desativar: 'Pessoa desativada.', reativar: 'Pessoa reativada.', 'revogar-sessoes': 'Sessões encerradas.' }[acao] || 'Feito.');
    }
  };

  if (usuarios === null) return <Spinner />;

  return (
    <div>
      <div className="eq-topo">
        <p className="page-sub mt-0">{usuarios.length} pessoa{usuarios.length === 1 ? '' : 's'} com acesso ao painel</p>
        <button type="button" className="btn btn-primario" onClick={() => setEditando(null)} disabled={!catalogo}>
          <FiPlus aria-hidden="true" /> Nova pessoa
        </button>
      </div>

      {erro && (
        <div className="aviso aviso-erro mb-3">
          <span className="aviso-corpo">{erro}</span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={carregar}>Tentar de novo</button>
        </div>
      )}

      {!erro && usuarios.length === 0 && (
        <div className="vazio">
          <div className="vazio-emoji">👥</div>
          <div>Ninguém cadastrado ainda.</div>
          <div className="vazio-dica">Crie uma conta para cada pessoa: assim fica registrado quem fez o quê.</div>
        </div>
      )}

      <ul className="eq-lista">
        {usuarios.map((u) => {
          const dono = u.papeis?.includes('dono');
          const eu_mesmo = (u.id || u.login) === eu?.id;
          // Quem gerencia usuarios so e resetado por acesso total (403 reset_restrito).
          const gerenciaOutros = u.acesso_total || (u.permissoes_efetivas || []).includes('usuarios.gerenciar');
          const podeResetar = eu?.acesso_total || !gerenciaOutros;
          return (
            <li key={u.id || u.login} className={`eq-pessoa${u.ativo === false ? ' eq-pessoa--inativa' : ''}`}>
              <div className="eq-pessoa-quem">
                <span className="eq-pessoa-nome">{u.nome || u.login}{eu_mesmo ? ' (você)' : ''}</span>
                <span className="eq-pessoa-login">{u.login || u.id}</span>
              </div>
              <div className="eq-pessoa-info">
                <BadgePapel papeis={u.papeis || []} acessoTotal={u.acesso_total} catalogo={catalogo} />
                <Estado u={u} />
                <span className="eq-pessoa-visto">Último login: {u.ultimo_login ? fmtQuando(u.ultimo_login) : 'nunca'}</span>
              </div>
              <div className="eq-pessoa-acoes">
                <button type="button" className="btn btn-pequeno" onClick={() => setEditando(u)} disabled={!catalogo}>Editar</button>
                {!dono && !eu_mesmo && (
                  <>
                    {podeResetar && (
                      <button type="button" className="btn btn-pequeno" onClick={() => setConfirmando({ acao: 'resetar-senha', usuario: u })}>Nova senha</button>
                    )}
                    {u.ativo === false
                      ? <button type="button" className="btn btn-pequeno" onClick={() => setConfirmando({ acao: 'reativar', usuario: u })}>Reativar</button>
                      : <>
                        <button type="button" className="btn btn-pequeno" onClick={() => setConfirmando({ acao: 'revogar-sessoes', usuario: u })}>Tirar dos aparelhos</button>
                        <button type="button" className="btn btn-suspende btn-pequeno" onClick={() => setConfirmando({ acao: 'desativar', usuario: u })}>Desativar</button>
                      </>}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {editando !== undefined && catalogo && (
        <FormUsuario usuario={editando} catalogo={catalogo} eu={eu} onFechar={() => setEditando(undefined)} onSalvo={aoSalvar} />
      )}
      {confirmando && (
        <Confirmar
          acao={confirmando.acao}
          usuario={confirmando.usuario}
          onFechar={() => setConfirmando(null)}
          onFeito={(r) => aoFazer(confirmando.acao, r)}
        />
      )}
      {senha && <SenhaTemporaria {...senha} onFechar={() => setSenha(null)} />}
    </div>
  );
}
