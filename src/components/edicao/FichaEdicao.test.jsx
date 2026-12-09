import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const getMock = vi.fn();
vi.mock('../../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: vi.fn(), patch: vi.fn() },
  getToken: () => 'tk',
}));

let eu = { nome: 'Dono', acesso_total: true, permissoes: [] };
vi.mock('../../contexts/AuthContext', () => ({
  useEu: () => eu,
  usePode: () => () => true,
}));

import { FichaCliente } from '../clientes/FichaCliente';
import { esquecerEstadoCadastro } from '../../hooks/useCadastroEstado';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });

const FICHA_SGP = {
  cliente: { id: '55', nome: 'Ana (cópia)', cpfcnpj: '52998224725', telefones: ['81999990000'] },
  contrato: { id: '101', pop: 'JME-PE', plano: 'Fibra 300', status: 'Ativo', login: 'ana.souza', logins: ['ana.souza'] },
  outros_contratos: [], cobrado_pelo_painel: false,
  financeiro: { disponivel: false, motivo: 'sgp_desligado' },
  conexao: { disponivel: false, motivo: 'sgp_desligado' },
  tipo: 'fibra', onu: { disponivel: false, motivo: 'olt_desligada' }, onu_sgp: null,
};
const FICHA_PROPRIA = {
  origem: 'cadastro_proprio',
  cliente: { id: '55', nome: 'Ana Souza' },
  contrato: { id: '101', pop: 'JME-PE', plano: 'Fibra 300', status: 'novo', login: 'ana.souza', logins: ['ana.souza'] },
  servicos: [], outros_contratos: [], cobrado_pelo_painel: false,
  financeiro: { disponivel: false, motivo: 'cadastro_proprio' },
  conexao: { disponivel: false, motivo: 'cadastro_proprio' },
  tipo: 'fibra', onu: { disponivel: false, motivo: 'cadastro_proprio' }, onu_sgp: null,
};
const CONTRATO = {
  id: '101', cliente_id: '55', versao: 3, status: 'ativo', autoridade_registro: 'nosso', autoridade_rede: 'sgp',
  plano_nome: 'Fibra 300', vencimento_dia: 10, transicoes_possiveis: [], servicos: [{ id: 's1', versao: 1, login: 'ana.souza', autoridade_rede: 'sgp' }],
};
const CLIENTE = {
  id: '55', versao: 4, nome: 'Ana Souza', tipo: 'PF', cpfcnpj: '52998224725', registro_editavel: true,
  contatos_lista: [{ tipo: 'celular', valor: '81999990000', nome: null, avisos: ['cobranca'] }],
};
const ALERTA = { id: 'a1', texto: 'Cachorro bravo no portão', tipo: 'ocorrencia', alerta: { inicio: '2026-12-01', fim: null }, usuario_nome: 'Dono', criado_em: '2026-12-06T15:00:00Z' };

function servir({ ficha = FICHA_SGP, cadastro = 'ok', cliente = CLIENTE, alertas = [ALERTA] } = {}) {
  getMock.mockImplementation((url) => {
    if (url === '/api/gestao/cliente/101') return Promise.resolve(ficha);
    if (cadastro !== 'ok' && url.startsWith('/api/cadastro')) return Promise.reject(erroHttp(cadastro, { codigo: 'cadastro_desligado' }));
    if (url === '/api/cadastro/contratos/101') return Promise.resolve({ ok: true, contrato: CONTRATO });
    if (url === '/api/cadastro/clientes/55') return Promise.resolve({ ok: true, cliente, contratos: [CONTRATO] });
    if (url.startsWith('/api/cadastro/clientes/55/anotacoes')) return Promise.resolve({ ok: true, itens: [ALERTA, { id: 'a2', texto: 'Pediu boleto', tipo: 'financeiro', alerta: null }], alertas });
    if (url.startsWith('/api/cadastro/contratos/101/status')) return Promise.resolve({ ok: true, historico: [] });
    if (url === '/api/cadastro/estado') return Promise.resolve({ ok: true, ligado: true, transicoes: {}, ponte_status: [] });
    return Promise.reject(erroHttp(404));
  });
}

const onAba = vi.fn();
const onFechar = vi.fn();
const abrir = (aba = 'resumo') => render(
  <MemoryRouter><FichaCliente id="101" aba={aba} onAba={onAba} onFechar={onFechar} /></MemoryRouter>,
);

beforeEach(() => {
  getMock.mockReset();
  onAba.mockReset();
  onFechar.mockReset();
  esquecerEstadoCadastro();
  eu = { nome: 'Dono', acesso_total: true, permissoes: [] };
});
afterEach(cleanup);

