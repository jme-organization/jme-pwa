// src/components/equipe/Auditoria.jsx — aba "Auditoria": quem fez o que.
// O backend aceita UM filtro por vez (pessoa, POP ou acao), entao a tela pede
// assim: escolhe o tipo de filtro, depois o valor. Sem filtro, tudo que o
// acesso da pessoa alcanca (os POPs dela, ou tudo com auditoria.ver_tudo).
import React, { useState } from 'react';
import { RegistrosAuditoria } from './RegistrosAuditoria';
import { FILTROS_AUDITORIA, POPS_USUARIO, urlAuditoria } from '../../utils/acesso';

export function Auditoria({ usuarios }) {
  const [filtro, setFiltro] = useState('');
  const [rascunho, setRascunho] = useState('');
  const [valor, setValor] = useState('');

  const escolherFiltro = (f) => {
    setFiltro(f === filtro ? '' : f);
    setRascunho('');
    setValor('');
  };

  const aplicar = (e) => {
    e.preventDefault();
    setValor(rascunho.trim());
  };

  return (
    <div>
      <div className="eq-topo">
        <div className="cli-chips" role="group" aria-label="Filtrar por">
          <button type="button" className="cli-chip" aria-pressed={!filtro} onClick={() => escolherFiltro('')}>Tudo</button>
          {FILTROS_AUDITORIA.map((f) => (
            <button key={f.valor} type="button" className="cli-chip" aria-pressed={filtro === f.valor} onClick={() => escolherFiltro(f.valor)}>
              {f.rotulo}
            </button>
          ))}
        </div>

        {filtro === 'usuario_id' && (
          <select className="entrada entrada-auto" aria-label="Pessoa" value={valor} onChange={(e) => setValor(e.target.value)}>
            <option value="">Escolha a pessoa…</option>
            {(usuarios || []).map((u) => <option key={u.id || u.login} value={u.id || u.login}>{u.nome || u.login}</option>)}
            <option value="emergencia">Entrada de emergência</option>
            <option value="legado">Senha antiga do painel</option>
          </select>
        )}
        {filtro === 'pop' && (
          <select className="entrada entrada-auto" aria-label="POP" value={valor} onChange={(e) => setValor(e.target.value)}>
            <option value="">Escolha o POP…</option>
            {POPS_USUARIO.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        )}
        {filtro === 'acao' && (
          <form className="aud-busca" onSubmit={aplicar}>
            <input
              className="entrada" aria-label="Ação" placeholder="ex.: login, baixar, rede.reset_onu"
              value={rascunho} onChange={(e) => setRascunho(e.target.value)}
            />
            <button type="submit" className="btn btn-pequeno">Filtrar</button>
          </form>
        )}
      </div>

      <RegistrosAuditoria
        url={urlAuditoria({ filtro, valor })}
        vazio={{
          titulo: valor ? 'Nada registrado com esse filtro.' : 'Nada registrado ainda.',
          dica: 'Toda escrita feita pelo painel (e todo login) entra aqui.',
        }}
      />
    </div>
  );
}
