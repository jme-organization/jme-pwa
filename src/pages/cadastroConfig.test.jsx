import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
const putMock = vi.fn();
vi.mock('../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a), put: (...a) => putMock(...a) },
  getToken: () => 'tk',
}));

let eu;
let permissoes;
vi.mock('../contexts/AuthContext', () => ({
  useEu: () => eu,
  usePode: () => (p) => Boolean(eu?.acesso_total) || permissoes.includes(p),
}));

import { PageCadastroConfig, abasConfig } from './cadastroConfig';
import { esquecerEstadoCadastro } from '../hooks/useCadastroEstado';
import { DESTINOS } from '../components/cockpit/BuscaRapida';
import { rotuloDaRota } from '../components/Sidebar';
import { podeVerRota } from '../utils/acesso';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });
const LN = [{ id: '52998224725', cpfcnpj: '52998224725', ativo: true, motivo: 'calote no OURO', por: 'Dono', desde: '2026-12-01T10:00:00Z', historico: [{ acao: 'adicionado', motivo: 'calote no OURO', por: 'Dono', em: '2026-12-01T10:00:00Z' }] }];
const FID = [{ id: 'f1', nome: 'Fidelidade 12', meses: 12, multa_centavos: 30000, ativo: true, versao: 2 }];

let rotas;
function servir(extra = {}) {
  rotas = {
    '/api/cadastro/estado': () => Promise.resolve({ ok: true, ligado: true }),
    '/api/cadastro/lista-negra': () => Promise.resolve({ ok: true, itens: LN }),
    '/api/cadastro/vencimentos': () => Promise.resolve({ ok: true, dias: [10, 20, 30], padrao: true }),
    '/api/cadastro/fidelidades': () => Promise.resolve({ ok: true, itens: FID }),
    ...extra,
  };
  getMock.mockImplementation((url) => {
    const base = url.split('?')[0];
    return rotas[base] ? rotas[base](url) : Promise.reject(erroHttp(404));
  });
}
const desenhar = (aba = '') => render(
  <MemoryRouter initialEntries={[`/painel/cadastro/config${aba ? `?aba=${aba}` : ''}`]}>
    <Routes><Route path="/painel/cadastro/config" element={<PageCadastroConfig />} /></Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  getMock.mockReset();
  postMock.mockReset();
  putMock.mockReset();
  esquecerEstadoCadastro();
  eu = { id: 'u1', acesso_total: true };
  permissoes = [];
  servir();
});
afterEach(cleanup);

describe('Cadastro · Configurações — entrada', () => {
  it('abas pela permissão: lista negra só acesso total; ofertados com plano.editar', () => {
    expect(abasConfig({ acessoTotal: true }).map((a) => a.valor)).toEqual(['lista-negra', 'vencimentos', 'fidelidades']);
    expect(abasConfig({ acessoTotal: false, pode: (p) => p === 'plano.editar' }).map((a) => a.valor)).toEqual(['vencimentos', 'fidelidades']);
    expect(abasConfig({ acessoTotal: false, pode: () => false })).toEqual([]);
    expect(DESTINOS.find((d) => d.to === '/painel/cadastro/config')).toMatchObject({ precisaCadastro: true });
    expect(podeVerRota({ permissoes: ['plano.editar'] }, '/painel/cadastro/config')).toBe(true);
    expect(rotuloDaRota('/painel/cadastro/config')).toBe('Config. do cadastro');
  });

  it('sem acesso: a tela diz e para; cadastro desligado também', async () => {
    eu = { id: 'u2', acesso_total: false };
    desenhar();
    expect(await screen.findByText('As configurações do cadastro não estão no seu acesso.')).toBeTruthy();
    cleanup();
    esquecerEstadoCadastro();
    eu = { id: 'u1', acesso_total: true };
    servir({ '/api/cadastro/estado': () => Promise.reject(erroHttp(503)) });
    desenhar();
    expect(await screen.findByText('O cadastro próprio ainda não está ligado.')).toBeTruthy();
  });

  it('plano.editar sem acesso total: não vê a lista negra', async () => {
    eu = { id: 'u3', acesso_total: false };
    permissoes = ['plano.editar'];
    desenhar('lista-negra');
    expect(await screen.findByRole('tab', { name: 'Vencimentos' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Lista negra' })).toBeNull();
    expect(await screen.findByRole('heading', { name: 'Dias de vencimento oferecidos' })).toBeTruthy();
  });
});

describe('Lista negra', () => {
  it('lista com CPF formatado e motivo; bloquear valida e manda cpfcnpj + motivo + chave', async () => {
    postMock.mockResolvedValue({ ok: true, cpfcnpj: '11222333000181', ativo: true, cadastros_marcados: ['c1'] });
    desenhar();
    expect(await screen.findByText('529.982.247-25')).toBeTruthy();
    expect(screen.getByText('calote no OURO')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Bloquear cadastro/ }));
    expect(await screen.findByText(/CPF ou CNPJ inválido/)).toBeTruthy();
    expect(postMock).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('CPF ou CNPJ'), { target: { value: '11.222.333/0001-81' } });
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'fraude' } });
    const botao = screen.getByRole('button', { name: /Bloquear cadastro/ });
    expect(botao.className).toMatch(/acao-btn--reversivel/);
    fireEvent.click(botao);
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    const [url, corpo] = postMock.mock.calls[0];
    expect(url).toBe('/api/cadastro/lista-negra');
    expect(corpo).toMatchObject({ cpfcnpj: '11222333000181', motivo: 'fraude' });
    expect(corpo.chave).toMatch(/^ln-/);
  });

  it('retirar pede o motivo na linha', async () => {
    postMock.mockResolvedValue({ ok: true, ativo: false });
    desenhar();
    const linha = (await screen.findByText('529.982.247-25')).closest('li');
    fireEvent.click(within(linha).getByRole('button', { name: 'Retirar' }));
    fireEvent.change(within(linha).getByLabelText('Por que retirar'), { target: { value: 'dívida quitada' } });
    fireEvent.click(within(linha).getByRole('button', { name: 'Retirar da lista' }));
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    expect(postMock.mock.calls[0][0]).toBe('/api/cadastro/lista-negra/52998224725/retirar');
    expect(postMock.mock.calls[0][1]).toMatchObject({ motivo: 'dívida quitada' });
  });

  it('403 do handler (sem acesso total no servidor) vira frase', async () => {
    servir({ '/api/cadastro/lista-negra': () => Promise.reject(erroHttp(403, { codigo: 'lista_negra_requer_acesso_total', erro: 'Lista negra e so para dono/administrador.' })) });
    desenhar();
    expect(await screen.findByText('Não consegui ler a lista negra.')).toBeTruthy();
  });
});

