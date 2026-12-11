// Fatia E2 (issue #9): telas de OS. Um bloco por cenario Gherkin da issue, mais
// o que o contrato do backend pede (GPS opcional, sobreposicao, rotas).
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
vi.mock('../hooks/useSSEData', () => ({ useAoMudarRecurso: () => {}, aoReconectarSse: () => () => {} }));

let permissoes = null; // null = pode tudo
let eu = { id: 'tec1', nome: 'Tito' };
vi.mock('../contexts/AuthContext', () => ({
  usePode: () => (p) => (permissoes === null ? true : permissoes.includes(p)),
  useEu: () => eu,
}));

import { PageOs } from './os';
import { PageMinhasOs } from './minhasOs';
import { PageAtendimento } from './atendimento';
import { esquecerEstadoOs } from '../hooks/useOsEstado';
import { esquecerConfigAtendimento } from '../hooks/useAtendimentoEstado';
import { gruposVisiveis, rotuloDaRota } from '../components/Sidebar';
import { DESTINOS } from '../components/cockpit/BuscaRapida';
import { podeVerRota } from '../utils/acesso';
import { temPop } from '../utils/painel';
import { hojeBrt } from '../utils/os';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });
const HOJE = hojeBrt();

// Dados de mentira: nenhum nome, telefone ou endereco real.
const umaOs = (id, extra = {}) => ({
  id, numero: `OS-2026-00000${id.slice(-1)}`, status: 'agendada', em_aberto: true, prioridade: 'normal', motivo: 'reparo',
  cliente_nome: `Cliente Teste ${id}`, contrato_id: '900', ocorrencia_id: 'o1', protocolo: '2026-000001',
  endereco: { logradouro: 'Rua Exemplo', numero: '10', bairro: 'Centro', cidade: 'Cidade', uf: 'PE' },
  contato: { nome: 'Contato Teste', telefone: '81900000000' },
  tecnico_id: 'tec1', tecnico_nome: 'Tito', auxiliares: [], auxiliares_nomes: [], equipe: ['tec1'],
  agenda: { data: HOJE, janela: 'manha', hora: null }, agenda_data: HOJE, versao: 3, ...extra,
});
const CONFIG_ATD = {
  ok: true, setores: [{ id: 'suporte', nome: 'Suporte', ativo: true }],
  tipos: [{ id: 'sem_conexao', nome: 'Sem conexão', ativo: true, setor_padrao: 'suporte', prioridade_padrao: 'alta' }],
  classificacoes: [], origens: [], sla: {}, versoes: {}, prioridades: [],
};

let rotas;
function servir(extra = {}) {
  rotas = {
    '/api/atendimento/os': () => Promise.resolve({ ok: true, itens: [umaOs('s1')], proximo: null }),
    '/api/atendimento/os/minhas': () => Promise.resolve({ ok: true, hoje: HOJE, itens: [], cortado: false }),
    '/api/atendimento/os/s1': () => Promise.resolve({ ok: true, os: umaOs('s1'), eventos: [{ id: 'e1', tipo: 'criada', por: { nome: 'Ana' }, em: '2026-12-10T12:00:00Z' }] }),
    ...extra,
  };
  getMock.mockImplementation((url) => {
    const base = url.split('?')[0];
    const r = rotas[base];
    return r ? r(url) : Promise.reject(erroHttp(404));
  });
}

const desenhar = (url) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route element={<Outlet context={{ pop: 'Todos' }} />}>
        <Route path="/painel/os" element={<PageOs />} />
        <Route path="/painel/minhas-os" element={<PageMinhasOs />} />
        <Route path="/painel/atendimento" element={<PageAtendimento />} />
      </Route>
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  getMock.mockReset(); postMock.mockReset(); esquecerEstadoOs(); esquecerConfigAtendimento();
  permissoes = null; eu = { id: 'tec1', nome: 'Tito' };
  try { localStorage.clear(); } catch { /* sem storage */ }
});
afterEach(cleanup);

