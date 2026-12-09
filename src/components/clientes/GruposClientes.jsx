// src/components/clientes/GruposClientes.jsx — clientes agrupados por rua,
// bairro ou PON, para a triagem de queda ("caiu a rua inteira?").
//
// Online por grupo vem da coleta de rede ao vivo (Fase B). Sem ela (desligada
// ou foto com mais de 15 min) o grupo diz "sem dado" com todas as letras, em
// vez de mostrar 0 online — zero diria que a rua inteira caiu.
import React, { useState } from 'react';
import { FiChevronDown, FiChevronRight } from 'react-icons/fi';
import { SEM_DADO, fmtNumero } from '../../utils/painel';
import { prepararGrupos, resumoStatus, faixaStatus } from '../../utils/clientes';
import { onlineDoGrupo } from '../../utils/rede';
import { BadgeStatus } from './ListaClientes';

// Quantos de cada status no grupo, com o ponto da cor (rua com muito suspenso
// salta aos olhos). Conta so os listados: o titulo avisa quando e um pedaco.
function ResumoStatus({ clientes, total }) {
  const r = resumoStatus(clientes, total);
  if (!r.itens.length) return null;
  return (
    <span
      className="cli-grupo-status"
      title={r.parcial ? `Contado nos ${clientes.length} listados de ${total}` : undefined}
    >
      {r.itens.map(i => (
        <span key={i.balde} className={`cli-grupo-st cli-grupo-st--${i.balde}`}>
          <span className="cli-aba-st-ponto" aria-hidden="true" />
          {fmtNumero(i.n)} {i.rotulo}
        </span>
      ))}
      {r.parcial && <span className="cli-grupo-st-parcial">dos listados</span>}
    </span>
  );
}

// Online azul, caidos vermelho; sem dado, o traco de antes.
function OnlineGrupo({ grupo }) {
  const o = onlineDoGrupo(grupo);
  if (!o) {
    return (
      <span className="cli-grupo-online" title="Sem leitura ao vivo das sessões agora">
        online: {SEM_DADO}
      </span>
    );
  }
  return (
    <span className="cli-grupo-online cli-grupo-online--vivo" title={o.hora ? `Leitura ao vivo das ${o.hora}` : 'Leitura ao vivo'}>
      <span className="cli-grupo-online-n">{fmtNumero(o.online)} online</span>
      {o.caidos > 0 && <span className="cli-grupo-caidos">{fmtNumero(o.caidos)} {o.caidos === 1 ? 'caído' : 'caídos'}</span>}
    </span>
  );
}

// Nota do topo: diz de quando e a leitura ao vivo, ou que ela nao existe agora.
function notaOnline(grupos) {
  const vivo = grupos.map(onlineDoGrupo).find(Boolean);
  if (vivo) return <>Online e caídos: <b>ao vivo{vivo.hora ? ` · ${vivo.hora}` : ''}</b>.</>;
  return <>Online por cliente: <b>sem dado agora</b> (a leitura ao vivo das sessões não está em dia).</>;
}

export function GruposClientes({ dados, por, onAbrir }) {
  const [abertos, setAbertos] = useState(() => new Set());
  const grupos = prepararGrupos(dados?.grupos, por);

  const alternar = (chave) => setAbertos((atual) => {
    const novo = new Set(atual);
    if (novo.has(chave)) novo.delete(chave); else novo.add(chave);
    return novo;
  });

  return (
    <div className="cli-grupos">
      <p className="cli-nota">
        {fmtNumero(dados?.total_clientes)} clientes em {fmtNumero(dados?.total_grupos)} grupos, do maior para o menor.
        {' '}{notaOnline(grupos)}
        {dados?.truncado && ' A leitura bateu no teto: pode faltar grupo.'}
      </p>
      <ul className="cli-grupos-lista">
        {grupos.map((g) => {
          const aberto = abertos.has(g.chave);
          const resto = g.total - g.clientes.length;
          return (
            <li key={g.chave || 'sem_dado'} className={`cli-grupo ${g.semDado ? 'cli-grupo--sem' : ''}`}>
              <button
                type="button"
                className="cli-grupo-cab"
                aria-expanded={aberto}
                onClick={() => alternar(g.chave)}
              >
                {aberto ? <FiChevronDown aria-hidden="true" /> : <FiChevronRight aria-hidden="true" />}
                <span className="cli-grupo-nome">{g.rotulo}</span>
                <span className="cli-grupo-total">{fmtNumero(g.total)}</span>
                <OnlineGrupo grupo={g} />
              </button>
              <ResumoStatus clientes={g.clientes} total={g.total} />
              {aberto && (
                <ul className="cli-grupo-clientes">
                  {g.clientes.map(c => (
                    <li key={c.id}>
                      <button type="button" className={`cli-grupo-cliente ${faixaStatus(c.status)}`} onClick={() => onAbrir(c.id)}>
                        <span className="cli-grupo-cliente-nome">{c.nome || SEM_DADO}</span>
                        <span className="cli-mono">{c.login || SEM_DADO}</span>
                        <BadgeStatus status={c.status} />
                      </button>
                    </li>
                  ))}
                  {resto > 0 && (
                    <li className="cli-nota">+ {fmtNumero(resto)} não listados (teto de 100 por grupo).</li>
                  )}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