describe('Vencimentos e fidelidades', () => {
  it('vencimentos: marca os dias e manda o conjunto; dia que a cobrança não opera vira frase', async () => {
    putMock.mockRejectedValueOnce(erroHttp(400, { codigo: 'dia_nao_suportado_pela_cobranca', dias: [5] })).mockResolvedValueOnce({ ok: true, dias: [5, 10, 20, 30] });
    desenhar('vencimentos');
    expect(await screen.findByText(/10, 20 e 30/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    const grupo = screen.getByRole('group', { name: 'Dias oferecidos' });
    expect(within(grupo).getByRole('button', { name: '10' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(grupo).getByRole('button', { name: '5' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar dias' }));
    expect(await screen.findByText('A cobrança (bot) ainda não opera o dia 5: mexa no bot antes de oferecer.')).toBeTruthy();
    expect(putMock.mock.calls[0][0]).toBe('/api/cadastro/vencimentos');
    expect(putMock.mock.calls[0][1]).toMatchObject({ dias: [5, 10, 20, 30] });
  });

  it('fidelidades: multa em verde; criar e editar mandam centavos e só o que mudou + versão', async () => {
    putMock.mockResolvedValue({ ok: true });
    postMock.mockResolvedValue({ ok: true });
    permissoes = [];
    desenhar('fidelidades');
    expect(await screen.findByText('Fidelidade 12')).toBeTruthy();
    expect(screen.getByText(/R\$\s?300,00/).className).toBe('din');
    expect(screen.getByText(/O cadastro novo só aceita estes prazos: 12 meses/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Editar Fidelidade 12' }));
    fireEvent.change(screen.getByLabelText('Meses'), { target: { value: '18' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(putMock).toHaveBeenCalled());
    expect(putMock.mock.calls[0][0]).toBe('/api/cadastro/fidelidades/f1');
    expect(putMock.mock.calls[0][1]).toMatchObject({ meses: 18, versao: 2 });
    expect(putMock.mock.calls[0][1]).not.toHaveProperty('nome');
    fireEvent.click(await screen.findByRole('button', { name: /Nova fidelidade/ }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Fidelidade 24' } });
    fireEvent.change(screen.getByLabelText('Meses'), { target: { value: '24' } });
    fireEvent.change(screen.getByLabelText(/Multa por quebra/), { target: { value: '500,00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar fidelidade' }));
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    expect(postMock.mock.calls[0][1]).toMatchObject({ nome: 'Fidelidade 24', meses: 24, multa_centavos: 50000, ativo: true });
  });
});

describe('Lista negra — revisão do PR #52', () => {
  it('chave_reusada não diz "recarreguei" (nada foi relido)', async () => {
    postMock.mockRejectedValue(erroHttp(409, { codigo: 'chave_reusada' }));
    desenhar();
    await screen.findByText('529.982.247-25');
    fireEvent.change(screen.getByLabelText('CPF ou CNPJ'), { target: { value: '11.222.333/0001-81' } });
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'fraude' } });
    fireEvent.click(screen.getByRole('button', { name: /Bloquear cadastro/ }));
    const aviso = await screen.findByText(/já tinha chegado ao servidor/);
    expect(aviso.textContent).not.toMatch(/Recarreguei/i);
  });
});
