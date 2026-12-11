// src/components/Sidebar.jsx — navegacao principal do painel.
//
// Substitui a TopNav horizontal, que tinha 687 linhas, escondia metade das
// telas atras de um menu "Mais" e, no celular, montava <NavLink to={undefined}>
// para o item "Clientes" (que so tinha submenu) — o que estourava a navegacao.
// Aqui a lista e plana, agrupada por assunto, e a mesma no desktop e no celular.
import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  FiGrid, FiSmartphone, FiTool, FiCalendar, FiMessageCircle,
  FiSend, FiAlertTriangle, FiClock, FiBookOpen, FiRefreshCw,
  FiUsers, FiMessageSquare, FiUserX, FiUserPlus, FiClipboard,
  FiFileText, FiPackage, FiChevronsLeft, FiChevronsRight, FiActivity, FiShield,
  FiShare2, FiTrendingUp, FiSliders, FiList, FiInbox, FiBriefcase, FiMapPin,
} from 'react-icons/fi';
import { useEu } from '../contexts/AuthContext';
import { podeVerRota } from '../utils/acesso';

// Menu unico do painel (07/12/2026): o antigo "Painel novo" (/painel, a
// casca Cockpit) foi fundido aqui. Os grupos seguem o que o dono faz no dia:
// achar cliente, olhar a rede, atender, cobrar; o que se configura uma vez
// fica em Sistema. `precisaCadastro` = so com o cadastro proprio ligado no
// servidor; `precisaAtendimento` = so com o atendimento novo (fatia E1) ligado;
// `precisaOs` = so com as ordens de servico (fatia E2) ligadas;
// `contaPedidos` = numero de pedidos de permissao esperando.
export const GRUPOS = [
  {
    titulo: 'Início',
    itens: [
      // Uma pagina inicial so (07/12/2026): rede, dinheiro do mes e
      // "Precisa de voce". O antigo Dashboard virou "Resumo do mes" em Cobranca.
      { to: '/painel', rotulo: 'Início', Icone: FiActivity, exato: true, busca: 'painel operacional dashboard' },
    ],
  },
  {
    titulo: 'Clientes',
    itens: [
      // Todos os contratos dos 4 POPs, pra achar qualquer cliente rapido.
      { to: '/painel/clientes', rotulo: 'Todos os clientes', Icone: FiUsers, exato: true },
      { to: '/painel/clientes/novo', rotulo: 'Novo cliente', Icone: FiUserPlus, precisaCadastro: true },
      // A lista que o painel cobra (~70).
      { to: '/clientes', rotulo: 'Cobrados', Icone: FiList, busca: 'bases lista cobranca' },
      { to: '/cancelamentos', rotulo: 'Cancelamentos', Icone: FiUserX },
      { to: '/painel/cadastro', rotulo: 'Pendências do cadastro', Icone: FiClipboard, precisaCadastro: true, exato: true },
    ],
  },
  {
    titulo: 'Rede',
    itens: [
      // Tela unica (08/12/2026): agora na rede, fora agora e a lista de clientes/ONUs (era a tela /onus).
      { to: '/painel/rede', rotulo: 'Rede', Icone: FiShare2, busca: 'onu onus olt quedas sinal fibra' },
    ],
  },
  {
    titulo: 'Atendimento',
    itens: [
      { to: '/conversas', rotulo: 'Conversas', Icone: FiMessageCircle, contagem: 'conversasNaoLidas', busca: 'atendimentos whatsapp mensagens' },
      // Fatia E1: ocorrencias com protocolo. Os chamados antigos ficam ate a virada da E5.
      { to: '/painel/atendimento', rotulo: 'Ocorrências', Icone: FiInbox, precisaAtendimento: true, exato: true, busca: 'atendimento protocolo reclamacao fila' },
      // Fatia E2: a OS nasce da ocorrencia; aqui o despacho e a agenda, e a lista do tecnico no celular.
      { to: '/painel/os', rotulo: 'Ordens de serviço', Icone: FiBriefcase, precisaOs: true, exato: true, busca: 'os visita tecnico despacho agenda' },
      { to: '/painel/minhas-os', rotulo: 'Minhas OS', Icone: FiMapPin, precisaOs: true, exato: true, busca: 'os hoje campo tecnico visita' },
      { to: '/chamados', rotulo: 'Chamados', Icone: FiTool, contagem: 'chamadosAbertos' },
      // Instalacoes + visitas tecnicas (eram duas telas).
      { to: '/agenda', rotulo: 'Agenda', Icone: FiCalendar, busca: 'instalacoes instalacao visitas agendamentos' },
      { to: '/boas-vindas', rotulo: 'Boas-vindas', Icone: FiMessageSquare },
    ],
  },
  {
    titulo: 'Cobrança',
    itens: [
      { to: '/cobranca/resumo', rotulo: 'Resumo do mês', Icone: FiGrid, busca: 'dashboard ciclo bases caixa' },
      { to: '/cobranca', rotulo: 'Cobranças', Icone: FiSend, exato: true },
      { to: '/inadimplentes', rotulo: 'Inadimplentes', Icone: FiAlertTriangle, contagem: 'inadimplentes' },
      { to: '/promessas', rotulo: 'Promessas', Icone: FiClock, contagem: 'promessasHoje' },
      { to: '/carne', rotulo: 'Carnês', Icone: FiBookOpen },
      { to: '/planos', rotulo: 'Planos', Icone: FiPackage },
      { to: '/painel/reajuste', rotulo: 'Reajuste em lote', Icone: FiTrendingUp, precisaCadastro: true },
    ],
  },
  {
    titulo: 'Sistema',
    itens: [
      { to: '/qr', rotulo: 'WhatsApp do bot', Icone: FiSmartphone },
      { to: '/painel/equipe', rotulo: 'Equipe', Icone: FiShield, contaPedidos: true },
      { to: '/painel/cadastro/config', rotulo: 'Config. do cadastro', Icone: FiSliders, precisaCadastro: true },
      { to: '/painel/atendimento/config', rotulo: 'Config. do atendimento', Icone: FiSliders, precisaAtendimento: true, busca: 'setores tipos prazos sla ocorrencias' },
      { to: '/sgp', rotulo: 'Integração SGP', Icone: FiRefreshCw },
      { to: '/logs', rotulo: 'Registros', Icone: FiFileText },
    ],
  },
];

