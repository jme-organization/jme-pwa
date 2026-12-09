import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a) },
}));

import { BlocoComodato } from './Comodato';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });
const CONTRATO = { id: '101', status: 'ativo', autoridade_registro: 'nosso', versao: 3 };
const ITENS = [
  { id: 'q1', tipo: 'onu', modelo: 'F660', serial: 'ZTEG1234', estado: 'com_cliente', versao: 1, data_entrega: '2026-12-01', valor_reposicao_centavos: 25000 },
  { id: 'q2', tipo: 'roteador', mac: 'AA:BB:CC:DD:EE:FF', estado: 'recolhimento_aberto', versao: 2 },
  { id: 'q3', tipo: 'antena', serial: 'ANT0001', estado: 'devolvido', versao: 3, devolvido_em: '2026-11-01' },
];

let permissoes;
const pode = (p) => permissoes === null || permissoes.includes(p);
function servir(itens = ITENS) {
  getMock.mockImplementation((url) => (url === '/api/cadastro/contratos/101/comodato'
    ? Promise.resolve({ ok: true, itens, com_cliente: 2 })
    : Promise.reject(erroHttp(404))));
}
const desenhar = (contrato = CONTRATO) => render(<MemoryRouter><BlocoComodato contrato={contrato} pode={pode} /></MemoryRouter>);
const item = (texto) => screen.getByText(texto).closest('li');

beforeEach(() => {
  getMock.mockReset();
  postMock.mockReset();
  permissoes = null;
  servir();
});
afterEach(cleanup);

describe('Comodato — leitura', () => {
  it('lista com situação em texto; recolhimento aberto aponta para a fila', async () => {
    desenhar();
    expect(await screen.findByText('ONU · F660 · ZTEG1234')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Comodato · 2 com o cliente/ })).toBeTruthy();
    expect(within(item('ONU · F660 · ZTEG1234')).getByText('Com o cliente')).toBeTruthy();
    expect(within(item('Roteador · AA:BB:CC:DD:EE:FF')).getByText('Recolher')).toBeTruthy();
    expect(within(item('Roteador · AA:BB:CC:DD:EE:FF')).getByRole('link', { name: /Na fila de Recolhimentos/ }).getAttribute('href')).toBe('/painel/cadastro?aba=recolhimentos');
    expect(within(item('Antena · ANT0001')).getByText('Devolvido')).toBeTruthy();
    // devolvido: sem acoes
    expect(within(item('Antena · ANT0001')).queryByRole('button')).toBeNull();
  });

  it('valor de reposição só com financeiro.ver', async () => {
    desenhar();
    expect(await screen.findByText(/reposição R\$\s?250,00/)).toBeTruthy();
    cleanup();
    permissoes = ['clientes.ver', 'cliente.editar'];
    desenhar();
    await screen.findByText('ONU · F660 · ZTEG1234');
    expect(screen.queryByText(/reposição/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Registrar/ }));
    expect(screen.queryByLabelText(/Valor de reposição/)).toBeNull();
  });

  it('sem cliente.editar ou registro do SGP: só leitura', async () => {
    permissoes = ['clientes.ver'];
    desenhar();
    await screen.findByText('ONU · F660 · ZTEG1234');
    expect(screen.queryByRole('button', { name: /Registrar|Pedir recolhimento|Dar baixa/ })).toBeNull();
    cleanup();
    permissoes = null;
    desenhar({ ...CONTRATO, autoridade_registro: 'sgp' });
    await screen.findByText('ONU · F660 · ZTEG1234');
    expect(screen.queryByRole('button', { name: /Registrar|Pedir recolhimento|Dar baixa/ })).toBeNull();
  });

  it('backend sem a rota (404): o bloco some', async () => {
    getMock.mockRejectedValue(erroHttp(404));
    const { container } = desenhar();
    await waitFor(() => expect(getMock).toHaveBeenCalled());
    expect(container.querySelector('.ed-bloco')).toBeNull();
  });
});

