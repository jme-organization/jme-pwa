import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { textoReverter } from './cancelamentos';
import { BadgeCliente } from '../components/BadgeCliente';

describe('Cancelamentos', () => {
  it('reverter mostra o status com que o cliente voltou', () => {
    expect(textoReverter('bloqueado')).toContain('Bloqueado');
    expect(textoReverter('pendente')).toContain('Pendente');
  });

  it('status_cliente nulo diz que o cliente ficou como estava', () => {
    expect(textoReverter(null)).toContain('ficou como estava');
  });

  it('badge de cancelado usa o vermelho legivel da casa', () => {
    const { container } = render(<BadgeCliente status="cancelado" />);
    expect(container.querySelector('.badge-st-cancelado')).not.toBeNull();
  });
});
