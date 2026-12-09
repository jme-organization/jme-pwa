import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a) },
}));

import { BlocoDocumentos } from './Documentos';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });
const DOC = { id: 'd0123456789abcdef01234567', tipo: 'rg', descricao: 'frente', formato: 'pdf', tamanho_bytes: 2048, usuario_nome: 'Ana', criado_em: '2026-12-06T10:00:00Z' };
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);

let permissoes;
const pode = (p) => permissoes === null || permissoes.includes(p);
function servir({ itens = [DOC], disponivel = true, erro = null } = {}) {
  getMock.mockImplementation((url) => {
    if (url.startsWith('/api/cadastro/clientes/c9/documentos')) return erro ? Promise.reject(erro) : Promise.resolve({ ok: true, itens, armazenamento_disponivel: disponivel });
    return Promise.reject(erroHttp(404));
  });
}
const desenhar = (props = {}) => render(<MemoryRouter><BlocoDocumentos clienteId="c9" contratoId="101" pode={pode} {...props} /></MemoryRouter>);

beforeEach(() => {
  getMock.mockReset();
  postMock.mockReset();
  permissoes = null;
  servir();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Documentos — leitura e permissão', () => {
  it('lista com tipo, data e quem; backend antigo (404) ou desligado (503): o bloco some', async () => {
    desenhar();
    const lista = await screen.findByRole('list', { name: 'Documentos do cliente' });
    expect(within(lista).getByText('RG')).toBeTruthy();
    expect(screen.getByText('frente')).toBeTruthy();
    expect(screen.getByText(/PDF · 2 KB · por Ana/)).toBeTruthy();
    cleanup();
    servir({ erro: erroHttp(404) });
    const { container } = desenhar();
    await waitFor(() => expect(getMock).toHaveBeenCalled());
    await waitFor(() => expect(container.querySelector('.ed-bloco')).toBeNull());
  });

  it('só clientes.ver: vê a lista, sem enviar, baixar nem remover', async () => {
    permissoes = ['clientes.ver'];
    desenhar();
    await screen.findByRole('list', { name: 'Documentos do cliente' });
    expect(screen.queryByRole('form', { name: 'Enviar documento' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Baixar/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Remover/ })).toBeNull();
    expect(screen.getByText(/aqui aparece só a lista/)).toBeTruthy();
  });

  it('registro do SGP: baixa, mas não envia nem remove', async () => {
    desenhar({ editavel: false });
    await screen.findByRole('list', { name: 'Documentos do cliente' });
    expect(screen.queryByRole('form', { name: 'Enviar documento' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Baixar RG' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remover RG' })).toBeNull();
  });

  it('armazenamento desligado no servidor: diz isso e não oferece envio', async () => {
    servir({ disponivel: false });
    desenhar();
    expect(await screen.findByText(/armazenamento de arquivos ainda não está ligado/)).toBeTruthy();
    expect(screen.queryByRole('form', { name: 'Enviar documento' })).toBeNull();
  });
});

