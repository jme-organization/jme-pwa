// src/pages/equipe.jsx — /painel/equipe: pessoas, pedidos de permissao e
// auditoria. Cada aba aparece pela permissao que o backend exige para ela;
// `?aba=` guarda a escolha (a URL e a verdade da navegacao).
import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { obterCatalogo } from '../api/acesso';
import { useEu } from '../contexts/AuthContext';
import { usePedidosPendentes } from '../hooks/usePedidosPendentes';
import { Abas, idAba, idPainel } from '../components/clientes/Abas';
import { Pessoas } from '../components/equipe/Pessoas';
import { Pedidos } from '../components/equipe/Pedidos';
import { Auditoria } from '../components/equipe/Auditoria';
import { pode, PERM_AUDITORIA } from '../utils/acesso';

const ID_ABAS = 'eq';

export function abasEquipe(eu) {
  if (!eu || eu.backendAntigo) return [];
  return [
    pode(eu, 'usuarios.gerenciar') && { valor: 'pessoas', rotulo: 'Pessoas' },
    pode(eu, 'permissao.aprovar') && { valor: 'pedidos', rotulo: 'Pedidos' },
    pode(eu, PERM_AUDITORIA) && { valor: 'auditoria', rotulo: 'Auditoria' },
  ].filter(Boolean);
}

export function PageEquipe() {
  const eu = useEu();
  const [params, setParams] = useSearchParams();
  const [catalogo, setCatalogo] = useState(null);
  const [erroCatalogo, setErroCatalogo] = useState('');
  const [usuarios, setUsuarios] = useState(null);
  const abas = abasEquipe(eu);
  const pendentes = usePedidosPendentes(abas.some(a => a.valor === 'pedidos'));
  const gerencia = abas.some(a => a.valor === 'pessoas');
  const pedida = params.get('aba');
  const aba = abas.some(a => a.valor === pedida) ? pedida : abas[0]?.valor;

  useEffect(() => {
    if (!abas.length) return;
    obterCatalogo().then(setCatalogo).catch((e) => setErroCatalogo(e.message || 'Não consegui ler o catálogo de permissões'));
  }, [abas.length]);

  // Para o filtro "Pessoa" da auditoria (so quando a aba abre, e uma vez).
  // Quem nao gerencia usuarios nao le a lista: o filtro oferece so as entradas fixas.
  const precisaLista = gerencia && aba === 'auditoria' && usuarios === null;
  useEffect(() => {
    if (!precisaLista) return;
    api.get('/api/usuarios').then((r) => setUsuarios(r?.usuarios || [])).catch(() => setUsuarios([]));
  }, [precisaLista]);

  if (!abas.length) {
    return (
      <div className="page">
        <div className="vazio">
          <div className="vazio-emoji">🔒</div>
          <div>{eu?.backendAntigo ? 'O servidor ainda não tem login por pessoa.' : 'A equipe não está no seu acesso.'}</div>
          <div className="vazio-dica">
            {eu?.backendAntigo ? 'Esta tela aparece quando o backend novo estiver no ar.' : 'Quem cuida das contas é o dono.'}
          </div>
        </div>
      </div>
    );
  }

  const escolher = (v) => setParams((p) => { const n = new URLSearchParams(p); n.set('aba', v); return n; }, { replace: true });
  const opcoes = abas.map(a => (a.valor === 'pedidos' && pendentes > 0
    ? { ...a, conteudo: <>{a.rotulo} <span className="cli-chip-n">{pendentes}</span></> }
    : a));

  return (
    <div className="page page-larga">
      <div className="page-topo">
        <div>
          <h1 className="page-title">Equipe</h1>
          <div className="page-sub">Quem entra no painel, o que pode fazer, e o que fez.</div>
        </div>
      </div>

      <Abas
        rotulo="Seções da equipe"
        opcoes={opcoes}
        valor={aba}
        onEscolher={escolher}
        idBase={ID_ABAS}
        className="cli-abas-status mb-3"
        classeAba="cli-aba-st"
      />

      <div role="tabpanel" id={idPainel(ID_ABAS)} aria-labelledby={idAba(ID_ABAS, aba)}>
        {erroCatalogo && <div className="aviso aviso-erro mb-3">{erroCatalogo}</div>}
        {aba === 'pessoas' && <Pessoas catalogo={catalogo} eu={eu} />}
        {aba === 'pedidos' && <Pedidos catalogo={catalogo} />}
        {aba === 'auditoria' && <Auditoria usuarios={usuarios} />}
      </div>
    </div>
  );
}
