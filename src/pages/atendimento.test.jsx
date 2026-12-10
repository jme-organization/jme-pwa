import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a), put: vi.fn(), patch: vi.fn() },
  getToken: () => 'tk',
}));
// Sem EventSource no jsdom: o aviso do SSE nao entra nestes testes.
vi.mock('../hooks/useSSEData', () => ({ useAoMudarRecurso: () => {}, aoReconectarSse: () => () => {} }));

let permissoes = null; // null = pode tudo
let eu = { id: 'ana', nome: 'Ana' };
vi.mock('../contexts/AuthContext', () => ({
  usePode: () => (p) => (permissoes === null ? true : permissoes.includes(p)),
  useEu: () => eu,
}));

import { PageAtendimento } from './atendimento';
import { PageAtendimentoConfig } from './atendimentoConfig';
import { esquecerConfigAtendimento } from '../hooks/useAtendimentoEstado';
import { gruposVisiveis, rotuloDaRota } from '../components/Sidebar';
import { DESTINOS } from '../components/cockpit/BuscaRapida';
import { podeVerRota } from '../utils/acesso';
import { temPop } from '../utils/painel';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });

// Dados de mentira: nenhum nome, telefone ou protocolo real.
const CONFIG = {
  ok: true,
  setores: [{ id: 'suporte', nome: 'Suporte', ativo: true }],
  tipos: [{ id: 'sem_conexao', nome: 'Sem conexão', ativo: true, setor_padrao: 'suporte', prioridade_padrao: 'alta' }],
  classificacoes: [], origens: [{ id: 'telefone', nome: 'Telefone', ativo: true }, { id: 'whatsapp', nome: 'WhatsApp', ativo: true }],
  sla: { critica: 4, alta: 24, normal: 48, baixa: 120 }, versoes: {}, prioridades: ['baixa', 'normal', 'alta', 'critica'],
};
const oc = (id, extra = {}) => ({
  id, protocolo: `2026-00000${id.slice(-1)}`, status: 'aberta', em_aberto: true, prioridade: 'normal', tipo: 'sem_conexao', setor: 'suporte',
  contato: { nome: `Cliente Teste ${id}` }, prazo_em: '2099-01-01T00:00:00Z', versao: 1, ...extra,
});

let rotas;
function servir(extra = {}) {
  rotas = {
    '/api/atendimento/config': () => Promise.resolve(CONFIG),
    '/api/atendimento/ocorrencias': () => Promise.resolve({ ok: true, itens: [oc('o1')], proximo: null }),
    ...extra,
  };
  getMock.mockImplementation((url) => {
    const base = url.split('?')[0];
    const r = rotas[base] || Object.entries(rotas).find(([k]) => k.endsWith('*') && base.startsWith(k.slice(0, -1)))?.[1];
    return r ? r(url) : Promise.reject(erroHttp(404));
  });
}
const pedidosDaFila = () => getMock.mock.calls.map(([u]) => u).filter((u) => u.startsWith('/api/atendimento/ocorrencias?'));
const query = (u) => Object.fromEntries(new URL(`http://x${u}`).searchParams);

// `pop` = o seletor do topo (a casca passa pelo Outlet).
const desenhar = (url = '/painel/atendimento', { pop = 'Todos' } = {}) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route element={<Outlet context={{ pop }} />}>
        <Route path="/painel/atendimento" element={<PageAtendimento />} />
        <Route path="/painel/atendimento/config" element={<PageAtendimentoConfig />} />
      </Route>
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  getMock.mockReset(); postMock.mockReset(); esquecerConfigAtendimento(); permissoes = null; eu = { id: 'ana', nome: 'Ana' };
});
afterEach(cleanup);

