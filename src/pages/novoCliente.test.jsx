import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within, renderHook, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a) },
  getToken: () => 'tk',
}));

let permissoes = null; // null = pode tudo
let eu = { id: 'u1', acesso_total: false };
vi.mock('../contexts/AuthContext', () => ({
  usePode: () => (p) => (permissoes === null ? true : permissoes.includes(p)),
  useEu: () => eu,
}));

import { PageNovoCliente } from './novoCliente';
import { esquecerEstadoCadastro } from '../hooks/useCadastroEstado';
import { DESTINOS } from '../components/cockpit/BuscaRapida';
import { rotuloDaRota } from '../components/Sidebar';
import { podeVerRota } from '../utils/acesso';
import { chaveRascunho, formVazio, escrever } from '../utils/novoCliente';
import { Segmentado } from '../components/novoCliente/Campos';
import { useWizardNovoCliente } from '../hooks/useWizardNovoCliente';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });

const CPF = '529.982.247-25';
const ESTADO = { ok: true, ligado: true };
const SIMULAR_OK = {
  ok: true, pode_criar: true, erros: [], avisos: [], duplicados: [], vencimentos: [10, 20, 30],
  login: { pedido: 'maria.silva', sugestao: 'maria.silva', disponivel: true },
  previa: {
    contrato: { status: 'novo', plano_nome: 'Cabo 50' }, servico: { login: 'maria.silva' }, cobranca: null,
    rede: { autoridade_rede: 'sgp', aplicar_no_sgp: { descricao: 'Criar no SGP o cliente Maria...' } },
  },
};
const CRIADO = {
  ok: true, repetido: false, cliente_id: 'nabc', contrato_id: 'nabc', servico_id: 'nabc', login: 'maria.silva', status: 'novo',
  cobranca: null, rede: { estado: 'aplicar_no_sgp', pendencia_id: 'nabc_login' },
};

let rotas;
function servir(extra = {}) {
  rotas = {
    '/api/cadastro/estado': () => Promise.resolve(ESTADO),
    '/api/gestao/pops': () => Promise.resolve({ pops: [{ id: 1, nome: 'JME-PE' }, { id: 2, nome: 'OURO' }] }),
    '/api/planos': () => Promise.resolve({ planos: [{ id: 'p1', nome: 'Cabo 50', valor_centavos: 5000 }] }),
    '/api/cadastro/clientes/verificar': () => Promise.resolve({ ok: true, valido: true, existentes: [], existe: false }),
    '/api/cadastro/sugerir-login': () => Promise.resolve({ ok: true, sugestao: 'maria.silva', conferido: null }),
    ...extra,
  };
  getMock.mockImplementation((url) => {
    const base = url.split('?')[0];
    return rotas[base] ? rotas[base](url) : Promise.reject(erroHttp(404));
  });
}

const desenhar = () => render(
  <MemoryRouter initialEntries={['/painel/clientes/novo']}>
    <Routes>
      <Route element={<Outlet context={{ pop: 'JME' }} />}>
        <Route path="/painel/clientes/novo" element={<PageNovoCliente />} />
      </Route>
      <Route path="/painel/clientes" element={<div>lista</div>} />
    </Routes>
  </MemoryRouter>,
);

const digitar = (rotulo, valor) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
const avancar = () => fireEvent.click(screen.getByRole('button', { name: /Avançar/ }));
const tituloPasso = () => document.getElementById('nc-titulo-passo').textContent;

async function preencherQuem() {
  await screen.findByRole('heading', { name: 'Quem' });
  digitar('Nome completo', 'Maria da Silva');
  digitar('CPF', CPF);
  digitar('Celular (WhatsApp)', '81999990000');
}
async function preencherOnde() {
  await screen.findByRole('heading', { name: 'Onde' });
  digitar('CEP', '50000000');
  digitar('Rua', 'Rua A');
  digitar('Bairro', 'Centro');
  digitar('Cidade', 'Recife');
  // POP vem do filtro do topo (JME -> id 1)
  await waitFor(() => expect(screen.getByLabelText('POP').value).toBe('1'));
}
async function preencherPlano() {
  await screen.findByRole('heading', { name: 'Plano e rede' });
  await waitFor(() => expect(screen.getByLabelText('Plano').disabled).toBe(false));
  fireEvent.change(screen.getByLabelText('Plano'), { target: { value: 'p1' } });
  await waitFor(() => expect(screen.getByLabelText('Login PPPoE').value).toBe('maria.silva'));
}

