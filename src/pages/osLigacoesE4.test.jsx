// Fatia E4 (issue #22): OS ligada ao cadastro (wizard), recolhimento, comodato,
// acoes de rede com os_id / exige_os, diagnostico da ONU na OS de reparo e
// revisao de fotos dispensadas. Um bloco por cenario Gherkin da issue.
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
vi.mock('../hooks/useAcompanharJob', () => ({
  useAcompanharJob: (inicial, _base, aoTerminar) => {
    React.useEffect(() => {
      if (inicial?.estado === 'confirmado') aoTerminar?.(inicial);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    return { job: inicial, segundos: 0 };
  },
}));

let permissoes = null;
let eu = { id: 'tec1', nome: 'Tito', acesso_total: false };
vi.mock('../contexts/AuthContext', () => ({
  usePode: () => (p) => {
    if (permissoes === null) return true;
    return Array.isArray(p) ? p.some((x) => permissoes.includes(x)) : permissoes.includes(p);
  },
  useEu: () => eu,
}));

import { PageNovoCliente } from './novoCliente';
import { PageCadastro } from './cadastro';
import { PageOs } from './os';
import { ConexaoAgora } from '../components/acoes/ConexaoAgora';
import { esquecerEstadoCadastro } from '../hooks/useCadastroEstado';
import { esquecerEstadoOs } from '../hooks/useOsEstado';
import { esquecerFilaFotos } from '../hooks/useFotosOs';
import { hojeBrt } from '../utils/os';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });
const HOJE = hojeBrt();
const CPF = '529.982.247-25';

const ESTADO_CAD = { ok: true, ligado: true, ponte_sgp_status: false, ponte_status: [], transicoes: {} };
const SIMULAR_OK = {
  ok: true, pode_criar: true, erros: [], avisos: [], duplicados: [], vencimentos: [10, 20, 30],
  login: { pedido: 'maria.teste', sugestao: 'maria.teste', disponivel: true },
  previa: {
    contrato: { status: 'novo', plano_nome: 'Fibra 200' }, servico: { login: 'maria.teste' }, cobranca: null,
    rede: { autoridade_rede: 'sgp', aplicar_no_sgp: { descricao: 'Criar login no SGP' } },
  },
};

const umaOs = (id, extra = {}) => ({
  id, numero: 'OS-2026-000042', status: 'em_execucao', em_aberto: true, prioridade: 'normal', motivo: 'instalacao',
  cliente_nome: 'Cliente Teste', contrato_id: '900', ocorrencia_id: 'o1', protocolo: '2026-000042',
  endereco: { logradouro: 'Rua Exemplo', numero: '10', bairro: 'Centro', cidade: 'Cidade', uf: 'PE' },
  contato: { nome: 'Contato Teste', telefone: '81900000000' },
  tecnico_id: 'tec1', tecnico_nome: 'Tito', auxiliares: [], auxiliares_nomes: [], equipe: ['tec1'],
  agenda: { data: HOJE, janela: 'manha', hora: null }, agenda_data: HOJE, versao: 4, fotos_total: 0, fotos_por_item: {}, ...extra,
});

const PREVIA_REDE = {
  ok: true,
  contrato: { id: '900', pop: 'JME-PE', popId: '1', cliente: 'Cliente Teste' },
  login: 'cliente.teste', logins: ['cliente.teste'],
  onu: { onuId: '77', serial: '485754430A1B2C3D', slot: 0, pon: 3, login: 'cliente.teste', rx: -19.9 },
  sessao: { disponivel: true, online: true, desde: '2026-12-10T10:00:00Z', ip: '100.64.0.9', mac: 'AA:AA:AA:AA:AA:AA', nas: 'nas-jme', sessoes: 1 },
  servico: { disponivel: true, id: '555', mac: '11:22:33:44:55:66' },
  exige_os: ['rede.autorizar_onu', 'rede.reset_onu', 'rede.desautorizar_onu', 'rede.trocar_mac'],
  acoes: {
    derrubar: { estado: 'pode', motivo: null },
    reset: { estado: 'pode', motivo: null },
    mac: { estado: 'pode', motivo: null },
    desautorizar: { estado: 'pode', motivo: null },
    autorizar: { estado: 'nao', motivo: 'ja_tem_onu' },
    senha: { estado: 'nao', motivo: 'sem_permissao' },
  },
};