describe('backend com a fatia desligada', () => {
  it('a tela diz que nao esta ligado (503 ou 404), sem pedir a fila', async () => {
    for (const status of [503, 404]) {
      esquecerConfigAtendimento();
      servir({ '/api/atendimento/config': () => Promise.reject(erroHttp(status, { codigo: 'atendimento_desligado' })) });
      desenhar();
      expect(await screen.findByText('O atendimento novo ainda não está ligado.')).toBeTruthy();
      expect(pedidosDaFila()).toHaveLength(0);
      cleanup();
    }
  });

  it('menu e Ctrl+K so mostram as ocorrencias com o atendimento ligado', () => {
    const rotasMenu = (o) => gruposVisiveis(null, o).flatMap((g) => g.itens.map((i) => i.to));
    expect(rotasMenu({})).not.toContain('/painel/atendimento');
    expect(rotasMenu({})).not.toContain('/painel/atendimento/config');
    expect(rotasMenu({ atendimentoLigado: true })).toContain('/painel/atendimento');
    expect(DESTINOS.find((d) => d.to === '/painel/atendimento').precisaAtendimento).toBe(true);
    expect(rotuloDaRota('/painel/atendimento')).toBe('Ocorrências');
    expect(rotuloDaRota('/painel/atendimento/config')).toBe('Config. do atendimento');
  });

  it('permissao da rota e POP do topo', () => {
    const tecnico = { permissoes: ['ocorrencia.ver'] };
    expect(podeVerRota(tecnico, '/painel/atendimento')).toBe(true);
    expect(podeVerRota(tecnico, '/painel/atendimento/config')).toBe(false);
    expect(podeVerRota({ permissoes: ['clientes.ver'] }, '/painel/atendimento')).toBe(false);
    expect(temPop('/painel/atendimento')).toBe(true);
    expect(temPop('/painel/atendimento/config')).toBe(false);
  });
});

describe('sem permissao', () => {
  it('backend antigo com a porta de permissoes (403 sem permissao nomeada): desligado, nao acesso negado', async () => {
    servir({ '/api/atendimento/config': () => Promise.reject(erroHttp(403, { codigo: 'sem_permissao' })) });
    desenhar();
    expect(await screen.findByText('O atendimento novo ainda não está ligado.')).toBeTruthy();
  });

  it('sem ocorrencia.ver: aviso de acesso negado, nunca tela em branco', async () => {
    permissoes = ['clientes.ver'];
    servir();
    desenhar();
    expect(await screen.findByText('A fila de ocorrências não está no seu acesso.')).toBeTruthy();
    expect(pedidosDaFila()).toHaveLength(0);
  });

  it('403 na config (rota que existe) tambem e acesso negado', async () => {
    servir({ '/api/atendimento/config': () => Promise.reject(erroHttp(403, { codigo: 'precisa_permissao', permissao: 'ocorrencia.ver' })) });
    desenhar();
    expect(await screen.findByText('A fila de ocorrências não está no seu acesso.')).toBeTruthy();
  });

  it('configuracao so com atendimento.configurar', async () => {
    permissoes = ['ocorrencia.ver'];
    servir();
    desenhar('/painel/atendimento/config');
    expect(await screen.findByText('Os cadastros do atendimento não estão no seu acesso.')).toBeTruthy();
  });
});

