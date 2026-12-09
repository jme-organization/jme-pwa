// src/pages/planos.jsx — planos de internet (fatia A4).
// Comercial + rede + POPs + politica de bloqueio (so dado), com a contagem de
// contratos do nosso cadastro em cada plano (`?contagem=1`). O valor alimenta o
// carne Efi e o contrato NOVO; contrato existente muda pelo reajuste em lote.
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiTrendingUp } from 'react-icons/fi';
import { useFetch } from '../hooks/useFetch';
import { useEu } from '../contexts/AuthContext';
import { Card } from '../components/Card';
import { Spinner } from '../components/Spinner';
import { ModalPlano } from '../components/planos/ModalPlano';
import { linhaDoPlano, ordenarPlanos } from '../utils/planos';

const contagem = (n) => (n === null ? '—' : String(n));

export function PagePlanos() {
  const { data, loading, error, refetch } = useFetch('/api/planos?contagem=1');
  const popsLidos = useFetch('/api/gestao/pops');
  const eu = useEu();
  // Sem perfil (teste isolado) = tudo, como o resto do painel; com perfil, so acesso total.
  const acessoTotal = !eu || Boolean(eu.acesso_total);
  const [editando, setEditando] = useState(null); // null fechado | {} novo | plano

  const listaPops = Array.isArray(popsLidos.data?.pops) ? popsLidos.data.pops : [];
  const pops = {
    estado: popsLidos.data ? 'ok' : popsLidos.error ? 'erro' : 'carregando',
    itens: listaPops.filter((p) => p && p.id !== undefined && p.id !== null),
  };
  const planos = ordenarPlanos(data?.planos).map((p) => ({ bruto: p, ...linhaDoPlano(p, pops.itens) }));

  return (
    <div className="page">
      <div className="page-topo">
        <div>
          <h1 className="page-title">Planos</h1>
          <div className="page-sub">Preço novo vale só para contrato novo e para o carnê gerado depois. Contrato que já existe muda caso a caso ou pelo reajuste em lote.</div>
        </div>
        <div className="page-acoes">
          {acessoTotal && (
            <Link className="btn btn-fantasma ed-btn pl-link-reajuste" to="/painel/reajuste">
              <FiTrendingUp aria-hidden="true" /> Reajuste em lote
            </Link>
          )}
          <button type="button" className="btn btn-primario ed-btn" onClick={() => setEditando({})}>Novo plano</button>
        </div>
      </div>

      <Card>
        {loading && !data ? (
          <Spinner />
        ) : error && !data ? (
          <div className="aviso aviso-erro">
            <span className="aviso-corpo">Não consegui carregar os planos.<span className="aviso-detalhe">{error}</span></span>
            <button type="button" className="btn btn-fantasma btn-pequeno" onClick={refetch}>Tentar de novo</button>
          </div>
        ) : planos.length === 0 ? (
          <div className="vazio">
            <span className="vazio-emoji">📦</span>
            Nenhum plano cadastrado
            <span className="vazio-dica">Crie o primeiro com o botão Novo plano.</span>
          </div>
        ) : (
          <div className="tabela-scroll">
            <table className="tabela pl-tabela">
              <thead>
                <tr><th>Plano</th><th>Tipo</th><th>Velocidade</th><th>POPs</th><th className="td-fim">Valor</th><th className="td-fim">Contratos</th><th>Situação</th><th /></tr>
              </thead>
              <tbody>
                {planos.map((p) => (
                  <tr key={p.id}>
                    <td className="td-nome">
                      {p.nome}
                      {p.politica && <span className="ed-etiqueta pl-etiqueta" title="Política de bloqueio guardada (passa a valer com o RADIUS próprio)">política guardada</span>}
                    </td>
                    <td>{p.tipo}</td>
                    <td className="td-mono">{p.velocidade}</td>
                    <td>{p.pops}</td>
                    <td className="td-mono td-fim din">{p.valor}</td>
                    <td className="td-mono td-fim" title="Contratos do nosso cadastro neste plano">{contagem(p.contratos)}</td>
                    <td><span className={`badge ${p.ativo ? 'badge-info' : 'badge-cancelado'}`}>{p.ativo ? 'Ativo' : 'Inativo'}</span></td>
                    <td className="td-fim">
                      <button type="button" className="btn btn-fantasma pl-editar" onClick={() => setEditando(p.bruto)} aria-label={`Editar ${p.nome}`}>Editar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editando && (
        <ModalPlano
          plano={editando.id ? editando : null}
          pops={pops}
          acessoTotal={acessoTotal}
          onClose={() => setEditando(null)}
          onSalvo={refetch}
        />
      )}
    </div>
  );
}
