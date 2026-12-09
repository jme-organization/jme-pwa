import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
// O Recharts (ResponsiveContainer) mede com ResizeObserver, que o jsdom nao tem.
globalThis.ResizeObserver = globalThis.ResizeObserver || class { observe() {} unobserve() {} disconnect() {} };

import { MemoryRouter, Routes, Route, Outlet } from 'react-router-dom';

const fetchMock = vi.fn();
const notifMock = vi.fn();
vi.mock('../hooks/useFetch', () => ({ useFetch: (url) => fetchMock(url) }));
// metricas e quedas usam o useSSEData (auto-refresh so com a aba visivel)
const sseMock = vi.fn();
vi.mock('../hooks/useSSEData', () => ({ useSSEData: (url, recurso, opcoes) => { sseMock(url, opcoes); return fetchMock(url); } }));
vi.mock('../hooks/useCorTokens', () => ({ useCorTokens: () => ({}) }));
vi.mock('../contexts/NotificationContext', () => ({ useNotifications: () => notifMock() }));

import { PagePainel } from './painel';

function montar(pop = 'Todos') {
  return render(
    <MemoryRouter initialEntries={['/painel']}>
      <Routes>
        <Route element={<Outlet context={{ pop, status: { online: true, situacaoRede: 'normal' } }} />}>
          <Route path="/painel" element={<PagePainel />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

const pops = { pops: [
  { id: 'a', nome: 'JME', ativos: 50, total: 100, cobrados: 7 },
  { id: 'b', nome: 'OURO', ativos: 20, total: 40, cobrados: 3 },
] };

describe('PagePainel', () => {
  beforeEach(() => {
    cleanup();
    fetchMock.mockReset();
    notifMock.mockReset();
    sseMock.mockReset();
  });

  it('mostra dado real e traço onde não há endpoint', () => {
    fetchMock.mockImplementation((url) => (url.includes('pops')
      ? { data: pops, loading: false, error: null, refetch: vi.fn() }
      : { data: [{ valor_plano: 100 }], loading: false, error: null, refetch: vi.fn() }));
    notifMock.mockReturnValue({ alertasData: { promessasHoje: 2, inadimplentes: 0 } });
    montar();
    expect(screen.getByText('Rede OK')).toBeTruthy();
    expect(screen.getByText('JME')).toBeTruthy();
    expect(screen.getByText('OURO')).toBeTruthy();
    expect(screen.getByText('Sem dado de quedas')).toBeTruthy();
    expect(screen.getByText('2 promessas vencem hoje')).toBeTruthy();
    expect(screen.getByText(/1 baixa hoje/)).toBeTruthy();
    expect(screen.getByText('Sem histórico de conexão ainda')).toBeTruthy();
  });

  it('métricas da cópia enchem online, suspensos, inadimplentes e recebido', () => {
    const metricas = {
      sessoes_em: null,
      pops: [
        { nome: 'JME-PE', online: 40, suspensos: 2, inadimplentes: 8, recebido_mes: 505.2, pagamentos_mes: 10 },
        { nome: 'OURO-PE', online: 15, suspensos: 0, inadimplentes: 1, recebido_mes: 0, pagamentos_mes: 0 },
      ],
    };
    const comSufixo = { pops: [
      { id: 'a', nome: 'JME-PE', ativos: 50, total: 100, cobrados: 7 },
      { id: 'b', nome: 'OURO-PE', ativos: 20, total: 40, cobrados: 3 },
    ] };
    fetchMock.mockImplementation((url) => {
      if (url.includes('metricas')) return { data: metricas, loading: false, error: null, refetch: vi.fn() };
      if (url.includes('pops')) return { data: comSufixo, loading: false, error: null, refetch: vi.fn() };
      return { data: [], loading: false, error: null, refetch: vi.fn() };
    });
    notifMock.mockReturnValue({ alertasData: {} });
    montar('JME');
    expect(screen.getByText('JME-PE')).toBeTruthy();
    expect(screen.queryByText('OURO-PE')).toBeNull();
    expect(screen.getByText('Online / Ativos')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
    expect(screen.getByText(/505,20/)).toBeTruthy();
    expect(screen.getByText('10 boletos pagos pelo SGP')).toBeTruthy();
  });

  it('seletor de POP filtra os cards', () => {
    fetchMock.mockImplementation((url) => (url.includes('pops')
      ? { data: pops, loading: false, error: null, refetch: vi.fn() }
      : { data: [], loading: false, error: null, refetch: vi.fn() }));
    notifMock.mockReturnValue({ alertasData: {} });
    montar('OURO');
    expect(screen.queryByText('JME')).toBeNull();
    expect(screen.getByText('OURO')).toBeTruthy();
    expect(screen.getByText('Nada pendente')).toBeTruthy();
  });

  it('erro de POPs mostra aviso com botão de refazer', () => {
    fetchMock.mockImplementation((url) => (url.includes('pops')
      ? { data: null, loading: false, error: 'HTTP 500', refetch: vi.fn() }
      : { data: null, loading: true, error: null, refetch: vi.fn() }));
    notifMock.mockReturnValue({ alertasData: null });
    montar();
    expect(screen.getByText('Não consegui carregar os POPs agora.')).toBeTruthy();
    expect(screen.getByText('Tentar de novo')).toBeTruthy();
  });

  describe('rede ao vivo (Fase B)', () => {
    const agora = new Date();
    const iso = (minAtras) => new Date(agora.getTime() - minAtras * 60000).toISOString();
    const metricasVivo = {
      online_origem: 'ao_vivo', online_em: iso(2), quedas_hoje: 7, onus_criticas: 12, onus_criticas_em: iso(60),
      serie_online_24h: [
        { em: iso(20), total: 430, por_pop: { 'JME-PE': 100, 'OURO-PE': 330 } },
        { em: iso(15), total: 435, por_pop: { 'JME-PE': 101, 'OURO-PE': 334 } },
        { em: iso(10), total: 437, por_pop: { 'JME-PE': 101, 'OURO-PE': 336 } },
      ],
      pops: [
        { nome: 'JME-PE', online: 101, quedas_hoje: 5, onus_criticas: 3 },
        { nome: 'OURO-PE', online: 336, quedas_hoje: 2, onus_criticas: 9 },
      ],
    };
    const quedasVivo = {
      dia: '2026-12-06', por: 'pon', total: 6, abertos: 5, em_massa: 5, truncado: false,
      grupos: [{
        chave: 'OLT1/0/3', total: 6, abertos: 5, em_massa: 5,
        eventos: [
          ...[1, 2, 3, 4, 5].map(i => ({ id: `e${i}`, login: `l${i}`, pop: 'JME-PE', caiu_em: iso(30), voltou_em: null, em_massa: true })),
          { id: 'e6', login: 'l6', pop: 'JME-PE', caiu_em: iso(90), voltou_em: iso(80), em_massa: false },
        ],
      }],
    };
    const comSufixo = { pops: [
      { id: 'a', nome: 'JME-PE', ativos: 120, total: 150, cobrados: 7 },
      { id: 'b', nome: 'OURO-PE', ativos: 400, total: 420, cobrados: 3 },
    ] };
    function respostas(metricas, quedas) {
      fetchMock.mockImplementation((url) => {
        if (url.includes('metricas')) return { data: metricas, loading: false, error: null, refetch: vi.fn() };
        if (url.includes('rede/quedas')) return { data: quedas, loading: false, error: null, refetch: vi.fn() };
        if (url.includes('pops')) return { data: comSufixo, loading: false, error: null, refetch: vi.fn() };
        return { data: [], loading: false, error: null, refetch: vi.fn() };
      });
    }

    it('enche online ao vivo, quedas, ONUs críticas, gráfico e a queda em massa', () => {
      respostas(metricasVivo, quedasVivo);
      notifMock.mockReturnValue({ alertasData: { promessasHoje: 1 } });
      montar();
      expect(screen.getByText(/ao vivo · \d\d:\d\d/)).toBeTruthy();
      expect(screen.getByText('confirmadas hoje · 5 ainda fora').parentElement.textContent).toContain('Quedas hoje7');
      expect(screen.getByText(/abaixo de −27 dBm · leitura das/)).toBeTruthy();
      expect(screen.queryByText('Sem histórico de conexão ainda')).toBeNull();
      expect(screen.getByRole('group', { name: 'Mostrar' })).toBeTruthy();
      // queda em massa aberta vem antes das outras pendências e leva ao agrupamento por PON
      const itens = screen.getAllByRole('listitem').filter(li => li.className.includes('precisa-item'));
      expect(itens[0].textContent).toMatch(/Queda em massa: 5 clientes caídos na PON OLT1\/0\/3 \(JME\)/);
      expect(itens[0].querySelector('a').getAttribute('href')).toBe('/painel/clientes?agrupar=pon');
      expect(itens[1].textContent).toMatch(/1 promessa vence hoje/);
      // auto-refresh de 5 min só com a aba visível
      expect(sseMock).toHaveBeenCalledWith('/api/gestao/metricas', { intervaloMs: 300000, intervaloSoVisivel: true });
    });

    it('com um POP: números do POP e card com quedas e críticas', () => {
      respostas(metricasVivo, quedasVivo);
      notifMock.mockReturnValue({ alertasData: {} });
      montar('OURO');
      const tiles = screen.getAllByText(/Quedas hoje|ONUs com sinal crítico/).map(t => t.parentElement.textContent);
      expect(tiles.some(t => t.includes('Quedas hoje2'))).toBe(true);
      expect(tiles.some(t => t.includes('ONUs com sinal crítico9'))).toBe(true);
      expect(screen.getByText(/Quedas hoje:/).textContent).toBe('Quedas hoje: 2');
      // a queda em massa é do JME: não aparece no OURO
      expect(screen.queryByText(/Queda em massa/)).toBeNull();
      expect(screen.getByText('Nada pendente')).toBeTruthy();
    });

    it('online da cópia diz "foto das HH:MM", não ao vivo', () => {
      respostas({ ...metricasVivo, online_origem: 'copia', online_em: iso(600) }, null);
      notifMock.mockReturnValue({ alertasData: {} });
      montar();
      expect(screen.getByText(/foto das/)).toBeTruthy();
      expect(screen.queryByText(/ao vivo ·/)).toBeNull();
    });

    it('coleta desligada (campos ausentes): mantém o "sem dado" de antes', () => {
      respostas({ sessoes_em: null, pops: [{ nome: 'JME-PE', online: 40 }] }, null);
      notifMock.mockReturnValue({ alertasData: {} });
      montar();
      expect(screen.getByText('Sem dado de quedas')).toBeTruthy();
      expect(screen.getByText('Sem dado de sinal no painel')).toBeTruthy();
      expect(screen.getByText('Sem histórico de conexão ainda')).toBeTruthy();
      expect(screen.getAllByText(/Quedas hoje:/)[0].textContent).toBe('Quedas hoje: —');
    });
  });
});