function servir(mapa = {}) {
  getMock.mockImplementation((url) => {
    const base = url.split('?')[0];
    return mapa[base] ? mapa[base](url) : Promise.reject(erroHttp(404));
  });
}

const desenhar = (url) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route element={<Outlet context={{ pop: 'JME' }} />}>
        <Route path="/painel/clientes/novo" element={<PageNovoCliente />} />
        <Route path="/painel/cadastro" element={<PageCadastro />} />
        <Route path="/painel/os" element={<PageOs />} />
      </Route>
      <Route path="/painel/clientes" element={<div>clientes</div>} />
    </Routes>
  </MemoryRouter>,
);

async function avancarWizardAteConferir() {
  const digitar = (rotulo, valor) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
  const avancar = () => fireEvent.click(screen.getByRole('button', { name: /Avançar/ }));

  await screen.findByRole('heading', { name: 'Quem' });
  digitar('Nome completo', 'Maria Teste');
  digitar('CPF', CPF);
  digitar('Celular (WhatsApp)', '81900001111');
  avancar();

  await screen.findByRole('heading', { name: 'Onde' });
  digitar('CEP', '50000000');
  digitar('Rua', 'Rua Exemplo');
  digitar('Bairro', 'Centro');
  digitar('Cidade', 'Cidade');
  await waitFor(() => expect(screen.getByLabelText('POP').value).toBe('1'));
  avancar();

  await screen.findByRole('heading', { name: 'Plano e rede' });
  await waitFor(() => expect(screen.getByLabelText('Plano').disabled).toBe(false));
  fireEvent.change(screen.getByLabelText('Plano'), { target: { value: 'p1' } });
  avancar();

  await screen.findByRole('heading', { name: 'Conferir' });
  await waitFor(() => expect(screen.getByRole('button', { name: /Criar cliente/ }).disabled).toBe(false));
}

beforeEach(() => {
  window.scrollTo = vi.fn();
  getMock.mockReset();
  postMock.mockReset();
  localStorage.clear();
  esquecerEstadoCadastro();
  esquecerEstadoOs();
  esquecerFilaFotos();
  permissoes = null;
  eu = { id: 'tec1', nome: 'Tito', acesso_total: false };
});
afterEach(cleanup);