describe('Cenário: OS desligada', () => {
  const desligada = () => Promise.reject(erroHttp(404, { codigo: 'os_desligada' }));

  it('a lista e a Minhas OS dizem que nao esta ligado, sem pedir mais nada', async () => {
    servir({ '/api/atendimento/os': desligada, '/api/atendimento/os/minhas': desligada });
    desenhar('/painel/os');
    expect(await screen.findByText('As ordens de serviço ainda não estão ligadas.')).toBeTruthy();
    expect(screen.getByText('As ocorrências seguem funcionando normalmente.')).toBeTruthy();
    cleanup();
    esquecerEstadoOs();
    permissoes = ['os.executar'];
    desenhar('/painel/minhas-os');
    expect(await screen.findByText('As ordens de serviço ainda não estão ligadas.')).toBeTruthy();
    expect(getMock.mock.calls.filter(([u]) => u === '/api/atendimento/os/minhas')).toHaveLength(1); // so a sonda
  });

  it('menu e Ctrl+K escondem as OS; as ocorrencias continuam', () => {
    const rotasMenu = (o) => gruposVisiveis(null, o).flatMap((g) => g.itens.map((i) => i.to));
    expect(rotasMenu({ atendimentoLigado: true })).toContain('/painel/atendimento');
    expect(rotasMenu({ atendimentoLigado: true })).not.toContain('/painel/os');
    expect(rotasMenu({ atendimentoLigado: true })).not.toContain('/painel/minhas-os');
    expect(rotasMenu({ atendimentoLigado: true, osLigado: true })).toEqual(expect.arrayContaining(['/painel/os', '/painel/minhas-os']));
    expect(DESTINOS.find((d) => d.to === '/painel/os').precisaOs).toBe(true);
    expect(rotuloDaRota('/painel/minhas-os')).toBe('Minhas OS');
  });

  it('a gaveta da ocorrencia funciona e nao mostra o bloco de OS', async () => {
    const oc = { id: 'o1', protocolo: '2026-000001', status: 'aberta', em_aberto: true, prioridade: 'normal', tipo: 'sem_conexao', setor: 'suporte', contrato_id: '900', os_ids: ['s1'], contato: { nome: 'Cliente Teste' }, prazo_em: '2099-01-01T00:00:00Z', versao: 1, descricao: 'Sem internet' };
    servir({
      '/api/atendimento/os': desligada,
      '/api/atendimento/config': () => Promise.resolve(CONFIG_ATD),
      '/api/atendimento/ocorrencias': () => Promise.resolve({ ok: true, itens: [oc], proximo: null }),
      '/api/atendimento/ocorrencias/o1': () => Promise.resolve({ ok: true, ocorrencia: oc, eventos: [] }),
    });
    desenhar('/painel/atendimento?oc=o1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ocorrência 2026-000001' });
    expect(await within(gaveta).findByText('Sem internet')).toBeTruthy();
    await waitFor(() => expect(getMock.mock.calls.some(([u]) => u === '/api/atendimento/os?limite=1')).toBe(true));
    await Promise.resolve();
    expect(within(gaveta).queryByText('Ordens de serviço')).toBeNull();
    expect(within(gaveta).queryByRole('button', { name: 'Gerar OS' })).toBeNull();
  });

  it('com as OS ligadas, a gaveta da ocorrencia mostra as OS dela e o "Gerar OS"', async () => {
    const oc = { id: 'o1', protocolo: '2026-000001', status: 'aberta', em_aberto: true, prioridade: 'normal', tipo: 'sem_conexao', setor: 'suporte', contrato_id: '900', os_ids: ['s1'], contato: { nome: 'Cliente Teste' }, prazo_em: '2099-01-01T00:00:00Z', versao: 1 };
    servir({
      '/api/atendimento/config': () => Promise.resolve(CONFIG_ATD),
      '/api/atendimento/ocorrencias': () => Promise.resolve({ ok: true, itens: [oc], proximo: null }),
      '/api/atendimento/ocorrencias/o1': () => Promise.resolve({ ok: true, ocorrencia: oc, eventos: [] }),
    });
    postMock.mockResolvedValue({ ok: true, repetido: false, os: umaOs('s2', { numero: 'OS-2026-000002' }), sobreposicao: [{ usuario_id: 'tec1', data: HOJE, faixa: 'manha', total: 2, os: [], ocultas: 2 }] });
    desenhar('/painel/atendimento?oc=o1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ocorrência 2026-000001' });
    expect(await within(gaveta).findByText('OS-2026-000001 · Reparo')).toBeTruthy();
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Gerar OS' }));
    const folha = await screen.findByRole('dialog', { name: 'Gerar OS' });
    fireEvent.click(within(folha).getByRole('button', { name: 'Gerar OS' }));
    expect(within(folha).getByText('Escolha o motivo da visita.')).toBeTruthy();
    fireEvent.change(within(folha).getByLabelText('Motivo'), { target: { value: 'reparo' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Gerar OS' }));
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    const [url, corpo] = postMock.mock.calls[0];
    expect(url).toBe('/api/atendimento/ocorrencias/o1/os');
    expect(corpo).toMatchObject({ motivo: 'reparo' });
    expect(corpo.chave).toMatch(/^os-/);
    expect(await within(gaveta).findByText(/OS-2026-000002 gerada/)).toBeTruthy();
    expect(within(gaveta).getByText(/Tito já tem 2 OS em .* de manhã: 2 de outro POP\./)).toBeTruthy();
  });
});

describe('Cenário: Técnico no celular', () => {
  it('duas OS hoje, em ordem de horario, com botoes grandes de a caminho e check-in', async () => {
    permissoes = ['os.executar'];
    servir({
      '/api/atendimento/os/minhas': () => Promise.resolve({
        ok: true, hoje: HOJE, cortado: false,
        // O servidor ja manda ordenado; a tela nao depende disso.
        itens: [
          umaOs('s2', { cliente_nome: 'Cliente da Tarde', agenda: { data: HOJE, janela: 'tarde' } }),
          umaOs('s1', { cliente_nome: 'Cliente da Manhã', agenda: { data: HOJE, janela: 'horario', hora: '09:00' } }),
        ],
      }),
    });
    desenhar('/painel/minhas-os');
    const lista = await screen.findByRole('list', { name: 'Minhas OS, na ordem do trabalho' });
    const cartoes = within(lista).getAllByRole('listitem').filter((li) => li.parentElement === lista);
    expect(cartoes).toHaveLength(2);
    expect(within(cartoes[0]).getByText('Cliente da Manhã')).toBeTruthy();
    expect(within(cartoes[0]).getByText('Hoje, às 09:00')).toBeTruthy();
    expect(within(cartoes[1]).getByText('Cliente da Tarde')).toBeTruthy();
    for (const c of cartoes) {
      const caminho = within(c).getByRole('button', { name: 'A caminho' });
      const checkin = within(c).getByRole('button', { name: 'Cheguei (check-in)' });
      expect(caminho.className).toMatch(/\bed-btn\b/); // 48px (.ed-btn), largura cheia no celular (.ed-pe)
      expect(checkin.className).toMatch(/\bed-btn\b/);
      expect(caminho.parentElement.className).toBe('ed-pe');
      expect(within(c).getByRole('link', { name: /Abrir no mapa/ }).getAttribute('href')).toMatch(/^https:\/\/www\.google\.com\/maps\/search\//);
      expect(within(c).getByRole('link', { name: /Ligar/ }).getAttribute('href')).toBe('tel:+5581900000000');
    }
    expect(screen.getByText(/2 visitas/)).toBeTruthy();
  });

  it('a caminho manda a versao; check-in com GPS negado segue sem localizacao', async () => {
    permissoes = ['os.executar'];
    servir({ '/api/atendimento/os/minhas': () => Promise.resolve({ ok: true, hoje: HOJE, cortado: false, itens: [umaOs('s1')] }) });
    const original = navigator.geolocation;
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: (_ok, erro) => erro({ code: 1 }) } });
    postMock.mockImplementation((url, corpo) => Promise.resolve({ ok: true, os: umaOs('s1', { status: url.endsWith('a-caminho') ? 'a_caminho' : 'em_execucao', versao: corpo.versao + 1 }) }));
    try {
      desenhar('/painel/minhas-os');
      fireEvent.click(await screen.findByRole('button', { name: 'A caminho' }));
      await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/atendimento/os/s1/a-caminho', { versao: 3 }, 20000));
      fireEvent.click(await screen.findByRole('button', { name: 'Cheguei (check-in)' }));
      await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
      expect(postMock.mock.calls[1]).toEqual(['/api/atendimento/os/s1/checkin', { versao: 4, motivo_sem_gps: 'localização negada' }, 20000]);
      expect(await screen.findByRole('button', { name: 'Concluir' })).toBeTruthy();
    } finally {
      Object.defineProperty(navigator, 'geolocation', { configurable: true, value: original });
    }
  });

  it('sem os.executar: acesso negado, nunca tela em branco', async () => {
    permissoes = ['os.ver'];
    servir();
    desenhar('/painel/minhas-os');
    expect(await screen.findByText('A Minhas OS é de quem executa ordens de serviço.')).toBeTruthy();
  });
});