/** Rascunho ja no passo 4 (atalho para os testes do Conferir). */
function rascunhoNoConferir(extra = {}, campos = {}) {
  let f = formVazio();
  const sets = {
    'quem.nome': 'Maria da Silva', 'quem.cpfcnpj': CPF, 'quem.celular': '81999990000',
    'onde.cep': '50000000', 'onde.logradouro': 'Rua A', 'onde.bairro': 'Centro', 'onde.cidade': 'Recife', 'onde.pop_id': '1',
    'plano.plano_id': 'p1', 'plano.vencimento_dia': 10, 'plano.login': 'maria.silva',
  };
  for (const [c, v] of Object.entries({ ...sets, ...campos })) f = escrever(f, c, v);
  localStorage.setItem(chaveRascunho('u1'), JSON.stringify({ v: 1, salvo_em: Date.now(), form: f, passo: 3, existente: null, chave: { chave: 'nc-chave-1' }, ...extra }));
}
async function continuar() {
  fireEvent.click(await screen.findByRole('button', { name: 'Continuar de onde parei' }));
}

beforeEach(() => {
  getMock.mockReset();
  postMock.mockReset();
  esquecerEstadoCadastro();
  localStorage.clear();
  permissoes = null;
  eu = { id: 'u1', acesso_total: false };
  window.scrollTo = () => {};
  servir();
});
afterEach(cleanup);

