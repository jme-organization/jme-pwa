import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a) },
  getToken: () => 'tk',
}));

let permissoes = null; // null = pode tudo
vi.mock('../contexts/AuthContext', () => ({
  usePode: () => (p) => (permissoes === null ? true : permissoes.includes(p)),
  useEu: () => null,
}));

import { PageCadastro } from './cadastro';
import { esquecerEstadoCadastro } from '../hooks/useCadastroEstado';
import { gruposVisiveis, rotuloDaRota } from '../components/Sidebar';

const noMenu = (opcoes) => gruposVisiveis(null, opcoes).flatMap((g) => g.itens);
import { DESTINOS } from '../components/cockpit/BuscaRapida';
import { podeVerRota } from '../utils/acesso';
import { EVENTO_TOAST } from '../utils/toast';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });

const ESTADO = { ok: true, ligado: true, ponte_sgp_status: false, ponte_status: ['suspenso', 'ativo', 'cancelado'], transicoes: {} };
const DIVERGENCIAS = {
  ok: true, lidos: 100, fora_da_copia: 1, proximo: 'c100', aplicar_no_sgp_cumpridos: [],
  itens: [
    { contrato_id: '101', cliente_id: '55', pop_id: '1', versao: 3, campo: 'status', nosso: 'ativo', sgp: 'suspenso' },
    { contrato_id: '202', cliente_id: '66', pop_id: '1', versao: 7, campo: 'cobranca_cliente_id', nosso: 'c1', sgp: null, motivo: 'sumiu' },
    { contrato_id: '303', pop_id: '2', versao: 2, campo: 'status', nosso: 'suspenso', sgp: 'ativo', motivo: 'painel_mais_novo', autoridade_registro: 'sgp' },
  ],
};

let rotas;
function servir(extra = {}) {
  rotas = {
    '/api/cadastro/estado': () => Promise.resolve(ESTADO),
    '/api/cadastro/divergencias': () => Promise.resolve(DIVERGENCIAS),
    '/api/cadastro/aplicar-sgp': () => Promise.resolve({ ok: true, itens: [] }),
    '/api/cadastro/recolhimentos': () => Promise.resolve({ ok: true, itens: [] }),
    ...extra,
  };
  getMock.mockImplementation((url) => {
    const base = url.split('?')[0];
    return rotas[base] ? rotas[base](url) : Promise.reject(erroHttp(404));
  });
}

const desenhar = (url = '/painel/cadastro') => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes><Route path="/painel/cadastro" element={<PageCadastro />} /></Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  getMock.mockReset();
  postMock.mockReset();
  permissoes = null;
  esquecerEstadoCadastro();
});
afterEach(cleanup);

describe('Pendencias do cadastro — disponibilidade', () => {
  it('503 (cadastro desligado): a tela diz isso e nao le fila nenhuma', async () => {
    servir({ '/api/cadastro/estado': () => Promise.reject(erroHttp(503, { codigo: 'cadastro_desligado' })) });
    desenhar();
    expect(await screen.findByText('O cadastro próprio ainda não está ligado.')).toBeTruthy();
    expect(getMock.mock.calls.some(([u]) => u.includes('divergencias'))).toBe(false);
  });
  it('404 (backend antigo) tambem some', async () => {
    servir({ '/api/cadastro/estado': () => Promise.reject(erroHttp(404)) });
    desenhar();
    expect(await screen.findByText('O cadastro próprio ainda não está ligado.')).toBeTruthy();
  });
  it('abas pela permissao: so atendimento.ver ve so Recolhimentos', async () => {
    permissoes = ['atendimento.ver'];
    servir();
    desenhar();
    const abas = await screen.findAllByRole('tab');
    expect(abas.map((a) => a.textContent)).toEqual(['Recolhimentos']);
  });
  it('403 no /estado: o cadastro existe mas nao esta no acesso (nao e "desligado")', async () => {
    servir({ '/api/cadastro/estado': () => Promise.reject(erroHttp(403, { codigo: 'sem_permissao' })) });
    desenhar();
    expect(await screen.findByText(/não estão no seu acesso/)).toBeTruthy();
    expect(screen.queryByText(/ainda não está ligado/)).toBeNull();
  });
  it('erro de rede no /estado: aviso com "Tentar de novo", que le de novo', async () => {
    let falhar = true;
    servir({ '/api/cadastro/estado': () => (falhar ? Promise.reject(new Error('rede')) : Promise.resolve(ESTADO)) });
    desenhar();
    expect(await screen.findByText('Não consegui falar com o cadastro agora.')).toBeTruthy();
    falhar = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('tab', { name: 'Divergências' })).toBeTruthy();
  });
  it('sem nenhuma permissao: cadeado', async () => {
    permissoes = [];
    servir();
    desenhar();
    expect(await screen.findByText(/não estão no seu acesso/)).toBeTruthy();
  });
});