describe('Cenário: Conflito de versão', () => {
  it('outra pessoa mudou a OS: o tecnico ve o aviso e a versao nova, sem perder o texto', async () => {
    permissoes = ['os.executar'];
    servir({ '/api/atendimento/os/minhas': () => Promise.resolve({ ok: true, hoje: HOJE, cortado: false, itens: [umaOs('s1', { status: 'em_execucao', versao: 4 })] }) });
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'versao', atual: umaOs('s1', { status: 'em_execucao', versao: 5 }) }));
    postMock.mockResolvedValueOnce({ ok: true, os: umaOs('s1', { status: 'concluida', em_aberto: false, versao: 6 }), ocorrencia: { id: 'o1', os_em_aberto: 0, sugerir_encerrar: true } });
    desenhar('/painel/minhas-os');
    fireEvent.click(await screen.findByRole('button', { name: 'Concluir' }));
    const folha = await screen.findByRole('dialog', { name: 'Concluir OS-2026-000001' });
    fireEvent.change(within(folha).getByLabelText('Serviço prestado'), { target: { value: 'Troquei o conector da CTO' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir OS' }));
    expect(await within(folha).findByText(/A OS mudou enquanto você escrevia: agora está "Em execução" \(versão 5\)\. Seu texto continua aqui/)).toBeTruthy();
    expect(within(folha).getByLabelText('Serviço prestado').value).toBe('Troquei o conector da CTO');
    expect(postMock.mock.calls[0][1]).toMatchObject({ versao: 4, servico_prestado: 'Troquei o conector da CTO' });
    // Segundo toque: vai com a versao nova.
    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir OS' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
    expect(postMock.mock.calls[1][1]).toMatchObject({ versao: 5, servico_prestado: 'Troquei o conector da CTO' });
    expect(await screen.findByText(/Era a última OS da ocorrência/)).toBeTruthy();
    expect(screen.getByText(/avise o escritório para encerrar/)).toBeTruthy(); // sem ocorrencia.gerenciar
  });

  it('o texto do concluir fica no aparelho ate gravar', async () => {
    permissoes = ['os.executar'];
    servir({ '/api/atendimento/os/minhas': () => Promise.resolve({ ok: true, hoje: HOJE, cortado: false, itens: [umaOs('s1', { status: 'em_execucao' })] }) });
    desenhar('/painel/minhas-os');
    fireEvent.click(await screen.findByRole('button', { name: 'Concluir' }));
    let folha = await screen.findByRole('dialog', { name: 'Concluir OS-2026-000001' });
    fireEvent.change(within(folha).getByLabelText('Serviço prestado'), { target: { value: 'Rascunho do campo' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Voltar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    folha = await screen.findByRole('dialog', { name: 'Concluir OS-2026-000001' });
    expect(within(folha).getByLabelText('Serviço prestado').value).toBe('Rascunho do campo');
  });
});

describe('Cenário: Aviso ao cliente', () => {
  it('OS agendada: o despachante ve so os modelos permitidos e a previa antes de enviar', async () => {
    eu = { id: 'ana', nome: 'Ana' };
    permissoes = ['os.ver', 'os.despachar'];
    servir({
      '/api/atendimento/os/s1/aviso': (url) => {
        const modelo = new URL(`http://x${url}`).searchParams.get('modelo');
        const textos = { agendada: 'Olá, Cliente! Sua visita técnica está agendada para hoje.', livre: 'Olá, Cliente! ' };
        return Promise.resolve({ ok: true, modelo, texto: textos[modelo], telefone: '81900000000', modelos: ['agendada', 'livre'] });
      },
    });
    postMock.mockResolvedValue({ ok: true, repetido: false, evento: { id: 'a1' } });
    desenhar('/painel/os?os=s1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ordem de serviço OS-2026-000001' });
    fireEvent.click(await within(gaveta).findByRole('button', { name: 'Avisar cliente' }));
    const folha = await screen.findByRole('dialog', { name: 'Avisar cliente' });
    const texto = await within(folha).findByLabelText('Texto (prévia)');
    expect(texto.value).toBe('Olá, Cliente! Sua visita técnica está agendada para hoje.');
    const modelos = within(folha).getAllByRole('radio').map((r) => r.textContent);
    expect(modelos).toEqual(['Visita agendada', 'Texto livre']);
    expect(within(folha).queryByText('Técnico a caminho')).toBeNull();
    expect(within(folha).getByText('81900000000')).toBeTruthy();
    expect(postMock).not.toHaveBeenCalled(); // nada sai sem o toque
    fireEvent.change(texto, { target: { value: 'Olá, Cliente! Visita hoje de manhã.' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Enviar aviso' }));
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    const [url, corpo] = postMock.mock.calls[0];
    expect(url).toBe('/api/atendimento/os/s1/avisar');
    expect(corpo).toMatchObject({ modelo: 'agendada', texto: 'Olá, Cliente! Visita hoje de manhã.' });
    expect(typeof corpo.chave).toBe('string');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Avisar cliente' })).toBeNull());
  });

  it('falha no envio: a mesma chave tenta de novo; teto por hora vira aviso', async () => {
    eu = { id: 'ana', nome: 'Ana' };
    permissoes = ['os.ver', 'os.despachar'];
    servir({ '/api/atendimento/os/s1/aviso': () => Promise.resolve({ ok: true, modelo: 'agendada', texto: 'Olá!', telefone: '81900000000', modelos: ['agendada'] }) });
    postMock.mockRejectedValueOnce(erroHttp(502, { codigo: 'aviso_nao_enviado' }));
    postMock.mockRejectedValueOnce(erroHttp(429, { codigo: 'avisos_demais' }));
    desenhar('/painel/os?os=s1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ordem de serviço OS-2026-000001' });
    fireEvent.click(await within(gaveta).findByRole('button', { name: 'Avisar cliente' }));
    const folha = await screen.findByRole('dialog', { name: 'Avisar cliente' });
    expect(await within(folha).findByText(/o único que vale para esta OS agora/)).toBeTruthy();
    await within(folha).findByLabelText('Texto (prévia)');
    fireEvent.click(within(folha).getByRole('button', { name: 'Enviar aviso' }));
    expect(await within(folha).findByText(/O aviso não saiu/)).toBeTruthy();
    fireEvent.click(within(folha).getByRole('button', { name: 'Enviar aviso' }));
    expect(await within(folha).findByText(/5 avisos nesta OS/)).toBeTruthy();
    expect(postMock.mock.calls[0][1].chave).toBe(postMock.mock.calls[1][1].chave);
  });
});

describe('Despacho e lista', () => {
  it('lista: tabela com numero, cliente e agenda; filtros vao para a consulta', async () => {
    eu = { id: 'ana', nome: 'Ana' };
    permissoes = ['os.ver'];
    servir({ '/api/atendimento/os': () => Promise.resolve({ ok: true, itens: [umaOs('s1', { atrasada: true })], proximo: null }) });
    desenhar('/painel/os?motivo=reparo');
    expect((await screen.findAllByText('Cliente Teste s1')).length).toBeGreaterThan(0);
    const linha = screen.getByRole('row', { name: /Abrir OS-2026-000001/ });
    expect(linha.className).toMatch(/cli-st--cancelado/);
    expect(within(linha).getByText(/Atrasada/)).toBeTruthy();
    const pedidos = getMock.mock.calls.map(([u]) => u).filter((u) => u.startsWith('/api/atendimento/os?') && !u.endsWith('limite=1'));
    expect(pedidos.at(-1)).toBe('/api/atendimento/os?status=em_aberto&motivo=reparo&limite=50');
  });

  it('agenda: 7 dias a partir de hoje, por tecnico', async () => {
    eu = { id: 'ana', nome: 'Ana' };
    permissoes = ['os.ver'];
    servir();
    desenhar('/painel/os?visao=agenda');
    expect(await screen.findByText('Tito · 1 OS')).toBeTruthy();
    expect(screen.getAllByText('Livre')).toHaveLength(6);
    const pedido = getMock.mock.calls.map(([u]) => u).find((u) => u.includes('de='));
    expect(pedido).toContain(`de=${HOJE}`);
  });

  it('reagendar mostra a sobreposicao; 409 de versao deixa a folha aberta com a escolha', async () => {
    eu = { id: 'ana', nome: 'Ana' };
    permissoes = ['os.ver', 'os.despachar'];
    servir();
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'versao', atual: umaOs('s1', { versao: 4 }) }));
    postMock.mockResolvedValueOnce({ ok: true, os: umaOs('s1', { versao: 5 }), sobreposicao: [{ usuario_id: 'tec1', data: HOJE, faixa: 'tarde', total: 1, os: [{ id: 's9', numero: 'OS-2026-000009' }], ocultas: 0 }] });
    desenhar('/painel/os?os=s1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ordem de serviço OS-2026-000001' });
    fireEvent.click(await within(gaveta).findByRole('button', { name: 'Reagendar' }));
    const folha = await screen.findByRole('dialog', { name: 'Reagendar visita' });
    fireEvent.click(within(folha).getByRole('radio', { name: 'Tarde' }));
    fireEvent.click(within(folha).getByRole('button', { name: 'Reagendar' }));
    expect(await within(folha).findByText(/versão 4/)).toBeTruthy();
    expect(within(folha).getByRole('radio', { name: 'Tarde' }).getAttribute('aria-checked')).toBe('true');
    expect(postMock.mock.calls[0][1]).toMatchObject({ versao: 3, janela: 'tarde' });
    expect(postMock.mock.calls[0][1].tecnico_id).toBeUndefined(); // manter a equipe
    fireEvent.click(within(folha).getByRole('button', { name: 'Reagendar' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
    expect(postMock.mock.calls[1][1]).toMatchObject({ versao: 4 });
    expect(await within(gaveta).findByText('Tito já tem 1 OS em ' + `${HOJE.slice(8, 10)}/${HOJE.slice(5, 7)}` + ' à tarde: OS-2026-000009.')).toBeTruthy();
  });

  it('permissao das rotas e POP do topo', () => {
    expect(podeVerRota({ permissoes: ['os.ver'] }, '/painel/os')).toBe(true);
    expect(podeVerRota({ permissoes: ['os.executar'] }, '/painel/os')).toBe(false);
    expect(podeVerRota({ permissoes: ['os.executar'] }, '/painel/minhas-os')).toBe(true);
    expect(temPop('/painel/os')).toBe(true);
    expect(temPop('/painel/minhas-os')).toBe(false);
  });
});

describe('Revisao: equipe, chave, conflitos e sonda', () => {
  it('despacho le os tecnicos do POP da OS na rota nova; auxiliar gravado fora da lista aparece e sai', async () => {
    eu = { id: 'ana', nome: 'Ana' };
    permissoes = ['os.ver', 'os.despachar'];
    servir({
      '/api/atendimento/os/s1': () => Promise.resolve({ ok: true, os: umaOs('s1', { pop_id: 'p1', pop: 'JME', auxiliares: ['velho'], auxiliares_nomes: ['Auxiliar Antigo'], equipe: ['tec1', 'velho'] }), eventos: [] }),
      '/api/atendimento/os/tecnicos': () => Promise.resolve({ ok: true, tecnicos: [{ id: 'tec1', nome: 'Tito', papel: 'tecnico_campo' }, { id: 'tec2', nome: 'Bia', papel: 'tecnico_campo' }] }),
    });
    postMock.mockResolvedValue({ ok: true, os: umaOs('s1', { versao: 4 }), sobreposicao: [] });
    desenhar('/painel/os?os=s1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ordem de serviço OS-2026-000001' });
    fireEvent.click(await within(gaveta).findByRole('button', { name: 'Trocar equipe' }));
    const folha = await screen.findByRole('dialog', { name: 'Trocar a equipe' });
    await within(folha).findByRole('option', { name: 'Bia' });
    expect(getMock.mock.calls.map(([u]) => u)).toContain('/api/atendimento/os/tecnicos?pop=p1');
    expect(getMock.mock.calls.some(([u]) => u.startsWith('/api/usuarios'))).toBe(false);
    const velho = within(folha).getByRole('checkbox', { name: 'Auxiliar Antigo (fora da lista)' });
    expect(velho.checked).toBe(true);
    fireEvent.click(velho);
    fireEvent.click(within(folha).getByRole('button', { name: 'Salvar equipe' }));
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    expect(postMock.mock.calls[0]).toEqual(['/api/atendimento/os/s1/atribuir', { versao: 3, tecnico_id: 'tec1', auxiliares: [] }, 20000]);
  });

  it('backend sem /os/tecnicos (404): usa os tecnicos das OS carregadas', async () => {
    eu = { id: 'ana', nome: 'Ana' };
    permissoes = ['os.ver', 'os.despachar'];
    servir({ '/api/atendimento/os/s1': () => Promise.resolve({ ok: true, os: umaOs('s1', { tecnico_id: null, tecnico_nome: null, equipe: [], status: 'aberta', agenda: null }), eventos: [] }) });
    desenhar('/painel/os?os=s1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ordem de serviço OS-2026-000001' });
    fireEvent.click(await within(gaveta).findByRole('button', { name: 'Trocar equipe' }));
    const folha = await screen.findByRole('dialog', { name: 'Trocar a equipe' });
    expect(await within(folha).findByRole('option', { name: 'Tito' })).toBeTruthy(); // veio da lista de OS
  });

  it('409 que deixa a OS sem botao: a folha continua aberta com o texto e o aviso', async () => {
    permissoes = ['os.executar'];
    servir({ '/api/atendimento/os/minhas': () => Promise.resolve({ ok: true, hoje: HOJE, cortado: false, itens: [umaOs('s1', { status: 'em_execucao', versao: 4 })] }) });
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'versao', atual: umaOs('s1', { status: 'cancelada', em_aberto: false, versao: 5 }) }));
    desenhar('/painel/minhas-os');
    fireEvent.click(await screen.findByRole('button', { name: 'Concluir' }));
    const folha = await screen.findByRole('dialog', { name: 'Concluir OS-2026-000001' });
    fireEvent.change(within(folha).getByLabelText('Serviço prestado'), { target: { value: 'Texto que não pode sumir' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir OS' }));
    expect(await within(folha).findByText(/"Cancelada" \(versão 5\), e isto não vale mais/)).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Concluir OS-2026-000001' })).toBeTruthy();
    expect(within(folha).getByLabelText('Serviço prestado').value).toBe('Texto que não pode sumir');
    expect(within(folha).getByRole('button', { name: 'Concluir OS' }).disabled).toBe(true);
  });

  it('409 com a OS ja concluida = gravou: a folha fecha e o cartao fica ate dispensar', async () => {
    permissoes = ['os.executar'];
    servir({ '/api/atendimento/os/minhas': () => Promise.resolve({ ok: true, hoje: HOJE, cortado: false, itens: [umaOs('s1', { status: 'em_execucao', versao: 4 })] }) });
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'versao', atual: umaOs('s1', { status: 'concluida', em_aberto: false, versao: 5 }) }));
    desenhar('/painel/minhas-os');
    fireEvent.click(await screen.findByRole('button', { name: 'Concluir' }));
    const folha = await screen.findByRole('dialog', { name: 'Concluir OS-2026-000001' });
    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir OS' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Concluir OS-2026-000001' })).toBeNull());
    expect(screen.getByText('Concluída')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tirar da lista' }));
    expect(await screen.findByText('Nenhuma OS para você hoje.')).toBeTruthy();
  });

  it('Gerar OS: a chave vale ate o sucesso, mesmo mudando campo; chave_reusada oferece "Nova OS"', async () => {
    const oc = { id: 'o1', protocolo: '2026-000001', status: 'aberta', em_aberto: true, prioridade: 'normal', tipo: 'sem_conexao', setor: 'suporte', contrato_id: '900', os_ids: [], contato: { nome: 'Cliente Teste' }, prazo_em: '2099-01-01T00:00:00Z', versao: 1 };
    servir({
      '/api/atendimento/config': () => Promise.resolve(CONFIG_ATD),
      '/api/atendimento/ocorrencias': () => Promise.resolve({ ok: true, itens: [oc], proximo: null }),
      '/api/atendimento/ocorrencias/o1': () => Promise.resolve({ ok: true, ocorrencia: oc, eventos: [] }),
      '/api/atendimento/os/tecnicos': () => Promise.resolve({ ok: true, tecnicos: [] }),
    });
    postMock.mockRejectedValueOnce(new Error('O servidor demorou demais para responder.'));
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'chave_reusada' }));
    postMock.mockResolvedValueOnce({ ok: true, repetido: false, os: umaOs('s2'), sobreposicao: [] });
    desenhar('/painel/atendimento?oc=o1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ocorrência 2026-000001' });
    fireEvent.click(await within(gaveta).findByRole('button', { name: 'Gerar OS' }));
    let folha = await screen.findByRole('dialog', { name: 'Gerar OS' });
    fireEvent.change(within(folha).getByLabelText('Motivo'), { target: { value: 'reparo' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Gerar OS' }));
    await within(folha).findByText(/demorou demais/);
    fireEvent.click(within(folha).getByRole('button', { name: 'Voltar' }));
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Gerar OS' }));
    folha = await screen.findByRole('dialog', { name: 'Gerar OS' });
    fireEvent.change(within(folha).getByLabelText('Motivo'), { target: { value: 'instalacao' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Gerar OS' }));
    fireEvent.click(await within(folha).findByRole('button', { name: 'Nova OS' }));
    fireEvent.click(within(folha).getByRole('button', { name: 'Gerar OS' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(3));
    const [c1, c2, c3] = postMock.mock.calls.map((c) => c[1].chave);
    expect(c2).toBe(c1);
    expect(c3).not.toBe(c1);
  });

  it('gaveta com as OS desligadas no meio do caminho diz isso, nao "nao existe"', async () => {
    permissoes = ['os.ver'];
    servir({ '/api/atendimento/os/s1': () => Promise.reject(erroHttp(404, { codigo: 'os_desligada' })) });
    desenhar('/painel/os?os=s1');
    expect(await screen.findByText(/foram desligadas no servidor/)).toBeTruthy();
    expect(screen.queryByText(/não existe ou está fora/)).toBeNull();
  });

  it('sonda: uma requisicao para varios hooks; erro sonda de novo no foco da janela', async () => {
    const { useOsEstado } = await import('../hooks/useOsEstado');
    let falha = true;
    getMock.mockImplementation(() => (falha ? Promise.reject(new Error('rede')) : Promise.resolve({ ok: true, itens: [] })));
    function Tres() {
      const a = useOsEstado('/api/atendimento/os?limite=1');
      const b = useOsEstado('/api/atendimento/os?limite=1');
      const c = useOsEstado('/api/atendimento/os?limite=1');
      return <p>{`${a.estado}|${b.estado}|${c.estado}`}</p>;
    }
    render(<Tres />);
    expect(await screen.findByText('erro|erro|erro')).toBeTruthy();
    expect(getMock).toHaveBeenCalledTimes(1);
    falha = false;
    window.dispatchEvent(new window.Event('focus'));
    expect(await screen.findByText('ligado|ligado|ligado')).toBeTruthy();
    expect(getMock).toHaveBeenCalledTimes(2);
  });
});