describe('Cenário: Instalação pelo wizard', () => {
  it('com OS ligada, concluir o cadastro com "agendar instalação" mostra a OS criada com link para ela', async () => {
    servir({
      '/api/cadastro/estado': () => Promise.resolve(ESTADO_CAD),
      '/api/gestao/pops': () => Promise.resolve({ pops: [{ id: 1, nome: 'JME-PE' }] }),
      '/api/planos': () => Promise.resolve({ planos: [{ id: 'p1', nome: 'Fibra 200', valor_centavos: 9990 }] }),
      '/api/cadastro/clientes/verificar': () => Promise.resolve({ ok: true, valido: true, existentes: [], existe: false }),
      '/api/cadastro/sugerir-login': () => Promise.resolve({ ok: true, sugestao: 'maria.teste', conferido: null }),
      '/api/atendimento/os': () => Promise.resolve({ ok: true, itens: [], proximo: null }),
      '/api/atendimento/os/tecnicos': () => Promise.resolve({ ok: true, tecnicos: [{ id: 'tec1', nome: 'Tito' }] }),
    });
    postMock.mockImplementation((url) => {
      if (url.endsWith('/simular')) return Promise.resolve(SIMULAR_OK);
      if (url === '/api/cadastro/clientes') {
        return Promise.resolve({
          ok: true, repetido: false, cliente_id: 'n1', contrato_id: 'k1', servico_id: 'sv1', login: 'maria.teste', status: 'novo',
          cobranca: null, rede: { estado: 'aplicar_no_sgp' },
          instalacao: {
            ok: true, repetido: false,
            os: { id: 'os-inst-1', numero: 'OS-2026-000100', status: 'aberta' },
            ocorrencia: { id: 'oc-1', protocolo: '2026-000100' },
            sobreposicao: [],
          },
        });
      }
      return Promise.reject(erroHttp(404));
    });

    desenhar('/painel/clientes/novo');
    await avancarWizardAteConferir();

    const marcar = await screen.findByLabelText(/Agendar instalação/);
    fireEvent.click(marcar);
    fireEvent.click(screen.getByRole('button', { name: /Criar cliente/ }));

    expect(await screen.findByText('Cliente criado')).toBeTruthy();
    const [, corpoCriacao] = postMock.mock.calls.find(([u]) => u === '/api/cadastro/clientes');
    expect(corpoCriacao.instalacao).toBe(true);

    expect(screen.getAllByText(/OS-2026-000100/).length).toBeGreaterThan(0);
    const link = screen.getByRole('link', { name: /Abrir OS/ });
    expect(link.getAttribute('href')).toBe('/painel/os?status=todas&os=os-inst-1');
  });

  it('quando a OS de instalacao falha sem desfazer o cadastro, oferece gerar depois pelo contrato', async () => {
    servir({
      '/api/cadastro/estado': () => Promise.resolve(ESTADO_CAD),
      '/api/gestao/pops': () => Promise.resolve({ pops: [{ id: 1, nome: 'JME-PE' }] }),
      '/api/planos': () => Promise.resolve({ planos: [{ id: 'p1', nome: 'Fibra 200', valor_centavos: 9990 }] }),
      '/api/cadastro/clientes/verificar': () => Promise.resolve({ ok: true, valido: true, existentes: [], existe: false }),
      '/api/cadastro/sugerir-login': () => Promise.resolve({ ok: true, sugestao: 'maria.teste', conferido: null }),
      '/api/atendimento/os': () => Promise.resolve({ ok: true, itens: [], proximo: null }),
      '/api/atendimento/os/tecnicos': () => Promise.resolve({ ok: true, tecnicos: [] }),
    });
    postMock.mockImplementation((url) => {
      if (url.endsWith('/simular')) return Promise.resolve(SIMULAR_OK);
      if (url === '/api/cadastro/clientes') {
        return Promise.resolve({
          ok: true, cliente_id: 'n1', contrato_id: 'k1', login: 'maria.teste', status: 'novo',
          instalacao: { ok: false, status: 500, codigo: 'falhou', erro: 'Falha temporária' },
        });
      }
      if (url === '/api/atendimento/contratos/k1/instalacao') {
        return Promise.resolve({ ok: true, repetido: false, os: { id: 'os-retry', numero: 'OS-2026-000101', status: 'aberta' }, ocorrencia: { id: 'oc2', protocolo: '2026-000101' }, sobreposicao: [] });
      }
      return Promise.reject(erroHttp(404));
    });

    desenhar('/painel/clientes/novo');
    await avancarWizardAteConferir();
    fireEvent.click(await screen.findByLabelText(/Agendar instalação/));
    fireEvent.click(screen.getByRole('button', { name: /Criar cliente/ }));

    expect(await screen.findByText(/Falha temporária/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Gerar OS de instalação agora' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith(
      '/api/atendimento/contratos/k1/instalacao',
      expect.objectContaining({ chave: expect.stringMatching(/^inst-/) }),
      20000,
    ));
    expect(await screen.findByRole('link', { name: /Abrir OS/ })).toBeTruthy();
  });
});