describe('Pendencias do cadastro — Divergencias', () => {
  it('lista SGP x nosso, com o contexto de cada caso', async () => {
    servir();
    desenhar();
    const itens = await screen.findAllByRole('listitem');
    expect(itens).toHaveLength(3);
    expect(within(itens[0]).getByText('Suspenso')).toBeTruthy();
    expect(within(itens[0]).getByText('Ativo')).toBeTruthy();
    expect(within(itens[0]).getByRole('link', { name: /Contrato 101/ }).getAttribute('href')).toBe('/painel/clientes?ficha=101&aba=contrato');
    // ligacao em revisao: so se aceita
    expect(within(itens[1]).getByText('Ligação com a lista de cobrança')).toBeTruthy();
    expect(within(itens[1]).getByText('sem ligação')).toBeTruthy();
    expect(within(itens[1]).queryByRole('button', { name: 'Manter o nosso' })).toBeNull();
    expect(within(itens[1]).getByRole('button', { name: 'Aceitar o do SGP' })).toBeTruthy();
    // painel na frente da copia
    expect(within(itens[2]).getByText(/ignorar mantém o do painel/)).toBeTruthy();
    expect(screen.getByText(/100 contrato\(s\) conferido\(s\) com a cópia; 1 fora da cópia/)).toBeTruthy();
  });

  it('aceitar pede confirmacao na linha e manda campo + versao; depois recarrega', async () => {
    servir();
    desenhar();
    const [primeiro] = await screen.findAllByRole('listitem');
    fireEvent.click(within(primeiro).getByRole('button', { name: 'Aceitar o do SGP' }));
    expect(within(primeiro).getByText('O nosso passa a ser: Suspenso. Confirma?')).toBeTruthy();
    expect(postMock).not.toHaveBeenCalled();
    postMock.mockResolvedValueOnce({ ok: true, contrato_id: '101', campo: 'status', valor: 'suspenso', versao: 4 });
    fireEvent.click(within(primeiro).getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/cadastro/divergencias/101/aceitar', { campo: 'status', versao: 3, valor: 'suspenso' }, expect.any(Number)));
    await waitFor(() => expect(getMock.mock.calls.filter(([u]) => u.startsWith('/api/cadastro/divergencias')).length).toBe(2));
  });

  it('ignorar manda so o campo', async () => {
    servir();
    desenhar();
    const [primeiro] = await screen.findAllByRole('listitem');
    fireEvent.click(within(primeiro).getByRole('button', { name: 'Manter o nosso' }));
    postMock.mockResolvedValueOnce({ ok: true });
    fireEvent.click(within(primeiro).getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/cadastro/divergencias/101/ignorar', { campo: 'status' }, expect.any(Number)));
  });

  it('409 de versao: recarrega a lista e avisa', async () => {
    servir();
    desenhar();
    const [primeiro] = await screen.findAllByRole('listitem');
    fireEvent.click(within(primeiro).getByRole('button', { name: 'Aceitar o do SGP' }));
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'versao' }));
    fireEvent.click(within(primeiro).getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText(/Alguém mudou este contrato agora/)).toBeTruthy();
    await waitFor(() => expect(getMock.mock.calls.filter(([u]) => u.startsWith('/api/cadastro/divergencias')).length).toBe(2));
  });

  it('erro que nao e 409 fica na linha', async () => {
    servir();
    desenhar();
    const [primeiro] = await screen.findAllByRole('listitem');
    fireEvent.click(within(primeiro).getByRole('button', { name: 'Aceitar o do SGP' }));
    postMock.mockRejectedValueOnce(erroHttp(400, { erro: 'campo invalido' }));
    fireEvent.click(within(primeiro).getByRole('button', { name: 'Confirmar' }));
    expect(await within(primeiro).findByText('campo invalido')).toBeTruthy();
  });

  it('cursor: "Conferir mais contratos" pede a proxima pagina e soma', async () => {
    servir();
    desenhar();
    await screen.findAllByRole('listitem');
    rotas['/api/cadastro/divergencias'] = (url) => Promise.resolve(url.includes('cursor=c100')
      ? { ok: true, lidos: 20, proximo: null, itens: [{ contrato_id: '404', versao: 1, campo: 'vencimento_dia', nosso: 10, sgp: 15 }] }
      : DIVERGENCIAS);
    fireEvent.click(screen.getByRole('button', { name: 'Conferir mais contratos' }));
    expect(await screen.findByText('dia 15')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByText(/120 contrato\(s\) conferido/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Conferir mais contratos' })).toBeNull();
  });

  it('sem permissao de escrita: so leitura', async () => {
    permissoes = ['clientes.ver'];
    servir();
    desenhar();
    const [primeiro] = await screen.findAllByRole('listitem');
    expect(within(primeiro).queryByRole('button')).toBeNull();
  });

  it('lista vazia e campo faltando nao quebram', async () => {
    servir({ '/api/cadastro/divergencias': () => Promise.resolve({ ok: true }) });
    desenhar();
    expect(await screen.findByText('Nenhuma divergência.')).toBeTruthy();
  });
});

describe('Pendencias do cadastro — revisao do PR #44', () => {
  const CANCELADO = { contrato_id: '505', versao: 9, campo: 'status', nosso: 'ativo', sgp: 'cancelado' };

  it('status cancelado no SGP: sem "Aceitar"; o botao abre o fluxo de cancelamento daquele contrato', async () => {
    servir({ '/api/cadastro/divergencias': () => Promise.resolve({ ok: true, lidos: 1, itens: [CANCELADO] }) });
    desenhar();
    const [item] = await screen.findAllByRole('listitem');
    expect(within(item).queryByRole('button', { name: 'Aceitar o do SGP' })).toBeNull();
    expect(within(item).getByRole('button', { name: 'Manter o nosso' })).toBeTruthy();
    postMock.mockResolvedValueOnce({ ok: true, contrato_id: '505', status_atual: 'ativo', versao: 9, efi: null, onus: [], opcoes: { abrir_recolhimento: true } });
    fireEvent.click(within(item).getByRole('button', { name: /Cancelar pelo fluxo de cancelamento/ }));
    const folha = await screen.findByRole('dialog', { name: 'Cancelar contrato' });
    expect(folha.parentElement.className).toMatch(/acao-folha-veu--tela/);
    expect(postMock).toHaveBeenCalledWith('/api/cadastro/contratos/505/cancelar/simular', {}, expect.any(Number));
  });

  it('sem contrato.cancelar, o caso cancelado nao oferece o fluxo', async () => {
    permissoes = ['clientes.ver', 'cliente.status', 'cliente.editar'];
    servir({ '/api/cadastro/divergencias': () => Promise.resolve({ ok: true, lidos: 1, itens: [CANCELADO] }) });
    desenhar();
    const [item] = await screen.findAllByRole('listitem');
    expect(within(item).queryByRole('button', { name: /Cancelar pelo fluxo/ })).toBeNull();
    expect(within(item).queryByRole('button', { name: 'Aceitar o do SGP' })).toBeNull();
  });

  it('409 valor_mudou: recarrega e explica', async () => {
    servir();
    desenhar();
    const [primeiro] = await screen.findAllByRole('listitem');
    fireEvent.click(within(primeiro).getByRole('button', { name: 'Aceitar o do SGP' }));
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'valor_mudou' }));
    fireEvent.click(within(primeiro).getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText(/Contrato 101: O valor do SGP mudou desde que a lista foi lida/)).toBeTruthy();
    await waitFor(() => expect(getMock.mock.calls.filter(([u]) => u.startsWith('/api/cadastro/divergencias')).length).toBe(2));
  });

  it('qualquer 409 (ex.: usar_cancelamento) recarrega a lista', async () => {
    servir();
    desenhar();
    const [primeiro] = await screen.findAllByRole('listitem');
    fireEvent.click(within(primeiro).getByRole('button', { name: 'Aceitar o do SGP' }));
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'usar_cancelamento' }));
    fireEvent.click(within(primeiro).getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText(/pelo fluxo de cancelamento/)).toBeTruthy();
    await waitFor(() => expect(getMock.mock.calls.filter(([u]) => u.startsWith('/api/cadastro/divergencias')).length).toBe(2));
  });

  it('o aviso curto diz o valor que o backend gravou (r.valor), nao o da tela', async () => {
    const toasts = [];
    const ouvir = (e) => toasts.push(e.detail.texto);
    window.addEventListener(EVENTO_TOAST, ouvir);
    servir();
    desenhar();
    const [primeiro] = await screen.findAllByRole('listitem');
    fireEvent.click(within(primeiro).getByRole('button', { name: 'Aceitar o do SGP' }));
    postMock.mockResolvedValueOnce({ ok: true, campo: 'status', valor: 'inativo', versao: 4 });
    fireEvent.click(within(primeiro).getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(toasts).toContain('Contrato 101: Status agora é Inativo.'));
    window.removeEventListener(EVENTO_TOAST, ouvir);
  });
});

