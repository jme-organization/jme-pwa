import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';

vi.mock('../api/client', () => ({ api: { blob: () => new Promise(() => {}) } }));

import { BalaoMensagem } from './BalaoMensagem';

const MSG = { id: 'm1', direcao: 'saida', texto: 'já resolvi', tipo: 'texto', criado_em: '2026-12-08T10:00:00Z' };

describe('BalaoMensagem', () => {
  afterEach(cleanup);

  it('mensagem do celular fica do lado nosso com a marca "pelo celular"', () => {
    const { container } = render(<BalaoMensagem numero="5581" mensagem={{ ...MSG, autor: 'celular' }} />);
    expect(container.querySelector('.balao-saida')).toBeTruthy();
    expect(screen.getByText('pelo celular')).toBeTruthy();
  });

  it('mensagem do painel nao tem a marca', () => {
    render(<BalaoMensagem numero="5581" mensagem={{ ...MSG, autor: 'painel' }} />);
    expect(screen.queryByText('pelo celular')).toBeNull();
  });

  it('sem permissao nao oferece apagar', () => {
    render(<BalaoMensagem numero="5581" mensagem={MSG} podeApagar={false} />);
    expect(screen.queryByRole('button', { name: /apagar/i })).toBeNull();
  });

  it('apagar pede confirmacao e so chama a API depois; cancelar nao apaga', async () => {
    const onApagar = vi.fn().mockResolvedValue();
    render(<BalaoMensagem numero="5581" mensagem={MSG} podeApagar onApagar={onApagar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Apagar mensagem do painel' }));
    expect(onApagar).not.toHaveBeenCalled();
    expect(screen.getByText(/No WhatsApp do cliente a mensagem continua/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onApagar).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Apagar mensagem do painel' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Apagar' })); });
    expect(onApagar).toHaveBeenCalledWith('m1');
  });

  it('erro ao apagar aparece e deixa tentar de novo', async () => {
    const onApagar = vi.fn().mockRejectedValue(new Error('Sem permissão'));
    render(<BalaoMensagem numero="5581" mensagem={MSG} podeApagar onApagar={onApagar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Apagar mensagem do painel' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Apagar' })); });
    expect(screen.getByText('Sem permissão')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Apagar' }).disabled).toBe(false);
  });
});