describe('Cenário: OS desligada', () => {
  it('wizard e recolhimento ficam exatamente como antes quando a API responde os_desligada', async () => {
    servir({
      '/api/cadastro/estado': () => Promise.resolve(ESTADO_CAD),
      '/api/gestao/pops': () => Promise.resolve({ pops: [{ id: 1, nome: 'JME-PE' }] }),
      '/api/planos': () => Promise.resolve({ planos: [{ id: 'p1', nome: 'Fibra 200', valor_centavos: 9990 }] }),
      '/api/cadastro/clientes/verificar': () => Promise.resolve({ ok: true, valido: true, existentes: [], existe: false }),
      '/api/cadastro/sugerir-login': () => Promise.resolve({ ok: true, sugestao: 'maria.teste', conferido: null }),
      '/api/atendimento/os': () => Promise.reject(erroHttp(404, { codigo: 'os_desligada' })),
      '/api/cadastro/recolhimentos': () => Promise.resolve({
        ok: true,
        itens: [{ id: 'rec1', contrato_id: '101', estado: 'aberto', equipamentos: [{ serial: 'ZTEG1' }], criado_em: '2026-12-10T10:00:00Z' }],
      }),
    });
    postMock.mockImplementation((url) => {
      if (url.endsWith('/simular')) return Promise.resolve(SIMULAR_OK);
      if (url === '/api/cadastro/clientes') {
        return Promise.resolve({ ok: true, cliente_id: 'n1', contrato_id: 'k1', login: 'maria.teste', status: 'novo' });
      }
      return Promise.reject(erroHttp(404));
    });

    desenhar('/painel/clientes/novo');
    await avancarWizardAteConferir();
    expect(screen.queryByLabelText(/Agendar instalação/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Criar cliente/ }));
    await screen.findByText('Cliente criado');
    const [, corpoCriacao] = postMock.mock.calls.find(([u]) => u === '/api/cadastro/clientes');
    expect('instalacao' in corpoCriacao).toBe(false);

    cleanup();
    desenhar('/painel/cadastro?aba=recolhimentos');
    expect(await screen.findByText(/ZTEG1/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Gerar OS de retirada/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Equipamento recolhido' })).toBeTruthy();
  });
});

describe('Recolhimento com OS ligada: gerar OS de retirada', () => {
  it('abre a folha, chama POST /recolhimentos/:id/os e mostra a OS criada com link', async () => {
    servir({
      '/api/cadastro/estado': () => Promise.resolve(ESTADO_CAD),
      '/api/atendimento/os': () => Promise.resolve({ ok: true, itens: [], proximo: null }),
      '/api/atendimento/os/tecnicos': () => Promise.resolve({ ok: true, tecnicos: [{ id: 'tec1', nome: 'Tito' }] }),
      '/api/cadastro/recolhimentos': () => Promise.resolve({
        ok: true,
        itens: [{ id: 'rec1', contrato_id: '101', pop_id: '1', estado: 'aberto', equipamentos: [{ serial: 'ZTEG1' }], criado_em: '2026-12-10T10:00:00Z' }],
      }),
    });
    postMock.mockResolvedValue({
      ok: true, repetido: false,
      os: { id: 'os-ret-1', numero: 'OS-2026-000200', status: 'aberta' },
      ocorrencia: { id: 'oc-ret-1', protocolo: '2026-000200' },
      sobreposicao: [],
    });

    desenhar('/painel/cadastro?aba=recolhimentos');
    fireEvent.click(await screen.findByRole('button', { name: 'Gerar OS de retirada' }));
    const folha = await screen.findByRole('dialog', { name: 'Gerar OS de retirada' });
    fireEvent.click(within(folha).getByRole('button', { name: 'Gerar OS de retirada' }));

    await waitFor(() => expect(postMock).toHaveBeenCalledWith(
      '/api/atendimento/recolhimentos/rec1/os',
      expect.objectContaining({ chave: expect.stringMatching(/^rec-/) }),
      20000,
    ));
    expect(await screen.findByText(/OS de retirada OS-2026-000200 gerada/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Abrir OS/ }).getAttribute('href')).toBe('/painel/os?status=todas&os=os-ret-1');
  });
});