describe('Pendencias do cadastro — Aplicar no SGP e Recolhimentos', () => {
  const ITEM = {
    id: '101-status', contrato_id: '101', tipo: 'status', campos: { status: 'suspenso' }, estado: 'aberta',
    descricao: 'contrato 101 para suspenso (ponte desligada)', criado_por: 'Dono', criado_em: '2026-12-06T13:00:00Z',
  };

  it('?aba=aplicar abre a fila; "Feito no SGP" com nota', async () => {
    servir({ '/api/cadastro/aplicar-sgp': () => Promise.resolve({ ok: true, itens: [ITEM] }) });
    desenhar('/painel/cadastro?aba=aplicar');
    expect(await screen.findByText('No SGP: Status → Suspenso')).toBeTruthy();
    expect(getMock).toHaveBeenCalledWith('/api/cadastro/aplicar-sgp?estado=aberta&limite=200', expect.any(Number));
    fireEvent.click(screen.getByRole('button', { name: 'Feito no SGP' }));
    fireEvent.change(screen.getByLabelText('Nota (opcional)'), { target: { value: 'feito às 15h' } });
    postMock.mockResolvedValueOnce({ ok: true, item: { ...ITEM, estado: 'feita' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/cadastro/aplicar-sgp/101-status/concluir', { estado: 'feita', nota: 'feito às 15h' }, expect.any(Number)));
  });

  it('"Fechar os que o SGP ja mostra feitos" chama fechar-cumpridos e rele', async () => {
    servir({ '/api/cadastro/aplicar-sgp': () => Promise.resolve({ ok: true, itens: [ITEM] }) });
    desenhar('/painel/cadastro?aba=aplicar');
    await screen.findByText('No SGP: Status → Suspenso');
    postMock.mockResolvedValueOnce({ ok: true, fechados: ['101-status'] });
    fireEvent.click(screen.getByRole('button', { name: /Fechar os que o SGP já mostra feitos/ }));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/cadastro/aplicar-sgp/fechar-cumpridos', {}, expect.any(Number)));
    await waitFor(() => expect(getMock.mock.calls.filter(([u]) => u.startsWith('/api/cadastro/aplicar-sgp')).length).toBe(2));
  });

  it('item ja concluido por outra pessoa (409): avisa e recarrega', async () => {
    servir({ '/api/cadastro/aplicar-sgp': () => Promise.resolve({ ok: true, itens: [ITEM] }) });
    desenhar('/painel/cadastro?aba=aplicar');
    await screen.findByText('No SGP: Status → Suspenso');
    fireEvent.click(screen.getByRole('button', { name: 'Ignorar' }));
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'ja_concluida' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('Este item já foi concluído.')).toBeTruthy();
  });

  it('recolhimentos: lista cortada (truncado) avisa; concluir manda a nota so quando tem', async () => {
    const muitos = Array.from({ length: 3 }, (_, i) => ({
      id: `cancel-${i}`, contrato_id: String(i), estado: 'aberto', motivo: 'cancelamento', equipamentos: [{ serial: `ZTEG${i}`, login: `l${i}` }], criado_em: '2026-12-06T13:00:00Z',
    }));
    servir({ '/api/cadastro/recolhimentos': () => Promise.resolve({ ok: true, itens: muitos, truncado: true }) });
    desenhar('/painel/cadastro?aba=recolhimentos');
    expect(await screen.findByText(/Mostrando os 200 primeiros/)).toBeTruthy();
    expect(screen.getByText('ZTEG0 (login l0)')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Equipamento recolhido' })[0]);
    postMock.mockResolvedValueOnce({ ok: true });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/cadastro/recolhimentos/cancel-0/concluir', {}, expect.any(Number)));
  });

  it('recolhimento com comodato (A5): caixa "Equipamento devolvido" desmarcada; marcada manda comodato_devolvido', async () => {
    const itens = [
      { id: 'comodato-q1', contrato_id: '101', estado: 'aberto', motivo: 'comodato', comodato_ids: ['q1'], equipamentos: [{ mac: 'AA:BB:CC:DD:EE:FF', tipo: 'roteador' }], criado_em: '2026-12-06T13:00:00Z' },
      { id: 'cancel-9', contrato_id: '9', estado: 'aberto', motivo: 'cancelamento', equipamentos: [{ serial: 'ZTEG9' }], criado_em: '2026-12-06T13:00:00Z' },
    ];
    servir({ '/api/cadastro/recolhimentos': () => Promise.resolve({ ok: true, itens }) });
    desenhar('/painel/cadastro?aba=recolhimentos');
    expect(await screen.findByText('AA:BB:CC:DD:EE:FF')).toBeTruthy();
    // sem comodato: sem a caixa
    fireEvent.click(screen.getAllByRole('button', { name: 'Equipamento recolhido' })[1]);
    expect(screen.queryByLabelText(/Equipamento devolvido/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Equipamento recolhido' })[0]);
    const caixa = screen.getByLabelText(/Equipamento devolvido \(1 equipamento em comodato\)/);
    expect(caixa.checked).toBe(false);
    fireEvent.click(caixa);
    postMock.mockResolvedValueOnce({ ok: true });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/cadastro/recolhimentos/comodato-q1/concluir', { comodato_devolvido: true }, expect.any(Number)));
  });

  it('filtro de estado troca a leitura', async () => {
    servir();
    desenhar('/painel/cadastro?aba=recolhimentos');
    expect(await screen.findByText('Nenhum equipamento para recolher.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Concluídos' }));
    expect(await screen.findByText('Nenhum recolhimento concluído ainda.')).toBeTruthy();
    expect(getMock).toHaveBeenCalledWith('/api/cadastro/recolhimentos?estado=concluido&limite=200', expect.any(Number));
  });

  it('erro de leitura mostra "Tentar de novo"', async () => {
    servir({ '/api/cadastro/recolhimentos': () => Promise.reject(erroHttp(500, { erro: 'Firestore fora' })) });
    desenhar('/painel/cadastro?aba=recolhimentos');
    expect(await screen.findByText('Firestore fora')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
  });
});

describe('menu e busca rapida', () => {
  it('Cadastro so entra no menu e no ⌘K com o cadastro ligado', () => {
    expect(noMenu().some((i) => i.to === '/painel/cadastro')).toBe(false);
    expect(noMenu({ cadastroLigado: true }).some((i) => i.to === '/painel/cadastro')).toBe(true);
    expect(DESTINOS.find((d) => d.to === '/painel/cadastro').precisaCadastro).toBe(true);
    expect(rotuloDaRota('/painel/cadastro')).toBe('Pendências do cadastro');
  });
  it('a rota pede clientes.ver ou atendimento.ver', () => {
    const eu = (permissoes2) => ({ acesso_total: false, permissoes: permissoes2, flags: {} });
    expect(podeVerRota(eu(['atendimento.ver']), '/painel/cadastro')).toBe(true);
    expect(podeVerRota(eu(['rede.ver']), '/painel/cadastro')).toBe(false);
  });
});
