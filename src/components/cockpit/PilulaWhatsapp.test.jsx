import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PilulaWhatsapp } from './PilulaWhatsapp';
import { estadoWhatsapp } from '../../utils/painel';

const montar = (status) => render(
  <MemoryRouter><PilulaWhatsapp zap={estadoWhatsapp(status)} /></MemoryRouter>,
);

describe('PilulaWhatsapp', () => {
  afterEach(cleanup);

  it('conectado: verde, com texto, leva a /qr', () => {
    montar({ online: true });
    const link = screen.getByRole('link', { name: 'WhatsApp conectado' });
    expect(link.className).toContain('tom-ok');
    expect(link.getAttribute('href')).toBe('/qr');
  });

  it('sem resposta ainda: âmbar "conectando"', () => {
    montar(null);
    expect(screen.getByRole('link', { name: 'WhatsApp conectando…' }).className).toContain('tom-alerta');
  });

  it('desconectado: vermelho, texto explícito e clicável para reconectar', () => {
    montar({ online: false });
    const link = screen.getByRole('link', { name: 'WhatsApp desconectado' });
    expect(link.className).toContain('tom-erro');
    expect(link.getAttribute('href')).toBe('/qr');
    expect(link.getAttribute('title')).toMatch(/reconectar/);
  });

  it('nenhum estado pulsa (sem animação em estado parado)', () => {
    montar({ online: false });
    expect(screen.getByRole('link').className).not.toMatch(/puls|anim/);
  });
});