describe('Novo cliente — entrada', () => {
  it('cadastro desligado (503) ou backend antigo (404): a tela diz e para', async () => {
    servir({ '/api/cadastro/estado': () => Promise.reject(erroHttp(503)) });
    desenhar();
    expect(await screen.findByText('O cadastro próprio ainda não está ligado.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Avançar/ })).toBeNull();
    cleanup();
    esquecerEstadoCadastro();
    servir({ '/api/cadastro/estado': () => Promise.reject(erroHttp(404)) });
    desenhar();
    expect(await screen.findByText('O cadastro próprio ainda não está ligado.')).toBeTruthy();
  });

  it('sem cliente.cadastrar: não está no acesso', async () => {
    permissoes = ['clientes.ver'];
    desenhar();
    expect(await screen.findByText('Cadastrar cliente não está no seu acesso.')).toBeTruthy();
  });

  it('atalhos: ⌘K pede cadastro ligado + permissão; rota e título', () => {
    const d = DESTINOS.find((x) => x.to === '/painel/clientes/novo');
    expect(d).toMatchObject({ precisaCadastro: true });
    expect(rotuloDaRota('/painel/clientes/novo')).toBe('Novo cliente');
    expect(podeVerRota({ permissoes: ['cliente.cadastrar'] }, '/painel/clientes/novo')).toBe(true);
    expect(podeVerRota({ permissoes: ['clientes.ver'] }, '/painel/clientes/novo')).toBe(false);
  });
});

describe('Novo cliente — passos', () => {
  it('valida por passo: não avança com campo faltando e diz qual', async () => {
    desenhar();
    await screen.findByRole('heading', { name: 'Quem' });
    avancar();
    expect(await screen.findByText('Nome com pelo menos 3 letras.')).toBeTruthy();
    expect(screen.getByText('CPF inválido: confira os 11 números.')).toBeTruthy();
    expect(tituloPasso()).toBe('Quem');
    expect(screen.getByLabelText('Nome completo').getAttribute('aria-invalid')).toBe('true');
    // "Avançado" diz quantos campos tem
    expect(screen.getByRole('button', { name: 'Avançado · 12 campos' })).toBeTruthy();
  });

  it('CPF já existe ao sair do campo → "Novo contrato para este cliente" troca para o cliente existente', async () => {
    servir({
      '/api/cadastro/clientes/verificar': () => Promise.resolve({ ok: true, valido: true, existe: true, existentes: [{ cliente_id: 'c9', nome: 'João Antigo', onde: 'cadastro' }], ocultos: 1 }),
      '/api/cadastro/sugerir-login': () => Promise.resolve({ ok: true, sugestao: 'joao.antigo' }),
    });
    postMock.mockResolvedValue({ ...SIMULAR_OK, login: { pedido: 'joao.antigo', disponivel: true } });
    desenhar();
    await preencherQuem();
    fireEvent.blur(screen.getByLabelText('CPF'));
    expect(await screen.findByText('João Antigo')).toBeTruthy();
    expect(getMock.mock.calls.some(([u]) => u === '/api/cadastro/clientes/verificar?doc=52998224725')).toBe(true);
    expect(screen.getByText(/Mais 1 cadastro\(s\)/)).toBeTruthy();
    // Avancar sem escolher e barrado
    avancar();
    expect(await screen.findByText(/Já existe cadastro com este documento: use/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Novo contrato para este cliente/ }));
    await preencherOnde();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Novo contrato');
    avancar();
    await screen.findByRole('heading', { name: 'Plano e rede' });
    await waitFor(() => expect(screen.getByLabelText('Plano').disabled).toBe(false));
    fireEvent.change(screen.getByLabelText('Plano'), { target: { value: 'p1' } });
    await waitFor(() => expect(screen.getByLabelText('Login PPPoE').value).toBe('joao.antigo'));
    expect(getMock.mock.calls.some(([u]) => u.startsWith('/api/cadastro/sugerir-login?nome=Jo%C3%A3o%20Antigo'))).toBe(true);
    avancar();
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    const [url, corpo] = postMock.mock.calls[0];
    expect(url).toBe('/api/cadastro/clientes/c9/contratos/simular');
    expect(corpo.quem).toBeUndefined();
    expect(corpo.onde.pop_id).toBe('1');
    expect(corpo.plano).toMatchObject({ plano_id: 'p1', vencimento_dia: 10, forma_cobranca: 'boleto_pix', cobrar_pelo_painel: false, login: 'joao.antigo' });
    expect(await screen.findByRole('button', { name: 'Criar contrato' })).toBeTruthy();
  });

  it('fluxo inteiro: CEP preenche pelo ViaCEP, "Já instalado" some para quem não é acesso total, cria e mostra o resumo', async () => {
    const fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve({ logradouro: 'Rua do CEP', bairro: 'Boa Vista', localidade: 'Recife', uf: 'PE' }) });
    try {
      postMock.mockImplementation((url) => Promise.resolve(url.endsWith('/simular') ? SIMULAR_OK : CRIADO));
      desenhar();
      await preencherQuem();
      avancar();
      await screen.findByRole('heading', { name: 'Onde' });
      digitar('CEP', '50000000');
      fireEvent.blur(screen.getByLabelText('CEP'));
      await waitFor(() => expect(screen.getByLabelText('Rua').value).toBe('Rua do CEP'));
      expect(globalThis.fetch.mock.calls[0][0]).toBe('https://viacep.com.br/ws/50000000/json/');
      expect(screen.getByLabelText('Cidade').value).toBe('Recife');
      expect(screen.getByLabelText('UF').value).toBe('PE');
      await waitFor(() => expect(screen.getByLabelText('POP').value).toBe('1'));
      avancar();
      await preencherPlano();
      expect(screen.queryByLabelText(/Já instalado/)).toBeNull();
      // explicacao do "Cobrar pelo painel?"
      fireEvent.click(screen.getByRole('radio', { name: 'Cobrado' }));
      expect(screen.getByText(/só começa a cobrar depois da instalação/)).toBeTruthy();
      fireEvent.click(screen.getByRole('radio', { name: 'Não cobrado' }));
      avancar();
      await screen.findByRole('heading', { name: 'Conferir' });
      const criar = await screen.findByRole('button', { name: 'Criar cliente' });
      await waitFor(() => expect(criar.disabled).toBe(false));
      expect(screen.getByText(/alguém faz o login no SGP/)).toBeTruthy();
      fireEvent.click(criar);
      expect(await screen.findByText('Cliente criado')).toBeTruthy();
      const [url, corpo] = postMock.mock.calls[1];
      expect(url).toBe('/api/cadastro/clientes');
      expect(corpo.chave).toMatch(/^nc-/);
      expect(corpo.quem).toMatchObject({ tipo: 'PF', nome: 'Maria da Silva', cpfcnpj: '52998224725', celulares: ['81999990000'] });
      expect(corpo.plano.instalado).toBeUndefined();
      expect(JSON.stringify(corpo)).not.toMatch(/senha|pass|secret|token/i);
      expect(screen.getByRole('link', { name: /Abrir "Aplicar no SGP"/ }).getAttribute('href')).toBe('/painel/cadastro?aba=aplicar');
      expect(screen.getByRole('link', { name: /Abrir ficha/ }).getAttribute('href')).toBe('/painel/clientes?ficha=nabc');
      expect(screen.getByText(/gere o carnê pela ficha/)).toBeTruthy();
      // rascunho apagado; o dia usado vira o padrao da proxima vez
      expect(localStorage.getItem(chaveRascunho('u1'))).toBeNull();
      expect(localStorage.getItem('jme_ultimo_vencimento:u1')).toBe('10');
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  });

  it('ViaCEP fora do ar: avisa e deixa digitar', async () => {
    const fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('offline'));
    try {
      desenhar();
      await preencherQuem();
      avancar();
      await screen.findByRole('heading', { name: 'Onde' });
      digitar('CEP', '50000000');
      fireEvent.blur(screen.getByLabelText('CEP'));
      expect(await screen.findByText('Não consegui buscar o CEP agora: preencha o endereço à mão.')).toBeTruthy();
      expect(screen.getByLabelText('Rua').value).toBe('');
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  });

  it('acesso total vê "Já instalado" e o corpo leva instalado', async () => {
    eu = { id: 'u1', acesso_total: true };
    rascunhoNoConferir();
    postMock.mockResolvedValue(SIMULAR_OK);
    desenhar();
    await continuar();
    await screen.findByRole('heading', { name: 'Conferir' });
    fireEvent.click(screen.getByRole('button', { name: 'Editar Plano e rede' }));
    fireEvent.click(await screen.findByLabelText(/Já instalado/));
    avancar();
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
    expect(postMock.mock.calls[1][1].plano.instalado).toBe(true);
  });
});

