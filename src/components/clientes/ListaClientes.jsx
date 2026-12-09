// src/components/clientes/ListaClientes.jsx — a lista de clientes: tabela no
// desktop, cartoes no celular (as duas saem no HTML; o CSS mostra uma so).
import React from 'react';
import { FiDollarSign } from 'react-icons/fi';
import { SEM_DADO } from '../../utils/painel';
import { badgeStatus, faixaStatus, estadoConexao, fmtEndereco, fmtOnu } from '../../utils/clientes';
import { vistoEm } from '../../utils/rede';

export function BadgeStatus({ status }) {
  const b = badgeStatus(status);
  return <span className={`badge ${b.classe}`}>{b.rotulo}</span>;
}

// Conexao do cliente: ponto na cor + texto (Online azul, Offline vermelho,
// Sem dado cinza). Ao vivo (coleta de 5 em 5 min) diz "visto HH:MM"; da copia
// de sessoes (ate 24h), o title diz isso.
export function EstadoConexao({ conexao, comVisto = false }) {
  const e = estadoConexao(conexao);
  const aoVivo = conexao?.origem === 'ao_vivo';
  const visto = comVisto ? vistoEm(conexao) : null;
  return (
    <span
      className={`cli-con cli-con--${e.tom}`}
      title={aoVivo ? 'Sessão PPPoE lida ao vivo (de 5 em 5 min)' : 'Sessão PPPoE na cópia do SGP (dado de até 24h)'}
    >
      <span className="cli-con-ponto" aria-hidden="true" />
      {e.rotulo}
      {visto && <span className="cli-con-visto">· visto {visto}</span>}
    </span>
  );
}

// "Cobrado" e so icone de moeda + texto, sem cor de estado: a cor fica
// reservada para o status do contrato (arquitetura-visual, secao 5).
export function Cobranca({ cobrado }) {
  if (!cobrado) return <span className="cli-traco" aria-label="Não cobrado">{SEM_DADO}</span>;
  return (
    <span className="cli-cobrado"><FiDollarSign aria-hidden="true" />Cobrado</span>
  );
}

const ou = (v) => (v === null || v === undefined || String(v).trim() === '' ? SEM_DADO : v);

function aoTeclar(fn) {
  return (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } };
}

export function ListaClientes({ clientes, onAbrir, selecionado }) {
  return (
    <>
      <div className="tabela-scroll cli-tabela">
        <table className="tabela">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Login</th>
              <th>POP</th>
              <th>Plano</th>
              <th>Endereço</th>
              <th>Status</th>
              <th>Cobrança</th>
              <th>ONU</th>
            </tr>
          </thead>
          <tbody>
            {clientes.map(c => (
              <tr
                key={c.id}
                className={`linha-clicavel ${faixaStatus(c.status)} ${selecionado === c.id ? 'cli-linha-aberta' : ''}`}
                tabIndex={0}
                aria-label={`Abrir ficha de ${c.nome || 'cliente sem nome'}`}
                onClick={() => onAbrir(c.id)}
                onKeyDown={aoTeclar(() => onAbrir(c.id))}
              >
                <td className="td-nome">{ou(c.nome)}</td>
                <td className="td-mono">{ou(c.login)}</td>
                <td>{ou(c.pop)}</td>
                <td className="td-corta" title={c.plano || undefined}>{ou(c.plano)}</td>
                <td className="td-corta" title={fmtEndereco(c.endereco)}>{fmtEndereco(c.endereco)}</td>
                <td><BadgeStatus status={c.status} /></td>
                <td><Cobranca cobrado={c.cobrado_pelo_painel} /></td>
                <td className="td-mono">{fmtOnu(c.onu)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="cli-cartoes">
        {clientes.map(c => (
          <li key={c.id}>
            <button
              type="button"
              className={`cli-cartao ${faixaStatus(c.status)} ${selecionado === c.id ? 'cli-linha-aberta' : ''}`}
              onClick={() => onAbrir(c.id)}
            >
              <span className="cli-cartao-cab">
                <span className="cli-cartao-nome">{ou(c.nome)}</span>
                <BadgeStatus status={c.status} />
              </span>
              <span className="cli-cartao-end">{fmtEndereco(c.endereco)}</span>
              <span className="cli-cartao-meta">
                <span className="cli-mono">{ou(c.login)}</span>
                <span>{ou(c.pop)}</span>
                <span>{ou(c.plano)}</span>
                {c.onu && <span className="cli-mono">ONU {fmtOnu(c.onu)}</span>}
                <Cobranca cobrado={c.cobrado_pelo_painel} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