describe('Cenário: Comodato na conclusão', () => {
  it('conclui instalacao com serial da ONU: exibe o registrado e transforma item que falhou em oferta "Registrar agora"', async () => {
    const os = umaOs('s1', { motivo: 'instalacao' });
    servir({
      '/api/atendimento/os': () => Promise.resolve({ ok: true, itens: [os], proximo: null }),
      '/api/atendimento/os/s1': () => Promise.resolve({ ok: true, os, eventos: [], checklist: { itens: [], faltando: [], limite_fotos: 10 } }),
    });
    postMock.mockImplementation((url) => {
      if (url === '/api/atendimento/os/s1/concluir') {
        return Promise.resolve({
          ok: true,
          os: { ...os, status: 'concluida', em_aberto: false, versao: 5, comodato_ids: ['cmd1'] },
          ocorrencia: { id: 'o1', os_em_aberto: 0, sugerir_encerrar: true },
          comodato: [
            { ok: true, repetido: false, item: { id: 'cmd1', tipo: 'onu', serial: 'ZTEG12345678' } },
            { ok: false, status: 409, codigo: 'equipamento_em_comodato', erro: 'Serial em uso em outro contrato', serial: 'ROUT9999' },
          ],
          ofertas: {
            registrar_comodato: { contrato_id: '900', itens: [{ tipo: 'roteador', serial: 'ROUT9999' }] },
          },
        });
      }
      if (url === '/api/cadastro/contratos/900/comodato') {
        return Promise.resolve({ ok: true, item: { id: 'cmd2', tipo: 'roteador', serial: 'ROUT9999' } });
      }
      return Promise.reject(erroHttp(404));
    });

    desenhar('/painel/os?os=s1');
    fireEvent.click(await screen.findByRole('button', { name: 'Concluir' }));
    const folha = await screen.findByRole('dialog', { name: 'Concluir OS-2026-000042' });

    // Preenche ONU entregue e adiciona um segundo equipamento (roteador)
    fireEvent.change(within(folha).getByLabelText('Serial'), { target: { value: 'zteg12345678' } });
    fireEvent.click(within(folha).getByRole('button', { name: /Outro equipamento/ }));
    const seriais = within(folha).getAllByLabelText('Serial');
    const tipos = within(folha).getAllByLabelText('Tipo');
    fireEvent.change(tipos[1], { target: { value: 'roteador' } });
    fireEvent.change(seriais[1], { target: { value: 'ROUT9999' } });

    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir OS' }));

    await waitFor(() => expect(postMock).toHaveBeenCalledWith(
      '/api/atendimento/os/s1/concluir',
      expect.objectContaining({
        comodato: [
          { tipo: 'onu', serial: 'ZTEG12345678' },
          { tipo: 'roteador', serial: 'ROUT9999' },
        ],
      }),
      20000,
    ));

    expect(await screen.findByText(/Comodato registrado: ONU · ZTEG12345678/)).toBeTruthy();
    expect(screen.getByText(/Não consegui registrar ROUT9999/)).toBeTruthy();
    const btnOferta = screen.getByRole('button', { name: 'Registrar agora' });
    fireEvent.click(btnOferta);

    await waitFor(() => expect(postMock).toHaveBeenCalledWith(
      '/api/cadastro/contratos/900/comodato',
      expect.objectContaining({ tipo: 'roteador', serial: 'ROUT9999', chave: expect.stringMatching(/^oscmd-/) }),
      30000,
    ));
    expect(await screen.findByText(/Comodato registrado: Roteador · ROUT9999/)).toBeTruthy();
  });

  it('OS de recolhimento mostra caixa "Equipamento devolvido" desmarcada e envia comodato_devolvido ao marcar', async () => {
    const os = umaOs('s2', {
      motivo: 'recolhimento', recolhimento_id: 'rec1', comodato_recolher_ids: ['cmd1'],
      equipamentos: [{ serial: 'ZTEG5555' }],
    });
    servir({
      '/api/atendimento/os': () => Promise.resolve({ ok: true, itens: [os], proximo: null }),
      '/api/atendimento/os/s2': () => Promise.resolve({ ok: true, os, eventos: [], checklist: { itens: [], faltando: [], limite_fotos: 10 } }),
    });
    postMock.mockResolvedValue({
      ok: true,
      os: { ...os, status: 'concluida', em_aberto: false, versao: 5 },
      ocorrencia: { id: 'o1', os_em_aberto: 0, sugerir_encerrar: true },
      recolhimento: { id: 'rec1', estado: 'concluido', comodato_devolvidos: ['cmd1'], ja_estava: null },
      ofertas: {},
    });

    desenhar('/painel/os?os=s2');
    fireEvent.click(await screen.findByRole('button', { name: 'Concluir' }));
    const folha = await screen.findByRole('dialog', { name: 'Concluir OS-2026-000042' });
    const check = within(folha).getByRole('checkbox', { name: /Equipamento devolvido/ });
    expect(check.checked).toBe(false);
    fireEvent.click(check);
    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir OS' }));

    await waitFor(() => expect(postMock).toHaveBeenCalledWith(
      '/api/atendimento/os/s2/concluir',
      expect.objectContaining({ comodato_devolvido: true }),
      20000,
    ));
    expect(await screen.findByText(/Recolhimento concluído · 1 equipamento devolvido/)).toBeTruthy();
  });
});