describe('Novo cliente — Conferir', () => {
  it('erro do /simular aponta para o campo e o passo; "Corrigir" leva lá', async () => {
    rascunhoNoConferir();
    postMock.mockResolvedValue({
      ...SIMULAR_OK, pode_criar: false,
      erros: [{ campo: 'onde.cep', mensagem: 'CEP com 8 digitos' }, { campo: 'plano.login', mensagem: 'login ja em uso', codigo: 'login_em_uso' }],
    });
    desenhar();
    await continuar();
    const alerta = await screen.findByRole('alert');
    expect(within(alerta).getByText(/Falta corrigir 2 coisas/)).toBeTruthy();
    expect(within(alerta).getByText('Este login já está em uso.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Criar cliente' }).disabled).toBe(true);
    fireEvent.click(within(alerta).getAllByRole('button', { name: /Corrigir/ })[0]);
    await screen.findByRole('heading', { name: 'Onde' });
    expect(screen.getByText('CEP com 8 digitos')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('CEP')));
  });

  it('409 documento_duplicado no criar volta a mostrar o cadastro existente no passo 1', async () => {
    rascunhoNoConferir();
    postMock.mockImplementation((url) => (url.endsWith('/simular')
      ? Promise.resolve(SIMULAR_OK)
      : Promise.reject(erroHttp(409, { codigo: 'documento_duplicado', existentes: [{ cliente_id: 'c1', nome: 'Maria Antiga' }] }))));
    desenhar();
    await continuar();
    const criar = await screen.findByRole('button', { name: 'Criar cliente' });
    await waitFor(() => expect(criar.disabled).toBe(false));
    fireEvent.click(criar);
    const alerta = await screen.findByRole('alert');
    fireEvent.click(within(alerta).getByRole('button', { name: /Corrigir/ }));
    expect(await screen.findByText('Maria Antiga')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Novo contrato para este cliente/ })).toBeTruthy();
  });

  it('chave: a mesma no retry de rede e depois do 409 chave_reusada (mesmo com corpo mudado); nova só com "pedido novo" confirmado', async () => {
    rascunhoNoConferir();
    let criarChamadas = 0;
    postMock.mockImplementation((url) => {
      if (url.endsWith('/simular')) return Promise.resolve(SIMULAR_OK);
      criarChamadas += 1;
      if (criarChamadas === 1) return Promise.reject(new Error('O servidor demorou demais para responder.'));
      if (criarChamadas <= 3) return Promise.reject(erroHttp(409, { codigo: 'chave_reusada', contrato_id: 'nold' }));
      return Promise.resolve(CRIADO);
    });
    desenhar();
    await continuar();
    const criar = await screen.findByRole('button', { name: 'Criar cliente' });
    await waitFor(() => expect(criar.disabled).toBe(false));
    fireEvent.click(criar);
    expect(await screen.findByText(/não sei se o cadastro foi criado/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText(/já criou um cadastro com outros dados \(contrato nold\)/)).toBeTruthy();

    // muda o corpo (outro numero) e cria de novo: a chave NAO troca sozinha
    fireEvent.click(screen.getByRole('button', { name: 'Editar Onde' }));
    digitar('Número', '77');
    avancar(); // Onde -> Plano
    await screen.findByRole('heading', { name: 'Plano e rede' });
    avancar();
    const criar2 = await screen.findByRole('button', { name: 'Criar cliente' });
    await waitFor(() => expect(criar2.disabled).toBe(false));
    fireEvent.click(criar2);
    await waitFor(() => expect(criarChamadas).toBe(3));

    // "pedido novo" pede confirmacao antes de gerar outra chave
    fireEvent.click(await screen.findByRole('button', { name: 'Criar como pedido novo' }));
    expect(screen.getByText('Isso cria outro cadastro, separado do que já existe.')).toBeTruthy();
    expect(criarChamadas).toBe(3);
    fireEvent.click(screen.getByRole('button', { name: 'Sim, criar outro cadastro' }));
    expect(await screen.findByText('Cliente criado')).toBeTruthy();
    const chaves = postMock.mock.calls.filter(([u]) => u === '/api/cadastro/clientes').map(([, c]) => c.chave);
    expect(chaves.slice(0, 3)).toEqual(['nc-chave-1', 'nc-chave-1', 'nc-chave-1']);
    expect(postMock.mock.calls.filter(([u]) => u === '/api/cadastro/clientes')[2][1].onde.numero).toBe('77');
    expect(chaves[3]).not.toBe('nc-chave-1');
    expect(chaves[3]).toMatch(/^nc-/);
  });

  it('só a última prévia vale: resposta atrasada de um /simular antigo é descartada', async () => {
    rascunhoNoConferir();
    let soltarPrimeira;
    let n = 0;
    postMock.mockImplementation(() => {
      n += 1;
      if (n === 1) return new Promise((resolve) => { soltarPrimeira = resolve; });
      return Promise.resolve(SIMULAR_OK);
    });
    desenhar();
    await continuar();
    await waitFor(() => expect(n).toBe(1));
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    await screen.findByRole('heading', { name: 'Plano e rede' });
    avancar();
    const criar = await screen.findByRole('button', { name: 'Criar cliente' });
    await waitFor(() => expect(criar.disabled).toBe(false));
    // a primeira chega depois, com erro: nao pode apagar a previa boa
    soltarPrimeira({ ...SIMULAR_OK, pode_criar: false, erros: [{ campo: 'onde.cep', mensagem: 'velho' }] });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(/Falta corrigir/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Criar cliente' }).disabled).toBe(false);
  });

  it('"Já instalado" só aparece no Conferir para quem pode mandá-lo', async () => {
    rascunhoNoConferir({}, { 'plano.instalado': true });
    postMock.mockResolvedValue(SIMULAR_OK);
    desenhar();
    await continuar();
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    expect(screen.queryByText('Já instalado')).toBeNull();
    expect(postMock.mock.calls[0][1].plano.instalado).toBeUndefined();
    cleanup();
    eu = { id: 'u1', acesso_total: true };
    rascunhoNoConferir({}, { 'plano.instalado': true });
    desenhar();
    await continuar();
    expect(await screen.findByText('Já instalado')).toBeTruthy();
  });
});

