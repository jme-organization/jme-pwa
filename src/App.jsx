// src/App.jsx — shell unico do painel: sidebar agrupada + topbar + rota.
// Ate 07/12/2026 havia duas cascas (esta e o Cockpit em /painel); o dono pediu
// um painel so, e as telas do Cockpit passaram a morar aqui dentro.
import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './components/Sidebar';
import { BuscaRapida } from './components/cockpit/BuscaRapida';
import { usePopSelecionado } from './hooks/usePopSelecionado';
import { usePedidosPendentes } from './hooks/usePedidosPendentes';
import { useCadastroEstado } from './hooks/useCadastroEstado';
import { useAtendimentoEstado } from './hooks/useAtendimentoEstado';
import { useOsEstado } from './hooks/useOsEstado';
import { POPS_FILTRO, ehAtalhoBusca, estadoWhatsapp, temPop } from './utils/painel';
import { urlSondaOs } from './utils/os';
import { PagePainel } from './pages/painel';
import { PageClientesGestao } from './pages/clientesGestao';
import { PageRede } from './pages/rede';
import { PageEquipe } from './pages/equipe';
import { PageCadastro } from './pages/cadastro';
import { PageCadastroConfig } from './pages/cadastroConfig';
import { PageNovoCliente } from './pages/novoCliente';
import { PageReajuste } from './pages/reajuste';
import { PageAtendimento } from './pages/atendimento';
import { PageAtendimentoConfig } from './pages/atendimentoConfig';
import { PageOs } from './pages/os';
import { PageMinhasOs } from './pages/minhasOs';
import { Topbar } from './components/Topbar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider } from './contexts/ThemeContext';
import { NotificationProvider, useNotifications } from './contexts/NotificationContext';
import { AuthProvider, useAuth, useEu } from './contexts/AuthContext';
import { pode as podeEu } from './utils/acesso';
import { useStatusBot } from './hooks/useSSEData';
import { PageLogin } from './pages/login';
import { TelaTrocarSenha } from './components/acesso/TrocarSenha';
import { PedirPermissao } from './components/acesso/PedirPermissao';
import { Toasts } from './components/acesso/Toasts';
import { FaixaEmergencia } from './components/acesso/FaixaEmergencia';

import { PageQR } from './pages/qr';
import { PageDashboard } from './pages/dashboard';
import { PageClientes } from './pages/clientes';
import { PagePromessas } from './pages/promessas';
import { PageCarne } from './pages/carne';
import { PagePlanos } from './pages/planos';
import { PageCancelamentos } from './pages/cancelamentos';
import { PageBoasVindas } from './pages/boasvindas';
import { PageChamados } from './pages/chamados';
import { PageConversas } from './pages/conversas';
import { PageLogs } from './pages/logs';
import { PageCobranca } from './pages/cobranca';
import { PageSGP } from './pages/sgp';
import { PageInadimplentes } from './pages/inadimplentes';
import { PageAgenda } from './pages/agenda';

import { api } from './api/client';

const CHAVE_MENU = 'jme_menu_recolhido';

// Fecha a gaveta a cada troca de rota — no celular, clicar num item do menu
// tem que levar pra tela, nao deixar a gaveta por cima dela.
function FechaGavetaNaRota({ aoTrocar }) {
  const location = useLocation();
  useEffect(() => { aoTrocar(); }, [location.pathname, location.search, aoTrocar]);
  return null;
}


// Seletor de POP (Todos / JME / OURO / MANO / ERI), mesmo desenho do Cockpit.
// Lembra a escolha em localStorage; vale para as telas de temPop (utils/painel).
function SeletorPop({ pop, onTrocar }) {
  return (
    <div className="linha mb-3">
      <div className="seg-pop" role="group" aria-label="POP">
        {POPS_FILTRO.map(p => (
          <button key={p} type="button" aria-pressed={pop === p} onClick={() => onTrocar(p)}>{p}</button>
        ))}
      </div>
    </div>
  );
}

