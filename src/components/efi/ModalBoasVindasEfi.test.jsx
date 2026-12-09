import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

const post = vi.fn();
vi.mock('../../api/client', () => ({ api: { post: (...a) => post(...a) } }));

import { ModalBoasVindasEfi } from './ModalBoasVindasEfi';

const cliente = { id: 'c1', nome: 'Maria Silva' };
const previa = { bloqueios: [], mensagens: [
  { tipo: 'texto', conteudo: 'Olá, Maria!' },
  { tipo: 'pdf', nome_arquivo: 'carne.pdf' },
  { tipo: 'link', conteudo: 'http://carne' },
] };
const erroHttp = (status, corpo) => Object.assign(new Error('x'), { status, corpo });

beforeEach(() => { post.mockReset(); });
afterEach(cleanup);

describe('ModalBoasVindasEfi', () => {
  it('mostra a prévia das mensagens e envia', async () => {
    post.mockImplementation(async (url) => (url.endsWith('/previa') ? previa : { ok: true, texto: true, pdf: { ok: false, erro: 'pdf_maior_que_5mb' }, link: { ok: true } }));
    render(<ModalBoasVindasEfi cliente={cliente} onClose={vi.fn()} />);
    expect(await screen.findByText('Olá, Maria!')).toBeTruthy();
    expect(screen.getByText('Arquivo carne.pdf')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText(/Boas-vindas enviadas/)).toBeTruthy();
    expect(screen.getByText(/PDF do carnê: não foi enviado \(pdf_maior_que_5mb\)/)).toBeTruthy();
    expect(post).toHaveBeenLastCalledWith('/api/boas-vindas/efi/enviar', { cliente_id: 'c1', reenviar: false }, 120000);
  });

  it('409 ja_enviada oferece Reenviar e só reenvia depois de confirmar', async () => {
    let enviadas = 0;
    post.mockImplementation(async (url, corpo) => {
      if (url.endsWith('/previa')) return previa;
      enviadas += 1;
      if (!corpo.reenviar) throw erroHttp(409, { codigo: 'ja_enviada', erro: 'ja_enviada' });
      return { ok: true, texto: true };
    });
    render(<ModalBoasVindasEfi cliente={cliente} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText(/já foram enviadas/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reenviar' }));
    expect(screen.getByText(/Confirma enviar tudo de novo/)).toBeTruthy();
    expect(enviadas).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Sim, reenviar' }));
    expect(await screen.findByText(/Boas-vindas enviadas/)).toBeTruthy();
    expect(post).toHaveBeenLastCalledWith('/api/boas-vindas/efi/enviar', { cliente_id: 'c1', reenviar: true }, 120000);
  });

  it('409 em_andamento avisa para aguardar', async () => {
    post.mockImplementation(async (url) => {
      if (url.endsWith('/previa')) return previa;
      throw erroHttp(409, { codigo: 'em_andamento', erro: 'em_andamento' });
    });
    render(<ModalBoasVindasEfi cliente={cliente} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText(/envio em andamento/)).toBeTruthy();
  });

  it('prévia bloqueada explica e não oferece enviar', async () => {
    post.mockResolvedValue({ mensagens: [], bloqueios: ['sem_carne'] });
    render(<ModalBoasVindasEfi cliente={cliente} onClose={vi.fn()} />);
    expect(await screen.findByText(/ainda não tem carnê Efí ativo/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Enviar' })).toBeNull();
  });
});