describe('Novo cliente — rascunho', () => {
  it('salva ao digitar; ao voltar, oferece continuar ou começar do zero', async () => {
    const { unmount } = desenhar();
    await screen.findByRole('heading', { name: 'Quem' });
    digitar('Nome completo', 'Maria Rascunho');
    await waitFor(() => expect(localStorage.getItem(chaveRascunho('u1'))).toContain('Maria Rascunho'));
    unmount();

    desenhar();
    expect(await screen.findByText('Tem um cadastro pela metade')).toBeTruthy();
    expect(screen.getByText(/^Maria Rascunho · salvo em/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar de onde parei' }));
    expect((await screen.findByLabelText('Nome completo')).value).toBe('Maria Rascunho');
    cleanup();

    desenhar();
    fireEvent.click(await screen.findByRole('button', { name: 'Começar do zero' }));
    expect((await screen.findByLabelText('Nome completo')).value).toBe('');
    expect(localStorage.getItem(chaveRascunho('u1'))).toBeNull();
  });

  it('emergência/senha antiga (não é pessoa): não lê nem grava rascunho', async () => {
    rascunhoNoConferir();
    eu = { id: 'emergencia', emergencia: true, acesso_total: true };
    localStorage.setItem(chaveRascunho('emergencia'), localStorage.getItem(chaveRascunho('u1')));
    desenhar();
    await screen.findByRole('heading', { name: 'Quem' });
    expect(screen.queryByText('Tem um cadastro pela metade')).toBeNull();
    localStorage.removeItem(chaveRascunho('emergencia'));
    digitar('Nome completo', 'Maria Emergência');
    await new Promise((r) => setTimeout(r, 20));
    expect(localStorage.getItem(chaveRascunho('emergencia'))).toBeNull();
  });

  it('rascunho com mais de 8 h não é oferecido', async () => {
    rascunhoNoConferir({ salvo_em: Date.now() - 8 * 60 * 60 * 1000 - 1000 });
    desenhar();
    await screen.findByRole('heading', { name: 'Quem' });
    expect(screen.queryByText('Tem um cadastro pela metade')).toBeNull();
    expect(localStorage.getItem(chaveRascunho('u1'))).toBeNull();
  });

  it('rascunho é de cada pessoa', async () => {
    rascunhoNoConferir();
    eu = { id: 'outra', acesso_total: false };
    desenhar();
    await screen.findByRole('heading', { name: 'Quem' });
    expect(screen.queryByText('Tem um cadastro pela metade')).toBeNull();
  });
});

describe('Novo cliente — revisão do PR #46', () => {
  const fetchOriginal = globalThis.fetch;
  afterEach(() => { globalThis.fetch = fetchOriginal; });
  const resposta = (corpo) => ({ ok: true, status: 200, json: () => Promise.resolve(corpo) });
  const VIACEP = { logradouro: 'Rua do CEP', bairro: 'Boa Vista', localidade: 'Recife', uf: 'PE' };

  async function irParaOnde() {
    desenhar();
    await preencherQuem();
    avancar();
    await screen.findByRole('heading', { name: 'Onde' });
  }

  it('ViaCEP só preenche o que está vazio', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(resposta(VIACEP));
    await irParaOnde();
    digitar('Rua', 'Rua que eu digitei');
    digitar('CEP', '50000000');
    fireEvent.blur(screen.getByLabelText('CEP'));
    await waitFor(() => expect(screen.getByLabelText('Bairro').value).toBe('Boa Vista'));
    expect(screen.getByLabelText('Rua').value).toBe('Rua que eu digitei');
  });

  it('ViaCEP que falhou pode ser tentado de novo com o mesmo CEP', async () => {
    globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(resposta(VIACEP));
    await irParaOnde();
    digitar('CEP', '50000000');
    fireEvent.blur(screen.getByLabelText('CEP'));
    await screen.findByText('Não consegui buscar o CEP agora: preencha o endereço à mão.');
    fireEvent.blur(screen.getByLabelText('CEP'));
    await waitFor(() => expect(screen.getByLabelText('Rua').value).toBe('Rua do CEP'));
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it('resposta do ViaCEP de um CEP que já mudou é descartada', async () => {
    let soltar;
    globalThis.fetch = vi.fn().mockImplementation(() => new Promise((r) => { soltar = r; }));
    await irParaOnde();
    digitar('CEP', '50000000');
    fireEvent.blur(screen.getByLabelText('CEP'));
    digitar('CEP', '51111111');
    soltar(resposta(VIACEP));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByLabelText('Rua').value).toBe('');
    expect(screen.queryByText(/Endereço preenchido pelo CEP/)).toBeNull();
  });

  it('trocar o POP limpa o plano que não é vendido nele', async () => {
    servir({ '/api/planos': () => Promise.resolve({ planos: [{ id: 'p1', nome: 'Cabo 50', valor_centavos: 5000, pops: ['1'] }, { id: 'p2', nome: 'Ouro 100', valor_centavos: 8000, pops: ['2'] }] }) });
    rascunhoNoConferir({ passo: 1 });
    desenhar();
    await continuar();
    await screen.findByRole('heading', { name: 'Onde' });
    await waitFor(() => expect(screen.getByLabelText('POP').disabled).toBe(false));
    fireEvent.change(screen.getByLabelText('POP'), { target: { value: '2' } });
    avancar();
    await screen.findByRole('heading', { name: 'Plano e rede' });
    await waitFor(() => expect(screen.getByLabelText('Plano').disabled).toBe(false));
    expect(screen.getByLabelText('Plano').value).toBe('');
    expect(screen.getByRole('option', { name: /Ouro 100/ })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /Cabo 50/ })).toBeNull();
  });

  it('dia de vencimento e forma de cobrança são radiogroup com setas e tabindex móvel', async () => {
    rascunhoNoConferir({ passo: 2 });
    desenhar();
    await continuar();
    await screen.findByRole('heading', { name: 'Plano e rede' });
    const dias = screen.getByRole('radiogroup', { name: 'Dia de vencimento' });
    const dia10 = within(dias).getByRole('radio', { name: 'Dia 10' });
    expect(dia10.getAttribute('aria-checked')).toBe('true');
    expect(dia10.tabIndex).toBe(0);
    expect(within(dias).getByRole('radio', { name: 'Dia 20' }).tabIndex).toBe(-1);
    fireEvent.keyDown(dia10, { key: 'ArrowRight' });
    const dia20 = within(dias).getByRole('radio', { name: 'Dia 20' });
    expect(dia20.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(dia20);
    const formas = screen.getByRole('radiogroup', { name: 'Forma de cobrança' });
    expect(within(formas).getByRole('radio', { name: 'Boleto + PIX' }).getAttribute('aria-checked')).toBe('true');
    // a legenda do "Cobrar pelo painel?" esta ligada ao grupo
    expect(screen.getByRole('radiogroup', { name: 'Cobrar pelo painel?' }).getAttribute('aria-describedby')).toBe('nc-plano-cobrar-legenda');
  });

  it('erro do segmentado vai para o aria-describedby', () => {
    render(<Segmentado rotulo="Dia" id="nc-x" opcoes={[{ valor: 1, rotulo: 'Um' }]} valor={null} onEscolher={() => {}} erro="Escolha o dia." legendaId="leg" />);
    const g = screen.getByRole('radiogroup', { name: 'Dia' });
    expect(g.getAttribute('aria-describedby')).toBe('nc-x-erro leg');
    expect(g.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById('nc-x-erro').textContent).toBe('Escolha o dia.');
    expect(screen.getByRole('radio', { name: 'Um' }).tabIndex).toBe(0);
  });

  it('sem financeiro.ver nem cliente.cadastrar a lista de planos nem é pedida', async () => {
    // a tela em si pede cliente.cadastrar; aqui o 403 do servidor (backend sem a A3)
    servir({ '/api/planos': () => Promise.reject(erroHttp(403, { codigo: 'sem_permissao' })) });
    rascunhoNoConferir({ passo: 2 });
    desenhar();
    await continuar();
    expect(await screen.findByText(/A lista de planos não foi liberada para você/)).toBeTruthy();
  });

  it('voltar do Conferir zera a prévia: ao reentrar, "Criar" só habilita com a prévia nova', async () => {
    rascunhoNoConferir();
    let n = 0;
    let soltarSegunda;
    postMock.mockImplementation(() => {
      n += 1;
      if (n === 1) return Promise.resolve(SIMULAR_OK);
      return new Promise((r) => { soltarSegunda = r; });
    });
    desenhar();
    await continuar();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Criar cliente' }).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    await screen.findByRole('heading', { name: 'Plano e rede' });
    avancar();
    await waitFor(() => expect(n).toBe(2));
    expect(screen.getByRole('button', { name: 'Criar cliente' }).disabled).toBe(true);
    soltarSegunda(SIMULAR_OK);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Criar cliente' }).disabled).toBe(false));
  });

  it('ViaCEP: resposta velha não apaga o status da busca mais nova', async () => {
    const soltar = [];
    globalThis.fetch = vi.fn().mockImplementation(() => new Promise((r) => { soltar.push(r); }));
    await irParaOnde();
    digitar('CEP', '50000000');
    fireEvent.blur(screen.getByLabelText('CEP'));
    digitar('CEP', '51111111');
    fireEvent.blur(screen.getByLabelText('CEP'));
    await waitFor(() => expect(soltar.length).toBe(2));
    soltar[0](resposta({ ...VIACEP, logradouro: 'Rua velha' }));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText('Buscando o endereço…')).toBeTruthy();
    soltar[1](resposta({ ...VIACEP, logradouro: 'Rua nova' }));
    await waitFor(() => expect(screen.getByLabelText('Rua').value).toBe('Rua nova'));
  });

  it('radiogroup: Home/End vão para a primeira/última e o grupo diz que é obrigatório', () => {
    const escolhido = vi.fn();
    const opcoes = [{ valor: 'a', rotulo: 'A' }, { valor: 'b', rotulo: 'B' }, { valor: 'c', rotulo: 'C' }];
    render(<Segmentado rotulo="Grupo" id="nc-g" opcoes={opcoes} valor="b" onEscolher={escolhido} obrigatorio />);
    const g = screen.getByRole('radiogroup', { name: 'Grupo' });
    expect(g.getAttribute('aria-required')).toBe('true');
    fireEvent.keyDown(screen.getByRole('radio', { name: 'B' }), { key: 'End' });
    expect(escolhido).toHaveBeenLastCalledWith('c');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'C' }));
    fireEvent.keyDown(screen.getByRole('radio', { name: 'B' }), { key: 'Home' });
    expect(escolhido).toHaveBeenLastCalledWith('a');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'A' }));
    fireEvent.keyDown(screen.getByRole('radio', { name: 'A' }), { key: 'ArrowLeft' });
    expect(escolhido).toHaveBeenLastCalledWith('c');
    fireEvent.keyDown(screen.getByRole('radio', { name: 'A' }), { key: 'x' });
    expect(escolhido).toHaveBeenCalledTimes(3);
  });

  it('os grupos de escolha do passo 3 são obrigatórios', async () => {
    rascunhoNoConferir({ passo: 2 });
    desenhar();
    await continuar();
    await screen.findByRole('heading', { name: 'Plano e rede' });
    for (const nome of ['Dia de vencimento', 'Forma de cobrança', 'Cobrar pelo painel?']) {
      expect(screen.getByRole('radiogroup', { name: nome }).getAttribute('aria-required')).toBe('true');
    }
  });

  it('hook: sair do passo 4 zera a prévia na hora (o primeiro render da volta já sai sem "Criar" habilitado)', async () => {
    postMock.mockResolvedValue(SIMULAR_OK);
    const { result } = renderHook(() => useWizardNovoCliente({ guardarRascunho: false, popTopo: 'JME' }));
    const preencher = {
      'quem.nome': 'Maria da Silva', 'quem.cpfcnpj': CPF, 'quem.celular': '81999990000',
      'onde.cep': '50000000', 'onde.logradouro': 'Rua A', 'onde.bairro': 'Centro', 'onde.cidade': 'Recife', 'onde.pop_id': '1',
      'plano.plano_id': 'p1', 'plano.vencimento_dia': 10,
    };
    act(() => { result.current.setVarios(preencher); });
    await waitFor(() => expect(result.current.listas.planos.estado).toBe('ok'));
    for (let i = 0; i < 3; i++) await act(async () => { await result.current.avancar(); });
    expect(result.current.passo).toBe(3);
    await waitFor(() => expect(result.current.podeCriar).toBe(true));
    act(() => { result.current.voltar(); });
    expect(result.current.passo).toBe(2);
    expect(result.current.simulacao).toEqual({ estado: 'parado', dados: null, erro: null });
    expect(result.current.podeCriar).toBe(false);
  });
});