describe('ficha — anotacao com alerta', () => {
  it('abre a ficha em qualquer aba com a faixa do alerta; "Ver anotações" leva para Dados', async () => {
    servir();
    abrir('resumo');
    const faixa = await screen.findByRole('alert');
    expect(within(faixa).getByText('Cachorro bravo no portão')).toBeTruthy();
    expect(within(faixa).getByText(/Alerta sem data para acabar/)).toBeTruthy();
    fireEvent.click(within(faixa).getByRole('button', { name: 'Ver anotações' }));
    expect(onAba).toHaveBeenCalledWith('dados');
  });
  it('sem alerta valendo: sem faixa', async () => {
    servir({ alertas: [] });
    abrir('dados');
    expect(await screen.findByText('Pediu boleto')).toBeTruthy();
    expect(screen.queryByText('Anotação com alerta')).toBeNull();
  });
});

describe('ficha — aba Dados', () => {
  it('com o nosso cadastro: blocos editaveis (nome do nosso registro no cabecalho) e anotacoes', async () => {
    servir();
    abrir('dados');
    expect(await screen.findByRole('button', { name: 'Editar Dados pessoais' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Editar Contatos' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Ana Souza' })).toBeTruthy();
    expect(screen.getByRole('form', { name: 'Nova anotação' })).toBeTruthy();
    expect(screen.queryByText('Contato e endereço')).toBeNull();
  });
  it('cliente do SGP (POP do socio): so leitura, mas anotacao continua', async () => {
    servir({ cliente: { ...CLIENTE, registro_editavel: false } });
    abrir('dados');
    expect((await screen.findAllByText(/Registro no SGP \(POP do sócio\)/)).length).toBe(3);
    expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull();
    expect(screen.getByRole('form', { name: 'Nova anotação' })).toBeTruthy();
  });
  it('cadastro desligado (503): a aba fica como era (copia do SGP), sem faixa nem blocos', async () => {
    servir({ cadastro: 503 });
    abrir('dados');
    expect(await screen.findByText('Contato e endereço')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull();
    expect(screen.queryByText('Anotações')).toBeNull();
  });
});

describe('ficha de contrato so do nosso cadastro (origem cadastro_proprio)', () => {
  it('sem as abas da copia do SGP (ONU, Financeiro) e sem as secoes da copia', async () => {
    servir({ ficha: FICHA_PROPRIA, alertas: [] });
    abrir('conexao');
    const abas = await screen.findByRole('tablist', { name: 'Seções da ficha' });
    const nomes = within(abas).getAllByRole('tab').map((t) => t.textContent);
    expect(nomes).not.toContain('ONU');
    expect(nomes).not.toContain('Financeiro');
    expect(nomes).toContain('Conexão');
    expect(await screen.findByText(/o SGP ainda não tem este login/)).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Editar Serviço e rede' })).toBeTruthy();
  });
  it('Resumo diz o motivo em frase, nao o codigo', async () => {
    servir({ ficha: FICHA_PROPRIA, alertas: [] });
    abrir('resumo');
    expect((await screen.findAllByText(/Contrato do nosso cadastro: o SGP ainda não tem este dado/)).length).toBeGreaterThan(0);
  });
  it('aba Contrato: blocos do nosso cadastro sem a secao da copia', async () => {
    servir({ ficha: FICHA_PROPRIA, alertas: [] });
    abrir('contrato');
    expect(await screen.findByRole('button', { name: 'Editar Contrato' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Editar Plano e cobrança' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Contrato e plano')).toBeNull());
  });
});

describe('ficha com edicao aberta (revisao do PR #47)', () => {
  it('Escape, X e veu perguntam antes de fechar; sem edicao aberta fecham direto', async () => {
    servir({ alertas: [] });
    abrir('dados');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onFechar).toHaveBeenCalledTimes(1);
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Dados pessoais' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Fechar ficha' }));
    expect(confirmar).toHaveBeenCalledTimes(2);
    expect(onFechar).toHaveBeenCalledTimes(1);
    confirmar.mockReturnValue(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onFechar).toHaveBeenCalledTimes(2);
    confirmar.mockRestore();
  });
});

describe('marca de edicao aberta (revisao 2 do PR #47)', () => {
  it('formulario de anotacao vazio nao pergunta; com texto, pergunta', async () => {
    servir({ alertas: [] });
    abrir('dados');
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const form = await screen.findByRole('form', { name: 'Nova anotação' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(confirmar).not.toHaveBeenCalled();
    expect(onFechar).toHaveBeenCalledTimes(1);
    fireEvent.change(within(form).getByLabelText('Nova anotação'), { target: { value: 'portão quebrado' } });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(onFechar).toHaveBeenCalledTimes(1);
    confirmar.mockRestore();
  });
});