// Casca unica (Sidebar + Topbar). As rotas moram dentro dela como filhas, e
// as telas que vieram do Cockpit leem { pop, status } do Outlet.
function Shell({ status, alertas }) {
  const { pathname } = useLocation();
  const eu = useEu();
  const [pop, setPop] = usePopSelecionado();
  const aprova = Boolean(eu && !eu.backendAntigo && podeEu(eu, 'permissao.aprovar'));
  const pedidosPendentes = usePedidosPendentes(aprova);
  // Backend antigo nao tem /api/cadastro: nem pergunta.
  const cadastro = useCadastroEstado(!eu?.backendAntigo);
  const cadastroLigado = cadastro.estado === 'ligado';
  // Atendimento novo (E1): 503/404/403 = o menu e o Ctrl+K ficam como eram.
  const atendimentoLigado = useAtendimentoEstado(!eu?.backendAntigo).estado === 'ligado';
  // OS (E2): 404 `os_desligada` = os itens de OS nao aparecem; as ocorrencias seguem.
  const osLigado = useOsEstado(eu && !eu.backendAntigo ? urlSondaOs((p) => podeEu(eu, p)) : null).estado === 'ligado';
  const [buscaAberta, setBuscaAberta] = useState(false);
  const fecharBusca = useCallback(() => setBuscaAberta(false), []);
  const [recolhida, setRecolhida] = useState(() => {
    try { return localStorage.getItem(CHAVE_MENU) === '1'; } catch (_) { return false; }
  });
  const [gaveta, setGaveta] = useState(false);

  // Ctrl/Cmd+K abre a busca rapida (cliente de qualquer POP + atalhos de tela).
  useEffect(() => {
    const tecla = (e) => {
      if (ehAtalhoBusca(e)) { e.preventDefault(); setBuscaAberta(a => !a); }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, []);

  const alternarRecolhida = useCallback(() => {
    setRecolhida(v => {
      const novo = !v;
      try { localStorage.setItem(CHAVE_MENU, novo ? '1' : '0'); } catch (_) { /* modo anonimo */ }
      return novo;
    });
  }, []);

  const fecharGaveta = useCallback(() => setGaveta(false), []);

  const alternarBot = useCallback(async () => {
    try { await api.post('/api/bot/toggle'); } catch (_) { /* o SSE traz o estado real */ }
  }, []);

  const classes = [
    'shell',
    recolhida ? 'shell--recolhida' : '',
    gaveta ? 'shell--gaveta' : '',
  ].filter(Boolean).join(' ');

  // As telas do Cockpit nao trazem o .page (com respiro proprio); ganham o
  // respiro do .cockpit-main, que ja era o delas.
  const doCockpit = pathname === '/painel' || pathname.startsWith('/painel/');

  return (
    <>
      <FechaGavetaNaRota aoTrocar={fecharGaveta} />
      <div className={classes}>
        <Sidebar
          recolhida={recolhida}
          onAlternarRecolhida={alternarRecolhida}
          onNavegar={fecharGaveta}
          alertas={alertas}
          cadastroLigado={cadastroLigado}
          atendimentoLigado={atendimentoLigado}
          osLigado={osLigado}
          pedidosPendentes={pedidosPendentes}
        />

        {gaveta && <button className="veu" aria-label="Fechar menu" onClick={fecharGaveta} />}

        <div className="shell-corpo">
          <FaixaEmergencia />
          <Topbar
            botAtivo={status?.botAtivo}
            onToggleBot={alternarBot}
            onAbrirMenu={() => setGaveta(true)}
            onAbrirBusca={() => setBuscaAberta(true)}
            zap={estadoWhatsapp(status)}
            pedidosPendentes={pedidosPendentes}
          />

          <main className="conteudo">
            <ErrorBoundary>
              {doCockpit ? (
                <div className="cockpit-main">
                  {temPop(pathname) && <SeletorPop pop={pop} onTrocar={setPop} />}
                  <Outlet context={{ pop, status }} />
                </div>
              ) : (
                <Outlet context={{ pop, status }} />
              )}
            </ErrorBoundary>
          </main>
        </div>
      </div>
      <BuscaRapida aberto={buscaAberta} onFechar={fecharBusca} cadastroLigado={cadastroLigado} atendimentoLigado={atendimentoLigado} osLigado={osLigado} />
    </>
  );
}

function AppContent() {
  const status = useStatusBot();
  const { alertasData } = useNotifications();

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Shell status={status} alertas={alertasData} />}>
          {/* Pagina inicial unica: /painel (Inicio). O antigo Dashboard e o
              "Resumo do mes" da cobranca, so pra quem ve financeiro. */}
          <Route path="/" element={<Navigate to="/painel" replace />} />
          <Route path="/cobranca/resumo" element={<PageDashboard status={status} />} />
          <Route path="/painel" element={<PagePainel />} />
          <Route path="/painel/clientes" element={<PageClientesGestao />} />
          <Route path="/painel/clientes/novo" element={<PageNovoCliente />} />
          <Route path="/painel/rede" element={<PageRede />} />
          <Route path="/painel/equipe" element={<PageEquipe />} />
          <Route path="/painel/cadastro" element={<PageCadastro />} />
          {/* Fatia A5: lista negra (acesso total), vencimentos e fidelidades ofertados (plano.editar). */}
          <Route path="/painel/cadastro/config" element={<PageCadastroConfig />} />
          {/* Fatia A4: reajuste em lote (so dono/administrador; a tela diz isso a quem nao for). */}
          <Route path="/painel/reajuste" element={<PageReajuste />} />
          {/* Fatia E1: fila de ocorrencias e os cadastros dela (a tela diz quando o atendimento novo esta desligado). */}
          <Route path="/painel/atendimento" element={<PageAtendimento />} />
          <Route path="/painel/atendimento/config" element={<PageAtendimentoConfig />} />
          {/* Fatia E2: ordens de servico (despacho) e a Minhas OS do tecnico no celular. */}
          <Route path="/painel/os" element={<PageOs />} />
          <Route path="/painel/minhas-os" element={<PageMinhasOs />} />
          <Route path="/minhas-os" element={<Navigate to="/painel/minhas-os" replace />} />
          <Route path="/boas-vindas" element={<PageBoasVindas />} />
          <Route path="/chamados" element={<PageChamados />} />
          <Route path="/conversas" element={<PageConversas />} />
          <Route path="/clientes" element={<PageClientes />} />
          <Route path="/promessas" element={<PagePromessas />} />
          <Route path="/carne" element={<PageCarne />} />
          <Route path="/planos" element={<PagePlanos />} />
          <Route path="/logs" element={<PageLogs />} />
          <Route path="/cobranca" element={<PageCobranca />} />
          <Route path="/sgp" element={<PageSGP />} />
          {/* Telas fundidas em 07/12/2026: o link antigo leva pro lugar novo. */}
          <Route path="/onus" element={<Navigate to="/painel/rede" replace />} />
          <Route path="/novos" element={<Navigate to="/agenda" replace />} />
          <Route path="/agendamentos" element={<Navigate to="/agenda?aba=visitas" replace />} />
          <Route path="/agenda" element={<PageAgenda />} />
          <Route path="/cancelamentos" element={<PageCancelamentos />} />
          <Route path="/inadimplentes" element={<PageInadimplentes />} />
          <Route path="/qr" element={<PageQR status={status} />} />
          {/* /estados era uma tela fixa dizendo que o atendimento automatico
              nao existe mais. Link antigo cai no inicio. */}
          <Route path="*" element={<Navigate to="/painel" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

// Porta de entrada: sem token valido, o painel inteiro nao monta.
function AppComAuth() {
  const { autenticado, carregando, precisaTrocarSenha } = useAuth();

  if (carregando) {
    return (
      <div className="login-tela">
        <div className="spinner-wrap"><div className="spinner" /></div>
      </div>
    );
  }

  // Os alertas so existem depois do login: montar o provider antes disso fazia
  // a tela de login pedir /api/dashboard/alertas sem token e levar 401.
  if (!autenticado) return <PageLogin />;
  // Senha temporaria: o backend so responde as rotas de "qualquer autenticado"
  // ate a troca; montar o painel agora seria uma tela cheia de 403.
  if (precisaTrocarSenha) return <><TelaTrocarSenha /><Toasts /></>;

  return (
    <NotificationProvider>
      <AppContent />
      <PedirPermissao />
      <Toasts />
    </NotificationProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppComAuth />
      </AuthProvider>
    </ThemeProvider>
  );
}