describe('Cenário: Ação de rede dentro da OS (exige_os, os_id, job_rede e diagnóstico)', () => {
  it('com exige_os ligado: ficha manda "abra pela OS"; dentro da OS funciona, envia os_id e exibe job_rede + diagnostico', async () => {
    // 1. Na ficha do cliente (sem osId): reset/mac/desautorizar travam com "abra pela OS", derrubar continua livre
    servir({ '/api/rede/servico/900': () => Promise.resolve(PREVIA_REDE) });
    render(<MemoryRouter><ConexaoAgora contratoId="900" /></MemoryRouter>);
    const btnDerrubarFicha = await screen.findByRole('button', { name: 'Derrubar sessão' });
    const btnResetFicha = screen.getByRole('button', { name: 'Reiniciar ONU' });
    expect(btnDerrubarFicha.disabled).toBe(false);
    expect(btnResetFicha.disabled).toBe(true);
    expect(screen.getAllByText(/abra pela OS/i).length).toBeGreaterThan(0);

    cleanup();

    // 2. Dentro da gaveta da OS de reparo: diagnostico aparece, botoes funcionam, enviam os_id, linha do tempo mostra job_rede
    const osReparo = umaOs('s-rep', {
      motivo: 'reparo',
      diagnostico: {
        onu_id: '77', serial: '485754430A1B2C3D', online: false, causa: 'dying-gasp',
        rotulo: 'Faltou energia na casa do cliente', rx: -21.4, queda_duracao_s: 900,
        recomendacao: { acao: 'cliente', texto: 'Ligue antes de mandar técnico', motivo: 'ONU apagou por falta de luz.' },
        em: '2026-12-10T10:05:00Z',
      },
    });
    const eventos = [
      { id: 'j1', tipo: 'job_rede', job_id: 'job-99', acao: 'reset_onu', origem: 'fttx', alvo: { serial: '485754430A1B2C3D' }, por: { nome: 'Tito' }, em: '2026-12-10T11:00:00Z' },
    ];
    servir({
      '/api/atendimento/os': () => Promise.resolve({ ok: true, itens: [osReparo], proximo: null }),
      '/api/atendimento/os/s-rep': () => Promise.resolve({ ok: true, os: osReparo, eventos, checklist: { itens: [], faltando: [], limite_fotos: 10 } }),
      '/api/rede/servico/900': () => Promise.resolve(PREVIA_REDE),
    });
    postMock.mockResolvedValue({ ok: true, job: { id: 'job-100', estado: 'aceito' } });

    desenhar('/painel/os?os=s-rep');

    // Diagnostico da ONU na OS de reparo
    expect(await screen.findByText('Diagnóstico da ONU na abertura')).toBeTruthy();
    expect(screen.getByText(/Ligue antes de mandar técnico/)).toBeTruthy();
    expect(screen.getByText(/Faltou energia na casa do cliente/)).toBeTruthy();
    expect(screen.getByText(/dying-gasp/)).toBeTruthy();

    // Linha do tempo com evento job_rede
    expect(screen.getByText('Ação de rede: Reiniciar ONU')).toBeTruthy();
    expect(screen.getByText(/serial 485754430A1B2C3D · job job-99/)).toBeTruthy();

    // Dentro da OS, "Reiniciar ONU" esta habilitado mesmo com exige_os ligado e envia os_id
    const btnResetOs = await screen.findByRole('button', { name: 'Reiniciar ONU' });
    expect(btnResetOs.disabled).toBe(false);
    fireEvent.click(btnResetOs);
    const folhaReset = await screen.findByRole('dialog', { name: 'Reiniciar ONU' });
    fireEvent.click(within(folhaReset).getByRole('button', { name: 'Reiniciar ONU' }));

    await waitFor(() => expect(postMock).toHaveBeenCalledWith(
      '/api/fttx/operacao',
      expect.objectContaining({ comando: 'resetar', onuId: '77', phyAddr: '485754430A1B2C3D', os_id: 's-rep' }),
      30000,
    ));
  });

  it('OS com contrato interno resolve sgp_contrato_id e envia os_id em derrubar e autorizar ONU', async () => {
    const osWiz = umaOs('s-wiz', { contrato_id: 'kSgp' });
    const previaSemOnu = {
      ...PREVIA_REDE,
      contrato: { id: '100', pop: 'JME-PE', popId: '1', cliente: 'Cliente Teste' },
      onu: null,
      acoes: {
        ...PREVIA_REDE.acoes,
        reset: { estado: 'nao', motivo: 'sem_onu' },
        desautorizar: { estado: 'nao', motivo: 'sem_onu' },
        autorizar: { estado: 'pode', motivo: null },
      },
    };
    servir({
      '/api/atendimento/os': () => Promise.resolve({ ok: true, itens: [osWiz], proximo: null }),
      '/api/atendimento/os/s-wiz': () => Promise.resolve({ ok: true, os: osWiz, eventos: [], checklist: { itens: [], faltando: [], limite_fotos: 10 } }),
      '/api/cadastro/contratos/kSgp': () => Promise.resolve({ ok: true, contrato: { id: 'kSgp', sgp_contrato_id: '100' } }),
      '/api/rede/servico/100': () => Promise.resolve(previaSemOnu),
    });
    postMock.mockImplementation((url) => {
      if (url === '/api/rede/sessao/derrubar') return Promise.resolve({ ok: true, job: { id: 'j-der', estado: 'confirmado' } });
      if (url === '/api/fttx/nao-autorizadas') return Promise.resolve({ ok: true, onus: [{ phy_addr: '48575443DDDD0001', slot: 1, pon: 2, type: 'EG8145' }], ms: 100 });
      if (url === '/api/fttx/autorizar') return Promise.resolve({ ok: true, job: { id: 'j-aut', estado: 'aceito' } });
      return Promise.reject(erroHttp(404));
    });

    desenhar('/painel/os?os=s-wiz');
    // Resolveu kSgp -> 100 e carregou "Autorizar ONU" + "Derrubar sessão"
    fireEvent.click(await screen.findByRole('button', { name: 'Derrubar sessão' }));
    const folhaDer = await screen.findByRole('dialog', { name: 'Derrubar sessão' });
    fireEvent.click(within(folhaDer).getByRole('button', { name: 'Derrubar sessão' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith(
      '/api/rede/sessao/derrubar',
      expect.objectContaining({ contratoId: '100', login: 'cliente.teste', os_id: 's-wiz' }),
      30000,
    ));

    // Autorizar ONU dentro da OS tambem manda os_id
    fireEvent.click(await screen.findByRole('button', { name: 'Autorizar ONU' }));
    const folhaAut = await screen.findByRole('dialog', { name: 'Autorizar ONU' });
    fireEvent.click(within(folhaAut).getByRole('button', { name: 'Procurar ONU nova' }));
    fireEvent.click(await within(folhaAut).findByText('48575443DDDD0001'));
    fireEvent.change(within(folhaAut).getByLabelText(/Motivo/), { target: { value: 'Instalação nova' } });
    fireEvent.click(within(folhaAut).getByRole('button', { name: 'Autorizar ONU' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith(
      '/api/fttx/autorizar',
      expect.objectContaining({ serial: '48575443DDDD0001', contratoId: '100', os_id: 's-wiz' }),
      30000,
    ));
  });
});

describe('Despacho: marcar fotos como revisadas', () => {
  it('envia POST /os/:id/fotos/revisao com versao e nota, tira o badge e mostra quem revisou', async () => {
    let osAtual = umaOs('s-rev', {
      status: 'concluida', em_aberto: false, versao: 6,
      fotos_dispensadas: { itens: ['foto_potencia'], motivo: 'armazenamento caiu na visita', causa: 'falha', revisar: true },
    });
    let eventos = [];
    servir({
      '/api/atendimento/os': () => Promise.resolve({ ok: true, itens: [osAtual], proximo: null }),
      '/api/atendimento/os/s-rev': () => Promise.resolve({ ok: true, os: osAtual, eventos, checklist: { itens: [], faltando: [], limite_fotos: 10 } }),
    });
    postMock.mockImplementation((url) => {
      if (url === '/api/atendimento/os/s-rev/fotos/revisao') {
        osAtual = {
          ...osAtual, versao: 7,
          fotos_dispensadas: {
            ...osAtual.fotos_dispensadas, revisar: false,
            revisada_por: { id: 'tec1', nome: 'Tito' }, revisada_em: '2026-12-10T16:00:00Z', revisada_nota: 'Conferido por telefone',
          },
        };
        eventos = [{ id: 'ev-rev', tipo: 'fotos_revisadas', texto: 'Conferido por telefone', por: { nome: 'Tito' }, em: '2026-12-10T16:00:00Z' }];
        return Promise.resolve({ ok: true, os: osAtual });
      }
      return Promise.reject(erroHttp(404));
    });

    desenhar('/painel/os?os=s-rev');
    const gaveta = await screen.findByRole('dialog', { name: /Ordem de serviço OS-2026-000042/ });
    expect(within(gaveta).getByText('Revisar fotos')).toBeTruthy();

    fireEvent.click(within(gaveta).getByRole('button', { name: 'Marcar fotos como revisadas' }));
    const folha = await screen.findByRole('dialog', { name: 'Marcar fotos como revisadas' });
    fireEvent.change(within(folha).getByLabelText(/Nota da revisão/), { target: { value: 'Conferido por telefone' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Marcar fotos como revisadas' }));

    await waitFor(() => expect(postMock).toHaveBeenCalledWith(
      '/api/atendimento/os/s-rev/fotos/revisao',
      { versao: 6, nota: 'Conferido por telefone' },
      20000,
    ));

    await waitFor(() => expect(within(gaveta).queryByText('Revisar fotos')).toBeNull());
    expect(await within(gaveta).findByText(/Revisada por Tito.*Conferido por telefone/)).toBeTruthy();
    expect(await within(gaveta).findByText('Marcou fotos como revisadas')).toBeTruthy();
  });
});