// Titulo da topbar. Rota exata primeiro, depois o prefixo mais longo
// (/painel/clientes/123 cai em "Todos os clientes", nao em "Painel operacional").
export function rotuloDaRota(pathname) {
  const todos = GRUPOS.flatMap(g => g.itens);
  const exato = todos.find(i => i.to === pathname);
  if (exato) return exato.rotulo;
  const prefixo = todos
    .filter(i => i.to !== '/' && pathname.startsWith(`${i.to}/`))
    .sort((a, b) => b.to.length - a.to.length)[0];
  return prefixo ? prefixo.rotulo : 'Painel';
}

// Grupos com o que a pessoa enxerga; grupo vazio some. Sem perfil (teste
// isolado) = tudo menos Equipe, que depende das rotas novas do backend.
// Itens do cadastro proprio e do atendimento novo so aparecem com eles ligados no servidor.
export function gruposVisiveis(eu, { cadastroLigado = false, atendimentoLigado = false, osLigado = false } = {}) {
  const ve = (item) => {
    if (item.precisaCadastro && !cadastroLigado) return false;
    if (item.precisaAtendimento && !atendimentoLigado) return false;
    if (item.precisaOs && !osLigado) return false;
    if (item.to === '/painel/equipe') return Boolean(eu && !eu.backendAntigo && podeVerRota(eu, item.to));
    return !eu || podeVerRota(eu, item.to);
  };
  return GRUPOS
    .map(g => ({ ...g, itens: g.itens.filter(ve) }))
    .filter(g => g.itens.length);
}

export function Sidebar({ recolhida, onAlternarRecolhida, onNavegar, alertas, cadastroLigado = false, atendimentoLigado = false, osLigado = false, pedidosPendentes = 0 }) {
  const eu = useEu();
  const contagem = (chave, contaPedidos) => {
    if (contaPedidos) return pedidosPendentes > 0 ? pedidosPendentes : null;
    if (!chave || !alertas) return null;
    const n = alertas[chave];
    return n > 0 ? n : null;
  };

  return (
    <aside className="sidebar" aria-label="Navegação principal">
      <NavLink to="/painel" className="sidebar-marca" onClick={onNavegar}>
        <span className="sidebar-logo" aria-hidden="true">JM</span>
        <span className="sidebar-marca-txt">
          <span className="sidebar-marca-nome">JMENET</span>
          <span className="sidebar-marca-sub">Painel</span>
        </span>
      </NavLink>

      <nav className="sidebar-nav">
        {gruposVisiveis(eu, { cadastroLigado, atendimentoLigado, osLigado }).map(grupo => (
          <div className="sidebar-grupo" key={grupo.titulo}>
            <div className="sidebar-grupo-titulo">{grupo.titulo}</div>
            {grupo.itens.map(({ to, rotulo, Icone, exato, contagem: chave, contaPedidos }) => {
              const n = contagem(chave, contaPedidos);
              return (
                <NavLink
                  key={to}
                  to={to}
                  end={exato}
                  title={recolhida ? rotulo : undefined}
                  onClick={onNavegar}
                  className={({ isActive }) => `sidebar-link ${isActive ? 'ativo' : ''}`}
                >
                  <span className="sidebar-icone"><Icone /></span>
                  <span className="sidebar-rotulo">{rotulo}</span>
                  {n !== null && (
                    <span className="sidebar-contagem" title={`${n} pendente(s)`}>{n}</span>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="sidebar-rodape">
        <button
          type="button"
          className="sidebar-recolher"
          onClick={onAlternarRecolhida}
          title={recolhida ? 'Expandir menu' : 'Recolher menu'}
        >
          <span className="sidebar-icone">{recolhida ? <FiChevronsRight /> : <FiChevronsLeft />}</span>
          <span>Recolher menu</span>
        </button>
      </div>
    </aside>
  );
}
