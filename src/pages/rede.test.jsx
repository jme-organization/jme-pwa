import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Outlet, useLocation, useNavigate } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../api/client', () => ({ api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a) } }));
vi.mock('../components/fttx/Diagnostico', () => ({ Diagnostico: () => null }));
// O formulario de autorizar tem a busca de cliente dele (testada a parte): aqui so o "subiu".
vi.mock('../components/fttx/FormAutorizar', () => ({
  FormAutorizar: ({ onu, onAutorizar }) => <button type="button" onClick={() => onAutorizar({ serial: onu.phy_addr })}>Subir esta ONU</button>,
}));

import { PageRede } from './rede';
import { hojeBRT } from '../utils/rede';

let urlAtual = '';
function Espiao() {
  const l = useLocation();
  const navegar = useNavigate();
  urlAtual = `${l.pathname}${l.search}`;
  return <button type="button" onClick={() => navegar(-1)}>Voltar (teste)</button>;
}

function montar(entrada = '/painel/rede', pop = 'Todos') {
  return render(
    <MemoryRouter initialEntries={[entrada]}>
      <Routes>
        <Route element={<Outlet context={{ pop, status: {} }} />}>
          <Route path="/painel/rede" element={<><PageRede /><Espiao /></>} />
          <Route path="/painel/clientes" element={<Espiao />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

const HOJE = hojeBRT();
const QUEDAS = {
  dia: HOJE, por: 'pon', total: 7, abertos: 6, em_massa: 5, truncado: false,
  grupos: [
    {
      chave: 'OLT1/0/3', total: 6, abertos: 5, em_massa: 5, rua_provavel: 'Rua das Flores',
      eventos: [
        ...[1, 2, 3, 4, 5].map(i => ({
          id: `e${i}`, login: `cli${i}`, contrato_id: `${100 + i}`, pop: 'JME-PE', pon: 'OLT1/0/3',
          caiu_em: '2026-12-06T13:00:00Z', voltou_em: null, duracao_min: null, oscilacoes: 0, em_massa: true,
        })),
        { id: 'e6', login: 'cli6', contrato_id: '106', pop: 'JME-PE', caiu_em: '2026-12-06T12:00:00Z', voltou_em: '2026-12-06T12:25:00Z', duracao_min: 25, oscilacoes: 2, em_massa: false },
      ],
    },
    { chave: 'sem_dado', total: 1, abertos: 1, em_massa: 0, eventos: [{ id: 'e7', login: 'cli7', contrato_id: null, pop: 'OURO-PE', caiu_em: '2026-12-06T11:00:00Z', voltou_em: null }] },
  ],
};
const SEM_QUEDA_ABERTA = {
  dia: HOJE, por: 'pon', total: 1, abertos: 0, em_massa: 0, truncado: false,
  grupos: [{ chave: '0/1', total: 1, abertos: 0, em_massa: 0, eventos: [{ id: 'x', login: 'zz', caiu_em: '2026-12-06T12:00:00Z', voltou_em: '2026-12-06T12:10:00Z' }] }],
};

const ESTADO = {
  habilitado: true, alerta_whatsapp: true, lido_em: '2026-12-06T14:55:00Z', ultima_ok_em: '2026-12-06T14:55:00Z',
  fresco: true, total: 437, ausentes: 3, quedas_abertas: 6, alertas_ativos: 1, falhas_seguidas: 0,
  ultima_falha: null, gravacoes_hoje: 180, sinal: null,
};
const METRICAS = { totais: { online: 412 }, pops: [{ nome: 'OURO-PE', online: 90 }] };

const ONU = {
  id: 77, phy_addr: '485754430A1B2C3D', slot: 0, pon: 3, onuid: 4, vlan: 100, mode: 'pppoe', type: 'HG8310',
  info_rx: -20, info_olt_rx: -22, login: 'cli1', date_created: '2025-04-24 12:00:00',
  _cliente: { estado: 'casado', nome: 'Ana Souza' },
};
const PAGINA = { onus: [ONU], total: 1, total_geral: 414, pagina: 1, paginas: 1, pons: ['0/3'], resumo: {}, idadeMs: 0 };

function respostas(extra = {}) {
  getMock.mockImplementation((url) => {
    for (const [trecho, valor] of Object.entries(extra)) {
      if (url.includes(trecho)) return valor instanceof Error ? Promise.reject(valor) : Promise.resolve(valor);
    }
    if (url.startsWith('/api/gestao/rede/quedas')) return Promise.resolve(QUEDAS);
    if (url.startsWith('/api/gestao/rede/estado')) return Promise.resolve(ESTADO);
    if (url.startsWith('/api/gestao/metricas')) return Promise.resolve(METRICAS);
    if (url.startsWith('/api/fttx/status')) return Promise.resolve({ ativo: true, escritaHabilitada: true });
    if (url.includes('por_pagina=1&')) return Promise.resolve({ ...PAGINA, onus: [], total: 9 });
    if (url.startsWith('/api/fttx/onus')) return Promise.resolve(PAGINA);
    if (url.startsWith('/api/gestao/clientes')) return Promise.resolve({ clientes: [] });
    return Promise.resolve(null);
  });
}

const PULSO = { 'Online agora': 'todos', 'Fora agora': 'fora', 'Sinal ruim': 'ruim' };
const numero = (rotulo) => within(screen.getByRole('group', { name: /Agora na rede/ })).getByText(rotulo).closest(`[data-pulso="${PULSO[rotulo]}"]`);

describe('PageRede — tela única', () => {
  beforeEach(() => {
    cleanup();
    getMock.mockReset();
    postMock.mockReset();
    urlAtual = '';
  });

  it('sem abas: os 3 números grandes, o selo da coleta e a lista', async () => {
    respostas();
    montar();
    await waitFor(() => expect(within(numero('Online agora')).getByText('412')).toBeTruthy());
    expect(screen.queryByRole('tablist')).toBeNull();
    await waitFor(() => expect(within(numero('Fora agora')).getByText('6')).toBeTruthy());
    expect(within(numero('Fora agora')).getByText('em 2 PONs')).toBeTruthy();
    await waitFor(() => expect(within(numero('Sinal ruim')).getByText('9')).toBeTruthy());
    expect(screen.getByText(/abaixo de −27 dBm/)).toBeTruthy();
    expect(screen.getByText(/^dados de /)).toBeTruthy();
    expect(numero('Online agora').getAttribute('aria-pressed')).toBe('true');
    expect((await screen.findAllByText('Ana Souza')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/esperando autorização/)).toBeNull();
    expect(postMock).not.toHaveBeenCalled(); // a OLT (13 s) so e perguntada quando o dono pede
  });

  it('clicar no número filtra a lista: sinal ruim vai pro servidor, fora agora usa as quedas abertas', async () => {
    respostas();
    montar();
    await screen.findAllByText('Ana Souza');
    fireEvent.click(numero('Sinal ruim'));
    await waitFor(() => expect(urlAtual).toContain('sinal=critico'));
    await waitFor(() => expect(getMock).toHaveBeenCalledWith('/api/fttx/onus?pagina=1&por_pagina=50&ordem=sinal&sinal=critico', 30000));
    expect(numero('Sinal ruim').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(numero('Fora agora'));
    await waitFor(() => expect(urlAtual).toBe('/painel/rede?fora=1'));
    expect(await screen.findByText('6 clientes fora agora')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'cli1' })[0].getAttribute('href')).toBe('/painel/clientes?ficha=101&aba=conexao');

    fireEvent.click(numero('Online agora'));
    await waitFor(() => expect(urlAtual).toBe('/painel/rede'));
  });

  it('fora agora: só quedas abertas, agrupadas por PON, com a rua provável', async () => {
    respostas();
    montar();
    const cab = (await screen.findByText('PON OLT1/0/3')).closest('button');
    expect(cab.textContent).toMatch(/JME · 5 clientes · fora há/);
    expect(cab.textContent).toContain('maioria na Rua das Flores');
    expect(cab.closest('li').className).toContain('rede-grupo--massa');
    expect(screen.queryByText(/cli6/)).toBeNull(); // a que voltou nao entra
    fireEvent.click(cab);
    expect(screen.getByRole('link', { name: 'cli1' }).getAttribute('href')).toBe('/painel/clientes?ficha=101&aba=conexao');
  });

  it('ninguém fora: "Tudo normal agora"', async () => {
    respostas({ '/rede/quedas': SEM_QUEDA_ABERTA });
    montar();
    expect(await screen.findByText('Tudo normal agora')).toBeTruthy();
    await waitFor(() => expect(within(numero('Fora agora')).getByText('0')).toBeTruthy());
    expect(screen.getByText('ninguém caído')).toBeTruthy();
  });

  it('POP do topo filtra o fora agora e o online', async () => {
    respostas();
    montar('/painel/rede', 'OURO');
    expect(await screen.findByText('Sem PON conhecida')).toBeTruthy();
    expect(screen.queryByText('PON OLT1/0/3')).toBeNull();
    await waitFor(() => expect(within(numero('Online agora')).getByText('90')).toBeTruthy());
    expect(screen.getByText(/esta lista mostra os 4 POPs/)).toBeTruthy();
  });

  it('aviso de autorização só aparece quando a OLT devolve alguma ONU esperando', async () => {
    respostas();
    postMock.mockResolvedValue({ ok: true, onus: [{ phy_addr: 'ABCD', slot: 0, pon: 1, type: 'x' }], ms: 13000 });
    montar();
    await screen.findAllByText('Ana Souza');
    expect(screen.queryByText(/esperando autorização/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Procurar ONU nova' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/fttx/nao-autorizadas', {}, 30000));
    expect(urlAtual).toContain('gaveta=autorizar');
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(await screen.findByText('1 ONU esperando autorização')).toBeTruthy();
  });

  it('sem ONU esperando, o aviso não ocupa espaço', async () => {
    respostas();
    postMock.mockResolvedValue({ ok: true, onus: [], ms: 13000 });
    montar('/painel/rede?gaveta=autorizar');
    expect(await screen.findByText('Nenhuma ONU esperando.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(urlAtual).toBe('/painel/rede'));
    expect(screen.queryByText(/ONUs? esperando autorização/)).toBeNull();
  });

  it('compat: ?aba=olt abre a tela nova; ?aba=onus vira o filtro de sinal ruim', async () => {
    respostas();
    montar('/painel/rede?aba=olt');
    await waitFor(() => expect(urlAtual).toBe('/painel/rede'));
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByText('Online agora')).toBeTruthy();
    cleanup();
    montar('/painel/rede?aba=onus');
    await waitFor(() => expect(urlAtual).toBe('/painel/rede?sinal=critico'));
  });

  it('central sem resposta: faixa vermelha só com o campo novo e ok=false', async () => {
    respostas({ 'rede/estado': { ...ESTADO, central: { ok: false, desde: '2026-12-06T14:10:00Z', atualizado_em: new Date().toISOString() } } });
    montar();
    expect((await screen.findByRole('alert')).textContent).toMatch(/Central sem resposta desde/);
    cleanup();
    respostas();
    montar();
    await screen.findAllByText('Ana Souza');
    expect(screen.queryByText(/Central sem resposta/)).toBeNull();
  });

  it('coleta desligada: selo e fora agora dizem isso em linguagem simples', async () => {
    respostas({ 'rede/estado': { habilitado: false } });
    montar();
    expect(await screen.findByText('Leitura ao vivo desligada')).toBeTruthy();
    expect(screen.getByText(/não dá para dizer quem está fora agora/)).toBeTruthy();
  });

  it('quedas de outros dias abrem numa gaveta com o seletor de dia', async () => {
    respostas();
    montar();
    fireEvent.click(await screen.findByRole('button', { name: /ver quedas de outros dias/ }));
    await waitFor(() => expect(urlAtual).toContain('gaveta=quedas'));
    const gaveta = screen.getByRole('dialog', { name: 'Quedas de outros dias' });
    fireEvent.change(within(gaveta).getByLabelText('Dia'), { target: { value: '2026-12-01' } });
    await waitFor(() => expect(getMock).toHaveBeenCalledWith('/api/gestao/rede/quedas?dia=2026-12-01&por=pon'));
  });

  it('linha da lista abre a gaveta da ONU; reiniciar e desautorizar mandam motivo', async () => {
    respostas();
    postMock.mockResolvedValue({ ok: true, job: { id: 'j1', estado: 'confirmado', comando: 'resetar', phyAddr: ONU.phy_addr } });
    montar();
    fireEvent.click((await screen.findAllByText('Ana Souza'))[0]);
    await waitFor(() => expect(urlAtual).toContain('onu=77'));
    const gaveta = screen.getByRole('dialog', { name: 'Ana Souza' });
    expect(within(gaveta).getByText('HWTC0A1B2C3D')).toBeTruthy();
    expect(within(gaveta).getByText('0/3:4')).toBeTruthy();

    fireEvent.click(within(gaveta).getByRole('button', { name: 'Reiniciar ONU' }));
    await act(async () => { fireEvent.click(within(gaveta).getByRole('button', { name: 'Reiniciar ONU' })); });
    expect(postMock).toHaveBeenLastCalledWith('/api/fttx/operacao', expect.objectContaining({ comando: 'resetar', onuId: 77, motivo: '' }), 30000);
    expect(within(gaveta).getByText('Feito')).toBeTruthy();

    postMock.mockResolvedValue({ ok: true, job: { id: 'j2', estado: 'confirmado', comando: 'desautorizar', phyAddr: ONU.phy_addr } });
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Desautorizar' }));
    fireEvent.change(within(gaveta).getByLabelText('Motivo (obrigatório)'), { target: { value: 'cancelou' } });
    fireEvent.change(within(gaveta).getByLabelText(/4 últimos do serial/), { target: { value: '2C3D' } });
    const botoes = within(gaveta).getAllByRole('button', { name: 'Desautorizar' });
    await act(async () => { fireEvent.click(botoes[botoes.length - 1]); });
    expect(postMock).toHaveBeenLastCalledWith('/api/fttx/operacao', expect.objectContaining({
      comando: 'desautorizar', confirmacao: '2C3D', motivo: 'cancelou',
    }), 30000);
  });

  it('fora agora usa ?abertas=1; backend novo não precisa ler os dias', async () => {
    const abertas = { abertas: true, por: 'pon', grupos: [{ chave: '7/2', eventos: [{ id: 'v1', login: 'velho', pop: 'OURO-PE', caiu_em: '2026-12-01T10:00:00Z', voltou_em: null }] }] };
    respostas({ 'quedas?abertas=1': abertas });
    montar();
    expect(await screen.findByText('PON 7/2')).toBeTruthy();
    expect(getMock).toHaveBeenCalledWith('/api/gestao/rede/quedas?abertas=1');
    expect(getMock.mock.calls.some(([u]) => u.includes('quedas?dia='))).toBe(false);
  });

  it('backend antigo (sem abertas:true): junta hoje e ontem, só as abertas', async () => {
    const ontem = hojeBRT(new Date(Date.now() - 24 * 60 * 60 * 1000));
    const deOntem = { dia: ontem, por: 'pon', grupos: [{ chave: '9/9', eventos: [
      { id: 'o1', login: 'madrugada', pop: 'JME-PE', caiu_em: '2026-12-05T23:50:00Z', voltou_em: null },
      { id: 'o2', login: 'voltou', pop: 'JME-PE', caiu_em: '2026-12-05T22:00:00Z', voltou_em: '2026-12-05T22:10:00Z' },
    ] }] };
    respostas({ [`quedas?dia=${ontem}`]: deOntem });
    montar();
    const cab = (await screen.findByText('PON 9/9')).closest('button');
    expect(cab.textContent).toMatch(/1 cliente · fora há/);
    expect(getMock).toHaveBeenCalledWith(`/api/gestao/rede/quedas?dia=${HOJE}&por=pon`);
    await waitFor(() => expect(within(numero('Fora agora')).getByText('7')).toBeTruthy()); // 6 de hoje + 1 de ontem, sem repetir
  });

  it('foto velha (obsoleto): aviso discreto, nunca "Tudo normal agora"', async () => {
    respostas({ 'quedas?abertas=1': { abertas: true, obsoleto: true, origem: 'espelho_velho', lido_em: '2026-12-06T13:10:00Z', grupos: [] } });
    montar();
    expect(await screen.findByText(/^dados velhos \(de .+\) — a coleta parou$/)).toBeTruthy();
    expect(screen.queryByText('Tudo normal agora')).toBeNull();
    expect(screen.getByText('dados velhos: a coleta parou')).toBeTruthy();
  });

  it('a busca acompanha a URL: Voltar desfaz', async () => {
    respostas();
    montar();
    await screen.findAllByText('Ana Souza');
    const campo = screen.getByLabelText('Buscar cliente ou ONU');
    fireEvent.change(campo, { target: { value: 'ana' } });
    await waitFor(() => expect(urlAtual).toBe('/painel/rede?busca=ana'));
    fireEvent.click(screen.getByRole('button', { name: 'Voltar (teste)' }));
    await waitFor(() => expect(urlAtual).toBe('/painel/rede'));
    expect(campo.value).toBe('');
  });

  it('autorizou: a ONU sai do aviso', async () => {
    respostas();
    postMock.mockImplementation((url) => (url === '/api/fttx/nao-autorizadas'
      ? Promise.resolve({ ok: true, onus: [{ phy_addr: 'AAAA', slot: 0, pon: 1 }, { phy_addr: 'BBBB', slot: 0, pon: 2 }], ms: 1 })
      : Promise.resolve({ ok: true, job: { id: 'j9', estado: 'aceito', comando: 'autorizar', phyAddr: 'AAAA' } })));
    montar('/painel/rede?gaveta=autorizar');
    const linha = (await screen.findByText('AAAA')).closest('tr');
    await waitFor(() => expect(linha.className).toContain('linha-clicavel'));
    fireEvent.click(linha);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Subir esta ONU' })); });
    expect(postMock).toHaveBeenCalledWith('/api/fttx/autorizar', expect.objectContaining({ serial: 'AAAA' }), 30000);
    expect(screen.queryByRole('cell', { name: 'AAAA' })).toBeNull(); // saiu da lista (segue so na operacao)
    expect(screen.getByRole('cell', { name: 'BBBB' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(await screen.findByText('1 ONU esperando autorização')).toBeTruthy();
  });
});