describe('Comodato — escrita', () => {
  it('registrar: serial ou MAC obrigatório; corpo com valor em centavos e chave', async () => {
    postMock.mockResolvedValue({ ok: true, item: { id: 'q9' } });
    desenhar();
    fireEvent.click(await screen.findByRole('button', { name: /Registrar/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Registrar equipamento' }));
    expect(await screen.findByText(/Serial ou MAC: é o que identifica/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Serial'), { target: { value: 'zteg9999' } });
    fireEvent.change(screen.getByLabelText(/Valor de reposição/), { target: { value: '199,90' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar equipamento' }));
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    const [url, corpo] = postMock.mock.calls[0];
    expect(url).toBe('/api/cadastro/contratos/101/comodato');
    expect(corpo).toMatchObject({ tipo: 'onu', serial: 'ZTEG9999', valor_reposicao_centavos: 19990 });
    expect(corpo.chave).toMatch(/^cmd-/);
  });

  it('registrar: serial em outro contrato vira frase com o contrato', async () => {
    postMock.mockRejectedValue(erroHttp(409, { codigo: 'equipamento_em_comodato', contrato_id: '77' }));
    desenhar();
    fireEvent.click(await screen.findByRole('button', { name: /Registrar/ }));
    fireEvent.change(screen.getByLabelText('Serial'), { target: { value: 'ZTEG1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar equipamento' }));
    expect(await screen.findByText(/já está emprestado no contrato 77/)).toBeTruthy();
  });

  it('contrato cancelado não recebe equipamento novo', async () => {
    desenhar({ ...CONTRATO, status: 'cancelado' });
    await screen.findByText('ONU · F660 · ZTEG1234');
    expect(screen.queryByRole('button', { name: /^Registrar/ })).toBeNull();
    expect(screen.getByText(/Contrato cancelado não recebe equipamento novo/)).toBeTruthy();
  });

  it('pedir recolhimento manda a versão do item', async () => {
    postMock.mockResolvedValue({ ok: true, recolhimento: { id: 'comodato-q1', ja_existia: false } });
    desenhar();
    await screen.findByText('ONU · F660 · ZTEG1234');
    fireEvent.click(within(item('ONU · F660 · ZTEG1234')).getByRole('button', { name: 'Pedir recolhimento' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir recolhimento' }));
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    const [url, corpo] = postMock.mock.calls[0];
    expect(url).toBe('/api/cadastro/contratos/101/comodato/q1/recolher');
    expect(corpo).toMatchObject({ versao: 1 });
    expect(corpo.chave).toMatch(/^cmdrec-/);
  });

  it('dar baixa: perdido é vermelho e manda o estado; 409 versão relê com aviso', async () => {
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'versao' }));
    desenhar();
    await screen.findByText('Roteador · AA:BB:CC:DD:EE:FF');
    fireEvent.click(within(item('Roteador · AA:BB:CC:DD:EE:FF')).getByRole('button', { name: 'Dar baixa' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Perdido' }));
    const botao = screen.getByRole('button', { name: 'Marcar perdido' });
    expect(botao.className).toMatch(/acao-btn--definitivo/);
    fireEvent.click(botao);
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    expect(postMock.mock.calls[0][0]).toBe('/api/cadastro/contratos/101/comodato/q2/devolver');
    expect(postMock.mock.calls[0][1]).toMatchObject({ estado: 'perdido', versao: 2 });
    expect(await screen.findByText(/Alguém mudou isto agora/)).toBeTruthy();
    expect(getMock).toHaveBeenCalledTimes(2);
  });
});

describe('Comodato — revisão do PR #52', () => {
  it('registrar com chave_reusada: relê a lista, diz isso, e o próximo toque vai com chave nova', async () => {
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'chave_reusada' })).mockResolvedValueOnce({ ok: true });
    desenhar();
    fireEvent.click(await screen.findByRole('button', { name: /Registrar/ }));
    fireEvent.change(screen.getByLabelText('Serial'), { target: { value: 'ZTEG5555' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar equipamento' }));
    expect(await screen.findByText(/Recarreguei a lista: confira se o equipamento já está nela/)).toBeTruthy();
    expect(getMock).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Registrar equipamento' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
    expect(postMock.mock.calls[1][1].chave).not.toBe(postMock.mock.calls[0][1].chave);
  });

  it('dar baixa com chave_reusada: relê e troca a chave', async () => {
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'chave_reusada' })).mockResolvedValueOnce({ ok: true });
    desenhar();
    await screen.findByText('Roteador · AA:BB:CC:DD:EE:FF');
    fireEvent.click(within(item('Roteador · AA:BB:CC:DD:EE:FF')).getByRole('button', { name: 'Dar baixa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar devolução' }));
    expect(await screen.findByText(/Recarreguei a lista: confira a situação/)).toBeTruthy();
    expect(getMock).toHaveBeenCalledTimes(2);
    const primeira = postMock.mock.calls[0][1].chave;
    fireEvent.click(within(item('Roteador · AA:BB:CC:DD:EE:FF')).getByRole('button', { name: 'Dar baixa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar devolução' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
    expect(postMock.mock.calls[1][1].chave).not.toBe(primeira);
  });
});