describe('Documentos — enviar', () => {
  const escolher = (file) => fireEvent.change(screen.getByLabelText('Arquivo'), { target: { files: [file] } });

  it('confere tamanho e tipo no aparelho antes de subir', async () => {
    desenhar();
    await screen.findByRole('form', { name: 'Enviar documento' });
    const grande = new globalThis.File([new Uint8Array(10)], 'rg.pdf', { type: 'application/pdf' });
    Object.defineProperty(grande, 'size', { value: 6 * 1024 * 1024 });
    escolher(grande);
    expect(screen.getByRole('alert').textContent).toMatch(/limite é 5 MB/);
    escolher(new globalThis.File(['MZ'], 'virus.exe', { type: 'application/x-msdownload' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Só PDF, JPG ou PNG/);
    // nome .pdf, conteudo de executavel: recusado pelos bytes, sem chamar o servidor
    escolher(new globalThis.File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00])], 'falso.pdf', { type: 'application/pdf' }));
    fireEvent.click(screen.getByRole('button', { name: /Enviar documento/ }));
    expect(await screen.findByText(/não é PDF, JPG nem PNG de verdade/)).toBeTruthy();
    expect(postMock).not.toHaveBeenCalled();
  });

  it('envia base64 com tipo, descrição, contrato e chave; relê a lista', async () => {
    postMock.mockResolvedValue({ ok: true, documento: { id: 'd1' } });
    desenhar();
    await screen.findByRole('form', { name: 'Enviar documento' });
    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'comprovante_endereco' } });
    fireEvent.change(screen.getByLabelText(/Descrição/), { target: { value: 'conta de luz' } });
    fireEvent.click(screen.getByLabelText('Só sobre o contrato 101'));
    fireEvent.change(screen.getByLabelText('Arquivo'), { target: { files: [new globalThis.File([PDF], 'luz.pdf', { type: 'application/pdf' })] } });
    expect(screen.getByText(/luz\.pdf · 1 KB/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Enviar documento/ }));
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    const [url, corpo] = postMock.mock.calls[0];
    expect(url).toBe('/api/cadastro/clientes/c9/documentos');
    expect(corpo).toMatchObject({ tipo: 'comprovante_endereco', descricao: 'conta de luz', contrato_id: '101', nome_arquivo: 'luz.pdf', mime: 'application/pdf', conteudo_base64: 'JVBERi0xLjQ=' });
    expect(corpo.chave).toMatch(/^doc-/);
    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(2));
  });

  it('erro de rede: tentar de novo manda a MESMA chave', async () => {
    postMock.mockRejectedValueOnce(new Error('rede')).mockResolvedValueOnce({ ok: true });
    desenhar();
    await screen.findByRole('form', { name: 'Enviar documento' });
    fireEvent.change(screen.getByLabelText('Arquivo'), { target: { files: [new globalThis.File([PDF], 'rg.pdf', { type: 'application/pdf' })] } });
    fireEvent.click(screen.getByRole('button', { name: /Enviar documento/ }));
    expect(await screen.findByText(/nada sai em dobro/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Enviar documento/ }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
    expect(postMock.mock.calls[1][1].chave).toBe(postMock.mock.calls[0][1].chave);
  });

  it('503 do armazenamento vira frase', async () => {
    postMock.mockRejectedValue(erroHttp(503, { codigo: 'armazenamento_indisponivel' }));
    desenhar();
    await screen.findByRole('form', { name: 'Enviar documento' });
    fireEvent.change(screen.getByLabelText('Arquivo'), { target: { files: [new globalThis.File([PDF], 'rg.pdf', { type: 'application/pdf' })] } });
    fireEvent.click(screen.getByRole('button', { name: /Enviar documento/ }));
    expect(await screen.findByText(/o documento não foi gravado/)).toBeTruthy();
  });
});

describe('Documentos — baixar e remover', () => {
  it('baixar abre a URL assinada numa aba nova', async () => {
    const aba = { location: { href: '' }, close: vi.fn(), opener: 'x' };
    vi.spyOn(window, 'open').mockReturnValue(aba);
    postMock.mockResolvedValue({ ok: true, url: 'https://storage/assinada', expira_em: '2026-12-06T10:05:00Z' });
    desenhar();
    fireEvent.click(await screen.findByRole('button', { name: 'Baixar RG' }));
    await waitFor(() => expect(aba.location.href).toBe('https://storage/assinada'));
    expect(postMock.mock.calls[0][0]).toBe(`/api/cadastro/clientes/c9/documentos/${DOC.id}/baixar`);
    expect(aba.opener).toBeNull();
  });

  it('aba bloqueada pelo navegador: o link fica na linha', async () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    postMock.mockResolvedValue({ ok: true, url: 'https://storage/assinada' });
    desenhar();
    fireEvent.click(await screen.findByRole('button', { name: 'Baixar RG' }));
    const link = await screen.findByRole('link', { name: 'Abrir o arquivo' });
    expect(link.getAttribute('href')).toBe('https://storage/assinada');
    expect(link.getAttribute('rel')).toMatch(/noopener/);
  });

  it('remover pede motivo e confirma na linha', async () => {
    postMock.mockResolvedValue({ ok: true, arquivo: 'apagado' });
    desenhar();
    fireEvent.click(await screen.findByRole('button', { name: 'Remover RG' }));
    const grupo = screen.getByRole('group', { name: 'Confirmar remoção' });
    fireEvent.click(within(grupo).getByRole('button', { name: 'Remover documento' }));
    expect(await screen.findByText(/pelo menos 3 letras/)).toBeTruthy();
    expect(postMock).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Motivo da remoção'), { target: { value: 'foto errada' } });
    fireEvent.click(within(grupo).getByRole('button', { name: 'Remover documento' }));
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    const [url, corpo] = postMock.mock.calls[0];
    expect(url).toBe(`/api/cadastro/clientes/c9/documentos/${DOC.id}/remover`);
    expect(corpo).toMatchObject({ motivo: 'foto errada' });
    expect(corpo.chave).toMatch(/^docrm-/);
  });
});