describe('Novo cliente — ofertados e lista negra (fatia A5)', () => {
  it('dias e fidelidades vêm do servidor: o dia padrão sai da lista nova e a fidelidade vira escolha', async () => {
    servir({
      '/api/cadastro/vencimentos': () => Promise.resolve({ ok: true, dias: [5, 15], padrao: false }),
      '/api/cadastro/fidelidades': () => Promise.resolve({ ok: true, itens: [{ id: 'f1', nome: 'Fid 12', meses: 12, multa_centavos: 30000, ativo: true }, { id: 'f2', nome: 'Velha', meses: 6, ativo: false }] }),
    });
    rascunhoNoConferir({ passo: 2 }, { 'plano.vencimento_dia': '' });
    desenhar();
    await continuar();
    await screen.findByRole('heading', { name: 'Plano e rede' });
    const grupo = await screen.findByRole('radiogroup', { name: 'Dia de vencimento' });
    await waitFor(() => expect(within(grupo).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Dia 5', 'Dia 15']));
    await waitFor(() => expect(within(grupo).getByRole('radio', { name: 'Dia 5' }).getAttribute('aria-checked')).toBe('true'));
    fireEvent.click(screen.getByRole('button', { name: /Avançado/ }));
    const fid = screen.getByLabelText(/Fidelidade/);
    expect(fid.tagName).toBe('SELECT');
    expect([...fid.options].map((o) => o.textContent)).toEqual(['Sem fidelidade', expect.stringMatching(/Fid 12 · 12 meses · multa R\$\s?300,00/)]);
    fireEvent.change(fid, { target: { value: '12' } });
    postMock.mockResolvedValue(SIMULAR_OK);
    avancar();
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    expect(postMock.mock.calls[0][1].plano).toMatchObject({ vencimento_dia: 5, avancado: { fidelidade_meses: 12 } });
  });

  it('backend sem as rotas (404): dias de sempre e fidelidade livre', async () => {
    rascunhoNoConferir({ passo: 2 });
    desenhar();
    await continuar();
    await screen.findByRole('heading', { name: 'Plano e rede' });
    const grupo = screen.getByRole('radiogroup', { name: 'Dia de vencimento' });
    expect(within(grupo).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Dia 10', 'Dia 20', 'Dia 30']);
    fireEvent.click(screen.getByRole('button', { name: /Avançado/ }));
    expect(screen.getByLabelText(/Fidelidade/).tagName).toBe('INPUT');
  });

  it('CPF na lista negra: a frase do bloqueio no campo e o Avançar barrado', async () => {
    servir({ '/api/cadastro/clientes/verificar': () => Promise.resolve({ ok: true, valido: true, existentes: [], existe: false, lista_negra: true, bloqueado: true }) });
    desenhar();
    await preencherQuem();
    fireEvent.blur(screen.getByLabelText('CPF'));
    expect(await screen.findByText('Bloqueado para cadastro novo.')).toBeTruthy();
    avancar();
    expect(await screen.findByText(/bloqueado para cadastro novo \(lista negra\)\. Fale com o dono\./)).toBeTruthy();
    expect(tituloPasso()).toBe('Quem');
  });

  it('409 bloqueado_cadastro no criar aponta para o CPF', () => {
    return import('../utils/novoCliente').then(({ interpretarErro }) => {
      const i = interpretarErro(erroHttp(409, { codigo: 'bloqueado_cadastro', erro: 'CPF/CNPJ bloqueado para novo cadastro (lista negra). Fale com o dono.' }));
      expect(i).toMatchObject({ tipo: 'bloqueado', erros: [{ campo: 'quem.cpfcnpj', passo: 0 }] });
      expect(i.mensagem).toMatch(/lista negra/);
    });
  });
});

describe('Novo cliente — revisão do PR #52', () => {
  it('fidelidade fora dos modelos oferecidos sai do formulário (o select não mente)', async () => {
    servir({ '/api/cadastro/fidelidades': () => Promise.resolve({ ok: true, itens: [{ id: 'f1', nome: 'Fid 12', meses: 12, ativo: true }] }) });
    rascunhoNoConferir({ passo: 2 }, { 'plano.avancado.fidelidade_meses': '7' });
    desenhar();
    await continuar();
    await screen.findByRole('heading', { name: 'Plano e rede' });
    fireEvent.click(screen.getByRole('button', { name: /Avançado/ }));
    await waitFor(() => expect(screen.getByLabelText(/Fidelidade/).tagName).toBe('SELECT'));
    await waitFor(() => expect(screen.getByLabelText(/Fidelidade/).value).toBe(''));
    postMock.mockResolvedValue(SIMULAR_OK);
    avancar();
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    expect(postMock.mock.calls[0][1].plano.avancado.fidelidade_meses).toBeUndefined();
  });
});
