// src/components/os/EscolherEquipe.jsx — tecnico + ate 3 auxiliares.
//
// `pessoas` = quem pode entrar (de /api/usuarios, ou os tecnicos que a tela ja
// conhece). A primeira opcao do select (`rotuloVazio`) e "manter a equipe" no
// reagendar e "sem tecnico" no gerar/trocar. O servidor confere POP e
// permissao de cada um (409 equipe_sem_acesso): aqui so evita o obvio.
// `salvos` (id -> nome, de `nomesDaEquipe(os)`): quem ja esta na OS e nao veio
// em `pessoas` (saiu do POP, foi desativado) aparece pelo nome gravado e da
// para desmarcar — nunca fica preso invisivel na equipe.
import React from 'react';
import { MAX_AUXILIARES } from '../../utils/os';

export function EscolherEquipe({ pessoas, salvos = null, valor, onMudar, idBase, rotuloVazio, dica, erro }) {
  const lista = Array.isArray(pessoas) ? pessoas : [];
  const tecnico = valor?.tecnico || '';
  const aux = valor?.auxiliares || [];
  const nomeDe = (id) => (salvos instanceof Map && salvos.get(id)) || id;
  const opcoes = [...lista];
  // Gravados (na OS ou escolhidos) que a lista nao trouxe: pelo nome gravado.
  const extras = [...(salvos instanceof Map ? salvos.keys() : []), tecnico, ...aux].filter(Boolean);
  for (const id of extras) if (!opcoes.some((p) => p.id === id)) opcoes.push({ id, nome: `${nomeDe(id)} (fora da lista)` });
  const candidatos = opcoes.filter((p) => p.id !== tecnico);
  const marcar = (id) => {
    const novo = aux.includes(id) ? aux.filter((x) => x !== id) : [...aux, id];
    onMudar({ tecnico, auxiliares: novo });
  };
  return (
    <>
      <div className="wiz-campo">
        <label className="wiz-rotulo" htmlFor={`${idBase}-tecnico`}>Técnico</label>
        <select id={`${idBase}-tecnico`} className="entrada" value={tecnico} aria-describedby={`${idBase}-tecnico-dica`}
          aria-invalid={erro ? true : undefined}
          onChange={(e) => onMudar({ tecnico: e.target.value, auxiliares: aux.filter((x) => x !== e.target.value) })}>
          <option value="">{rotuloVazio}</option>
          {opcoes.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
        {erro && <div className="wiz-erro">{erro}</div>}
        <div className="wiz-dica" id={`${idBase}-tecnico-dica`}>
          {dica || 'Só aparece quem executa OS. Quem não vê o POP desta é recusado pelo servidor.'}
        </div>
      </div>
      {tecnico && candidatos.length > 0 && (
        <fieldset className="wiz-sub">
          <legend className="wiz-rotulo">Auxiliares (até {MAX_AUXILIARES})</legend>
          {candidatos.map((p) => {
            const marcado = aux.includes(p.id);
            return (
              <label key={p.id} className="marcavel wiz-marcavel">
                <input type="checkbox" checked={marcado} onChange={() => marcar(p.id)} disabled={!marcado && aux.length >= MAX_AUXILIARES} />
                {p.nome}
              </label>
            );
          })}
        </fieldset>
      )}
    </>
  );
}
