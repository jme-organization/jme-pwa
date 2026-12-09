import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ModalResetSessao } from './ModalResetSessao';

afterEach(cleanup);

const montar = (props = {}) => {
  const onConfirmar = vi.fn();
  const onCancelar = vi.fn();
  render(<ModalResetSessao carregando={false} erro={null} onConfirmar={onConfirmar} onCancelar={onCancelar} {...props} />);
  return { onConfirmar, onCancelar };
};

describe('ModalResetSessao', () => {
  it('avisa que será preciso escanear o QR de novo e confirma no clique', () => {
    const { onConfirmar } = montar();
    expect(screen.getByText(/escanear um QR Code novo/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Desconectar e limpar' }));
    expect(onConfirmar).toHaveBeenCalledTimes(1);
  });

  it('cancelar não confirma', () => {
    const { onConfirmar, onCancelar } = montar();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancelar).toHaveBeenCalledTimes(1);
    expect(onConfirmar).not.toHaveBeenCalled();
  });

  it('carregando: botões travados e texto de progresso', () => {
    montar({ carregando: true });
    expect(screen.getByRole('button', { name: 'Limpando…' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Cancelar' }).disabled).toBe(true);
  });

  it('erro aparece no modal e o botão vira "Tentar de novo"', () => {
    montar({ erro: 'Erro interno no servidor' });
    expect(screen.getByRole('alert').textContent).toContain('Erro interno no servidor');
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
  });
});