describe('fila', () => {
  it('lista paginada no servidor: limite, e "Carregar mais" manda o cursor', async () => {
    servir({
      '/api/atendimento/ocorrencias': (u) => Promise.resolve(query(u).cursor
        ? { ok: true, itens: [oc('o3')], proximo: null }
        : { ok: true, itens: [oc('o1'), oc('o2')], proximo: 'o2' }),
    });
    desenhar();
    const tabela = await screen.findByRole('table');
    expect(within(tabela).getAllByRole('row')).toHaveLength(3);
    expect(query(pedidosDaFila()[0])).toEqual({ status: 'em_aberto', limite: '50' });
    fireEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4));
    expect(query(pedidosDaFila()[1])).toMatchObject({ cursor: 'o2' });
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).toBeNull();
  });

  it('filtra por estado (aba) e por responsavel, pela URL', async () => {
    servir();
    desenhar('/painel/atendimento?status=aguardando_cliente&resp=eu');
    await screen.findByRole('table');
    expect(query(pedidosDaFila()[0])).toMatchObject({ status: 'aguardando_cliente', responsavel_id: 'ana' });
    fireEvent.click(screen.getByRole('tab', { name: 'Encerradas' }));
    await waitFor(() => expect(query(pedidosDaFila().at(-1))).toMatchObject({ status: 'encerrada', responsavel_id: 'ana' }));
    fireEvent.change(screen.getByLabelText('Responsável'), { target: { value: '' } });
    await waitFor(() => expect(query(pedidosDaFila().at(-1)).responsavel_id).toBeUndefined());
  });

  it('troca rapida de filtro: a resposta velha que chega depois e descartada', async () => {
    const pendentes = {};
    servir({
      '/api/atendimento/ocorrencias': (u) => new Promise((resolve) => { pendentes[query(u).status || 'todas'] = resolve; }),
    });
    desenhar();
    await waitFor(() => expect(pendentes.em_aberto).toBeTruthy());
    fireEvent.click(await screen.findByRole('tab', { name: 'Canceladas' }));
    await waitFor(() => expect(pendentes.cancelada).toBeTruthy());
    pendentes.cancelada({ ok: true, itens: [oc('o9', { status: 'cancelada', em_aberto: false, contato: { nome: 'Da aba nova' } })], proximo: null });
    expect(await screen.findAllByText('Da aba nova')).toBeTruthy();
    pendentes.em_aberto({ ok: true, itens: [oc('o1', { contato: { nome: 'Da aba velha' } })], proximo: null });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryAllByText('Da aba velha')).toHaveLength(0);
  });

  it('POP do topo vai como o seletor diz (JME); a ocorrencia mostra o nome do SGP (JME-PE)', async () => {
    servir({
      '/api/atendimento/ocorrencias': () => Promise.resolve({ ok: true, itens: [oc('o1', { pop_id: '7', pop: 'JME-PE' })], proximo: null }),
      '/api/atendimento/ocorrencias/*': () => Promise.resolve({ ok: true, ocorrencia: oc('o1', { pop_id: '7', pop: 'JME-PE' }), eventos: [] }),
    });
    desenhar('/painel/atendimento?oc=o1', { pop: 'JME' });
    const gaveta = await screen.findByRole('dialog', { name: 'Ocorrência 2026-000001' });
    expect(query(pedidosDaFila()[0])).toMatchObject({ pop: 'JME' });
    expect(within(gaveta).getByText('JME-PE')).toBeTruthy();
  });

  it('fila vazia: estado vazio do DESIGN.md', async () => {
    servir({ '/api/atendimento/ocorrencias': () => Promise.resolve({ ok: true, itens: [], proximo: null }) });
    desenhar();
    expect(await screen.findByText('Nada em aberto.')).toBeTruthy();
  });

  it('API fora: aviso de erro com "Tentar de novo" que refaz a leitura', async () => {
    let falhar = true;
    servir({ '/api/atendimento/ocorrencias': () => (falhar ? Promise.reject(new Error('Falha de rede')) : Promise.resolve({ ok: true, itens: [oc('o1')], proximo: null })) });
    desenhar();
    expect(await screen.findByText(/Não consegui ler a fila/)).toBeTruthy();
    falhar = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('table')).toBeTruthy();
  });

  it('config fora (500): erro com "Tentar de novo"', async () => {
    let falhar = true;
    servir({ '/api/atendimento/config': () => (falhar ? Promise.reject(erroHttp(500)) : Promise.resolve(CONFIG)) });
    desenhar();
    expect(await screen.findByText('Não consegui falar com o atendimento agora.')).toBeTruthy();
    falhar = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('table')).toBeTruthy();
  });
});

describe('configuracao', () => {
  it('trocar de aba com rascunho pergunta antes; salvar faz a config ser relida', async () => {
    servir();
    const confirmar = vi.spyOn(window, 'confirm');
    desenhar('/painel/atendimento/config');
    fireEvent.change(await screen.findByLabelText('Nome'), { target: { value: 'Suporte técnico' } });
    confirmar.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole('tab', { name: 'Tipos' }));
    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Nome').value).toBe('Suporte técnico');
    confirmar.mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole('tab', { name: 'Tipos' }));
    expect(await screen.findByLabelText('Setor padrão')).toBeTruthy();
    confirmar.mockRestore();
  });
});

