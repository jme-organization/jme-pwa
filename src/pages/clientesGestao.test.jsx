import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
// O Recharts (ResponsiveContainer) mede com ResizeObserver, que o jsdom nao tem.
globalThis.ResizeObserver = globalThis.ResizeObserver || class { observe() {} unobserve() {} disconnect() {} };

import { MemoryRouter, Routes, Route, Outlet, useLocation } from 'react-router-dom';

const getMock = vi.fn();
vi.mock('../api/client', () => ({ api: { get: (...args) => getMock(...args) }, getToken: () => 'tk' }));

import { PageClientesGestao } from './clientesGestao';
import { esquecerEstadoCadastro } from '../hooks/useCadastroEstado';

let urlAtual = '';
function Espiao() {
  const l = useLocation();
  urlAtual = `${l.pathname}${l.search}`;
  return null;
}

function montar(entrada = '/painel/clientes', pop = 'Todos') {
  return render(
    <MemoryRouter initialEntries={[entrada]}>
      <Routes>
        <Route element={<Outlet context={{ pop, status: {} }} />}>
          <Route path="/painel/clientes" element={<><PageClientesGestao /><Espiao /></>} />
          <Route path="/clientes" element={<Espiao />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

const CONTAGEM = {
  total: 711, por_status: { ativo: 600, suspenso: 40, cancelado: 60, outros: 11 },
  cobrados: 70, nao_cobrados: 641, lido_em: '2026-12-06T10:00:00Z',
};

const CLIENTES = {
  clientes: [
    {
      id: '101', id_cliente: '9', nome: 'Ana Souza', cpf: '11122233344', pop: 'JME-PE', plano: 'Fibra 300',
      status: 'Ativo', login: 'ana.souza', cobrado_pelo_painel: true,
      endereco: { logradouro: 'Rua Lagoa da Una', numero: '120', bairro: 'Centro' }, vencimento: 10,
      onu: { olt: 'OLT1', slot: 0, pon: 3 },
    },
    {
      id: '102', id_cliente: '8', nome: 'Bruno Lima', cpf: null, pop: 'OURO-PE', plano: 'Cabo 50',
      status: 'Suspenso', login: null, cobrado_pelo_painel: false, endereco: null, vencimento: null, onu: null,
    },
  ],
  proximoCursor: null, limite: 50, varridos: 2,
};

const FICHA = {
  cliente: { nome: 'Ana Souza', cpfcnpj: '11122233344', email: 'ana@x.com', telefones: ['81999990000'], profissao: 'Professora' },
  contrato: {
    id: '101', pop: 'JME-PE', plano: 'Fibra 300', status: 'Ativo', login: 'ana.souza', logins: ['ana.souza'],
    vencimento: 10, endereco: { logradouro: 'Rua Lagoa da Una', numero: '120', bairro: 'Centro', cidade: 'Recife' },
  },
  outros_contratos: [],
  cobrado_pelo_painel: true,
  financeiro: {
    disponivel: true, origem: 'sgp_ao_vivo', total_titulos: 2,
    titulos: [
      { id: 't2', status: 'aberto', dataVencimento: '2026-11-10', valor: 99.9, link_cobranca: 'https://sgp.exemplo/b2.pdf' },
      { id: 't1', status: 'pago', dataVencimento: '2026-10-10', valor: 99.9 },
    ],
    resumo_abertos: { quantidade: 1, vencidos: 1, total: 99.9 },
  },
  conexao: { disponivel: true, origem: 'copia', conectado: true, atualizado_em: '2026-12-06T06:30:00Z' },
  tipo: 'fibra',
  onu: { disponivel: false, motivo: 'olt_desligada' },
  onu_sgp: { olt_name: 'OLT1', slot: 0, pon: 3, phy_addr: '485754430A1B2C3D', info_rx: -19.9 },
};

const AGRUPADO = {
  por: 'rua',
  grupos: [
    { chave: 'sem_dado', total: 3, online: null, clientes: [{ id: '9', nome: 'Sem Rua', login: null, status: 'Ativo' }] },
    { chave: 'Rua Lagoa da Una', total: 2, online: null, clientes: [{ id: '101', nome: 'Ana Souza', login: 'ana.souza', status: 'Ativo' }] },
  ],
  total_grupos: 2, total_clientes: 5, truncado: false,
};

function respostas(extra = {}) {
  getMock.mockImplementation((url) => {
    for (const [trecho, valor] of Object.entries(extra)) {
      if (url.includes(trecho)) return valor instanceof Error ? Promise.reject(valor) : Promise.resolve(valor);
    }
    if (url.startsWith('/api/gestao/clientes/contagem')) return Promise.resolve(CONTAGEM);
    if (url.startsWith('/api/gestao/clientes/agrupar')) return Promise.resolve(AGRUPADO);
    if (url.startsWith('/api/gestao/clientes')) return Promise.resolve(CLIENTES);
    if (url.startsWith('/api/gestao/cliente/')) return Promise.resolve(FICHA);
    if (url.startsWith('/api/clientes/busca-global')) return Promise.resolve([{ id: 'old1', base_id: 4, nome: 'Ana Souza', cpf: '111.222.333-44' }]);
    return Promise.resolve(null);
  });
}

describe('PageClientesGestao', () => {
  beforeEach(() => {
    cleanup();
    getMock.mockReset();
    urlAtual = '';
  });

  it('"Novo cliente" só aparece com o cadastro próprio ligado', async () => {
    esquecerEstadoCadastro();
    respostas({ '/api/cadastro/estado': { ok: true, ligado: true } });
    montar();
    const link = await screen.findByRole('link', { name: /Novo cliente/ });
    expect(link.getAttribute('href')).toBe('/painel/clientes/novo');
    cleanup();
    esquecerEstadoCadastro();
    respostas({ '/api/cadastro/estado': Object.assign(new Error('off'), { status: 503 }) });
    montar();
    await screen.findAllByText('Ana Souza');
    expect(screen.queryByRole('link', { name: /Novo cliente/ })).toBeNull();
  });

  it('lista os clientes com status, cobrança e contagem nos chips', async () => {
    respostas();
    montar();
    expect((await screen.findAllByText('Ana Souza')).length).toBeGreaterThan(0);
    // tabela e cartões saem no HTML; o CSS mostra um só
    expect(screen.getAllByText('Rua Lagoa da Una, 120 – Centro').length).toBe(2);
    expect(screen.getAllByText('OLT1/0/3').length).toBe(1);
    expect(screen.getAllByText('Cobrado').length).toBe(2);
    expect(screen.getAllByText('Suspenso').length).toBe(2);
    const status = screen.getByRole('tablist', { name: 'Status do contrato' });
    expect(within(status).getByRole('tab', { name: /Suspensos\s*40/ })).toBeTruthy();
    expect(within(status).getByRole('tab', { name: /Todos\s*711/ }).getAttribute('aria-selected')).toBe('true');
    // a lista é o painel da aba escolhida
    expect(screen.getByRole('tabpanel', { name: /Todos/ })).toBeTruthy();
    expect(within(screen.getByRole('group', { name: 'Cobrança' })).getByRole('button', { name: /Não cobrados\s*641/ })).toBeTruthy();
    expect(screen.getByText(/711 contratos/)).toBeTruthy();
  });

  it('aba de status vai para a URL e refaz a consulta', async () => {
    respostas();
    montar();
    await screen.findAllByText('Ana Souza');
    fireEvent.click(within(screen.getByRole('tablist', { name: 'Status do contrato' })).getByRole('tab', { name: /Suspensos/ }));
    await waitFor(() => expect(urlAtual).toContain('status=suspenso'));
    await waitFor(() => expect(getMock.mock.calls.some(([u]) => u.includes('/api/gestao/clientes?status=suspenso'))).toBe(true));
  });

  it('abas de status andam pelas setas, Home e End, com tabindex móvel', async () => {
    respostas();
    montar('/painel/clientes?status=ativo');
    await screen.findAllByText('Ana Souza');
    const lista = screen.getByRole('tablist', { name: 'Status do contrato' });
    const ativos = within(lista).getByRole('tab', { name: /Ativos/ });
    expect(ativos.getAttribute('tabindex')).toBe('0');
    expect(within(lista).getByRole('tab', { name: /Todos/ }).getAttribute('tabindex')).toBe('-1');
    fireEvent.keyDown(ativos, { key: 'ArrowRight' });
    await waitFor(() => expect(urlAtual).toContain('status=suspenso'));
    expect(document.activeElement).toBe(within(lista).getByRole('tab', { name: /Suspensos/ }));
    fireEvent.keyDown(document.activeElement, { key: 'End' });
    await waitFor(() => expect(urlAtual).toContain('status=outros'));
    fireEvent.keyDown(document.activeElement, { key: 'ArrowRight' });
    await waitFor(() => expect(urlAtual).not.toContain('status='));
  });

  it('status ganha cor e faixa própria na linha (ativo teal, suspenso laranja)', async () => {
    respostas();
    montar();
    const [linhaAna] = await screen.findAllByRole('row', { name: /Abrir ficha de Ana Souza/ });
    expect(linhaAna.className).toContain('cli-st--ativo');
    expect(within(linhaAna).getByText('Ativo').className).toContain('badge-st-ativo');
    const [linhaBruno] = screen.getAllByRole('row', { name: /Abrir ficha de Bruno/ });
    expect(within(linhaBruno).getByText('Suspenso').className).toContain('badge-st-suspenso');
  });

  it('busca espera a pausa e manda o termo e o POP do topo', async () => {
    respostas();
    montar('/painel/clientes', 'OURO');
    await screen.findAllByText('Ana Souza');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'lagoa' } });
    await waitFor(() => expect(urlAtual).toContain('busca=lagoa'), { timeout: 2000 });
    await waitFor(() => expect(getMock.mock.calls.some(([u]) => u === '/api/gestao/clientes?pop=OURO&busca=lagoa&limite=50')).toBe(true));
  });

  it('clicar na linha abre a ficha com as seções e o motivo da OLT', async () => {
    respostas();
    montar();
    const linhas = await screen.findAllByRole('row', { name: /Abrir ficha de Ana Souza/ });
    fireEvent.click(linhas[0]);
    await waitFor(() => expect(urlAtual).toContain('ficha=101'));
    const ficha = await screen.findByRole('dialog', { name: 'Ficha do cliente' });
    // cabeçalho fixo: status, conexão, cobrado, POP, plano, login
    await within(ficha).findByText('Situação');
    const cab = ficha.querySelector('.cli-ficha-cab');
    expect(within(cab).getByText('Ativo').className).toContain('badge-st-ativo');
    expect(within(cab).getByText('Online')).toBeTruthy();
    expect(within(cab).getByText('Cobrado')).toBeTruthy();
    expect(within(cab).getByText('JME-PE')).toBeTruthy();
    expect(within(cab).getByText('Fibra 300')).toBeTruthy();
    expect(within(cab).getByText('ana.souza')).toBeTruthy();

    // Resumo é a padrão: 4 cartões de situação
    const abas = within(ficha).getByRole('tablist', { name: 'Seções da ficha' });
    expect(within(abas).getAllByRole('tab').map(t => t.textContent)).toEqual(['Resumo', 'Dados', 'Contrato', 'Conexão', 'ONU', 'Financeiro']);
    expect(within(abas).getByRole('tab', { name: 'Resumo' }).getAttribute('aria-selected')).toBe('true');
    const painel = within(ficha).getByRole('tabpanel', { name: 'Resumo' });
    expect(within(painel).getByText('-19.9 dBm')).toBeTruthy(); // sinal da cópia, OLT desligada
    expect(within(painel).getByText('10/11/2026')).toBeTruthy(); // próximo boleto
    expect(within(painel).getByText('Vencido')).toBeTruthy();
    expect(within(painel).queryByText('81999990000')).toBeNull(); // contato fica na aba Dados

    fireEvent.click(within(abas).getByRole('tab', { name: 'Dados' }));
    await waitFor(() => expect(urlAtual).toContain('aba=dados'));
    expect(await within(ficha).findByText('81999990000')).toBeTruthy();
    expect(within(ficha).getByText('Contato e endereço')).toBeTruthy();

    fireEvent.click(within(abas).getByRole('tab', { name: 'Conexão' }));
    expect(await within(ficha).findByText('Com sessão PPPoE aberta')).toBeTruthy();
    expect(within(ficha).getByText(/Dado de até 24h, atualizado/)).toBeTruthy();
    expect(within(ficha).getByText(/Última queda: sem dado ainda/)).toBeTruthy();

    fireEvent.click(within(abas).getByRole('tab', { name: 'ONU' }));
    expect(await within(ficha).findByText('Leitura da OLT desligada no painel.')).toBeTruthy();

    fireEvent.click(within(abas).getByRole('tab', { name: 'Financeiro' }));
    await waitFor(() => expect(urlAtual).toContain('aba=financeiro'));
    expect(within(ficha).getByRole('link', { name: /Abrir/ }).getAttribute('href')).toBe('https://sgp.exemplo/b2.pdf');

    fireEvent.click(within(abas).getByRole('tab', { name: 'Resumo' }));
    await waitFor(() => expect(urlAtual).not.toContain('aba='));
    // nenhum botão de escrita na ficha (fase A é só leitura)
    expect(within(ficha).queryByText(/Editar|Salvar|Bloquear|Cancelar contrato/)).toBeNull();
  });

  it('aba da ficha vem da URL e anda pelo teclado', async () => {
    respostas({ '/api/gestao/cliente/': { ...FICHA, conexao: { ...FICHA.conexao, ultima_queda: { em: '2026-12-05T13:00:00Z', motivo: 'Lost-Carrier' } } } });
    montar('/painel/clientes?ficha=101&aba=conexao');
    const ficha = await screen.findByRole('dialog', { name: 'Ficha do cliente' });
    expect(await within(ficha).findByText('Lost-Carrier')).toBeTruthy();
    const conexao = within(ficha).getByRole('tab', { name: 'Conexão' });
    expect(conexao.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(conexao, { key: 'ArrowRight' });
    await waitFor(() => expect(urlAtual).toContain('aba=onu'));
    expect(document.activeElement).toBe(within(ficha).getByRole('tab', { name: 'ONU' }));
    fireEvent.keyDown(document.activeElement, { key: 'Home' });
    await waitFor(() => expect(urlAtual).not.toContain('aba='));
    expect(await within(ficha).findByRole('tabpanel', { name: 'Resumo' })).toBeTruthy();
  });

  it('aba desconhecida na URL cai no Resumo', async () => {
    respostas();
    montar('/painel/clientes?ficha=101&aba=nao-existe');
    const ficha = await screen.findByRole('dialog', { name: 'Ficha do cliente' });
    expect(await within(ficha).findByRole('tabpanel', { name: 'Resumo' })).toBeTruthy();
  });

  it('"Abrir na cobrança" acha o cliente antigo pelo CPF', async () => {
    respostas();
    montar('/painel/clientes?ficha=101');
    const botao = await screen.findByRole('button', { name: /Abrir na cobrança/ });
    fireEvent.click(botao);
    await waitFor(() => expect(urlAtual).toBe('/clientes?base=4&cliente=old1'));
  });

  it('Esc fecha a ficha', async () => {
    respostas();
    montar('/painel/clientes?ficha=101');
    await screen.findByRole('dialog', { name: 'Ficha do cliente' });
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(urlAtual).not.toContain('ficha=');
  });

  it('ficha aberta pelo clique fecha voltando no historico (sem entrada morta)', async () => {
    respostas();
    montar('/painel/clientes');
    const linhas = await screen.findAllByRole('row', { name: /Abrir ficha de Ana/ });
    fireEvent.click(linhas[0]);
    await screen.findByRole('dialog', { name: 'Ficha do cliente' });
    expect(urlAtual).toContain('ficha=');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(urlAtual).toBe('/painel/clientes');
  });

  it('Tab fica preso dentro da ficha', async () => {
    respostas();
    montar('/painel/clientes?ficha=101');
    const ficha = await screen.findByRole('dialog', { name: 'Ficha do cliente' });
    const fechar = within(ficha).getByRole('button', { name: 'Fechar ficha' });
    await waitFor(() => expect(document.activeElement).toBe(fechar));
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(ficha.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(fechar);
  });

  it('agrupado por rua: maior primeiro, "sem dado" por último, online sem dado', async () => {
    respostas();
    montar('/painel/clientes?agrupar=rua');
    const grupos = await screen.findAllByRole('button', { expanded: false });
    expect(grupos.map(b => b.textContent)).toEqual([
      expect.stringContaining('Rua Lagoa da Una'),
      expect.stringContaining('Sem rua no cadastro'),
    ]);
    expect(screen.getByText('sem dado agora')).toBeTruthy();
    expect(screen.getAllByText('online: —').length).toBe(2);
    // resumo de status com a cor do balde no cabeçalho do grupo
    expect(screen.getAllByText(/1 ativo$/).length).toBe(2);
    fireEvent.click(grupos[0]);
    expect(await screen.findByText('ana.souza')).toBeTruthy();
  });

  it('erro mostra aviso com refazer', async () => {
    respostas({ '/api/gestao/clientes?': new Error('HTTP 500') });
    montar();
    expect(await screen.findByText('Não consegui carregar os clientes agora.')).toBeTruthy();
    expect(screen.getByText('HTTP 500')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
  });

  it('vazio com filtro diz o que fazer', async () => {
    respostas({ '/api/gestao/clientes?': { clientes: [], proximoCursor: null, limite: 50, varridos: 700 } });
    montar('/painel/clientes?status=outros');
    expect(await screen.findByText('Nenhum cliente com esses filtros')).toBeTruthy();
  });

  it('página curta com cursor oferece carregar mais e junta a próxima', async () => {
    let chamada = 0;
    respostas();
    const base = getMock.getMockImplementation();
    getMock.mockImplementation((url) => {
      if (url.startsWith('/api/gestao/clientes?')) {
        chamada++;
        return Promise.resolve(chamada === 1
          ? { clientes: [CLIENTES.clientes[0]], proximoCursor: '101', limite: 50, varridos: 1200 }
          : { clientes: [CLIENTES.clientes[1]], proximoCursor: null, limite: 50, varridos: 300 });
      }
      return base(url);
    });
    montar('/painel/clientes?busca=a');
    expect(await screen.findByText(/1\.200 contratos varridos/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    expect((await screen.findAllByText('Bruno Lima')).length).toBeGreaterThan(0);
    expect(getMock.mock.calls.some(([u]) => u.includes('cursor=101'))).toBe(true);
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).toBeNull();
  });

  it('rede ao vivo: grupo mostra online azul e caídos vermelho', async () => {
    const agora = new Date().toISOString();
    respostas({ '/api/gestao/clientes/agrupar': {
      ...AGRUPADO,
      grupos: [
        { ...AGRUPADO.grupos[1], online: 1, caidos_agora: 1, online_em: agora },
        { ...AGRUPADO.grupos[0], online: null, caidos_agora: null, online_em: null },
      ],
    } });
    montar('/painel/clientes?agrupar=rua');
    expect(await screen.findByText('1 online')).toBeTruthy();
    expect(screen.getByText('1 caído').className).toContain('cli-grupo-caidos');
    expect(screen.getByText(/ao vivo · \d\d:\d\d/)).toBeTruthy();
    expect(screen.getAllByText('online: —')).toHaveLength(1);
  });

  it('rede ao vivo: ficha com visto, última queda em massa e histórico de sinal', async () => {
    // Data de HOJE em BRT: com data fixa o "visto" vira "06/12 14:35" em qualquer outro dia.
    const hojeBrt = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
    const visto = `${hojeBrt}T17:35:00Z`;
    respostas({
      '/sinal': {
        disponivel: true, serial: 'S1', login: 'ana.souza', limites: { critico_min: -27 },
        pontos: [
          { turno: '2026-12-05_11', em: '2026-12-05T14:00:00Z', rx: -24.2, tx: 2.1, nivel: 'ok' },
          { turno: '2026-12-05_23', em: '2026-12-06T02:00:00Z', rx: -27.6, tx: 2.0, nivel: 'critico' },
        ],
      },
      '/api/gestao/cliente/': {
        ...FICHA,
        conexao: {
          disponivel: true, origem: 'ao_vivo', conectado: false, visto_em: visto, atualizado_em: visto,
          ultima_queda: { caiu_em: visto, voltou_em: null, duracao_min: null, em_massa: true },
        },
      },
    });
    montar('/painel/clientes?ficha=101&aba=conexao');
    const ficha = await screen.findByRole('dialog', { name: 'Ficha do cliente' });
    expect(await within(ficha).findByText('Sem sessão PPPoE aberta')).toBeTruthy();
    expect(within(ficha).getAllByText('· visto 14:35').length).toBe(2); // cabeçalho e aba
    expect(within(ficha).getByText(/Ao vivo, leitura de 5 em 5 min/)).toBeTruthy();
    expect(within(ficha).getByText('Ainda fora')).toBeTruthy();
    expect(within(ficha).getByText('em massa').className).toContain('badge-queda');

    fireEvent.click(within(ficha).getByRole('tab', { name: 'ONU' }));
    expect(await within(ficha).findByText(/Ver as 2 coletas/)).toBeTruthy();
    expect(within(ficha).getByText('-27.6 dBm').className).toContain('sinal-critico');
    expect(getMock).toHaveBeenCalledWith('/api/gestao/cliente/101/sinal', undefined);
  });

  it('ficha sem histórico de sinal diz o motivo', async () => {
    respostas({ '/sinal': { disponivel: false, motivo: 'sem_onu' } });
    montar('/painel/clientes?ficha=101&aba=onu');
    const ficha = await screen.findByRole('dialog', { name: 'Ficha do cliente' });
    expect(await within(ficha).findByText(/Nenhuma ONU deste cliente nas coletas/)).toBeTruthy();
  });
});