describe('gaveta e abrir', () => {
  it('?oc= abre a gaveta com a linha do tempo', async () => {
    servir({
      '/api/atendimento/ocorrencias/*': () => Promise.resolve({
        ok: true, ocorrencia: oc('o1', { descricao: 'Sem internet desde ontem' }),
        eventos: [{ id: 'e1', tipo: 'aberta', por: { nome: 'Ana' }, em: '2026-12-10T12:00:00Z' }],
      }),
    });
    desenhar('/painel/atendimento?oc=o1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ocorrência 2026-000001' });
    expect(within(gaveta).getByText('Sem internet desde ontem')).toBeTruthy();
    expect(within(gaveta).getByText('Abriu a ocorrência')).toBeTruthy();
  });

  it('acoes da gaveta mandam a versao; 409 relê e avisa; erro comum aparece na gaveta', async () => {
    let versao = 3;
    servir({
      '/api/atendimento/ocorrencias/*': () => Promise.resolve({ ok: true, ocorrencia: oc('o1', { versao }), eventos: [] }),
    });
    desenhar('/painel/atendimento?oc=o1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ocorrência 2026-000001' });

    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'versao' }));
    versao = 4;
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Atender' }));
    expect(await within(gaveta).findByText(/Alguém mudou esta ocorrência agora/)).toBeTruthy();
    expect(postMock.mock.calls[0]).toEqual(['/api/atendimento/ocorrencias/o1/status', { versao: 3, status: 'em_atendimento' }, 20000]);

    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'responsavel_sem_acesso' }));
    await waitFor(() => expect(within(gaveta).getByRole('button', { name: 'Assumir' }).disabled).toBe(false));
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Assumir' }));
    expect(await within(gaveta).findByText('Essa pessoa não gerencia ocorrências ou não vê o POP desta.')).toBeTruthy();
    expect(postMock.mock.calls[1]).toEqual(['/api/atendimento/ocorrencias/o1/responsavel', { versao: 4, responsavel_id: 'ana' }, 20000]);
  });

  it('encerrar pede a solucao numa folha; sem gerenciar, nao ha acoes', async () => {
    servir({ '/api/atendimento/ocorrencias/*': () => Promise.resolve({ ok: true, ocorrencia: oc('o1'), eventos: [] }) });
    postMock.mockResolvedValue({ ok: true, ocorrencia: oc('o1', { status: 'encerrada', em_aberto: false, versao: 2 }) });
    desenhar('/painel/atendimento?oc=o1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ocorrência 2026-000001' });
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Encerrar' }));
    const folha = await screen.findByRole('dialog', { name: 'Encerrar ocorrência' });
    const confirmar = within(folha).getByRole('button', { name: 'Encerrar' });
    expect(confirmar.disabled).toBe(true);
    fireEvent.change(within(folha).getByLabelText('Solução'), { target: { value: 'Conector trocado' } });
    fireEvent.click(confirmar);
    await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/atendimento/ocorrencias/o1/status', { versao: 1, status: 'encerrada', solucao: 'Conector trocado' }, 20000));
    cleanup();

    permissoes = ['ocorrencia.ver'];
    desenhar('/painel/atendimento?oc=o1');
    const soLeitura = await screen.findByRole('dialog', { name: 'Ocorrência 2026-000001' });
    expect(within(soLeitura).queryByRole('button', { name: 'Atender' })).toBeNull();
    expect(within(soLeitura).queryByLabelText('Comentário')).toBeNull();
  });

  it('abrir pela fila sem cliente: manda contato e mostra o protocolo', async () => {
    servir();
    postMock.mockResolvedValue({ ok: true, repetido: false, ocorrencia: oc('o7', { protocolo: '2026-000007', prioridade: 'alta' }) });
    desenhar();
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir ocorrência' }));
    const folha = await screen.findByRole('dialog', { name: 'Abrir ocorrência' });
    fireEvent.click(within(folha).getByRole('button', { name: 'Abrir ocorrência' }));
    expect(await within(folha).findByText('Escolha o tipo.')).toBeTruthy();
    expect(postMock).not.toHaveBeenCalled();
    fireEvent.change(within(folha).getByLabelText('Tipo'), { target: { value: 'sem_conexao' } });
    fireEvent.change(within(folha).getByLabelText('O que o cliente relatou'), { target: { value: 'Sem sinal' } });
    fireEvent.change(within(folha).getByLabelText(/^Nome/), { target: { value: 'Contato Teste' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Abrir ocorrência' }));
    expect(await screen.findByTestId('protocolo')).toHaveProperty('textContent', '2026-000007');
    const [url, corpo] = postMock.mock.calls[0];
    expect(url).toBe('/api/atendimento/ocorrencias');
    expect(corpo).toMatchObject({ tipo: 'sem_conexao', descricao: 'Sem sinal', contato: { nome: 'Contato Teste', telefone: null } });
    expect(corpo.chave).toMatch(/^oc-/);
  });
});
