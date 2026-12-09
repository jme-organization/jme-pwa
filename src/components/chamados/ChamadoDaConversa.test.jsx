import { describe, it, expect } from 'vitest';
import { chamadoDaConversa } from './ChamadoDaConversa';

describe('chamado da conversa', () => {
  const lista = [
    { id: 'a', numero: '5587999990000@c.us', status: 'fechado', aberto_em: 3 },
    { id: 'b', numero: '5587999990000@c.us', status: 'aberto', aberto_em: 1 },
    { id: 'c', numero: '5587999990000@c.us', status: 'em_atendimento', aberto_em: 2 },
    { id: 'd', numero: '5587911112222@c.us', status: 'aberto', aberto_em: 9 },
  ];
  it('pega o ativo mais novo do mesmo numero, ignora fechado', () => {
    expect(chamadoDaConversa(lista, '5587999990000')?.id).toBe('c');
  });
  it('casa com ou sem 55/9 pelos ultimos 8 digitos', () => {
    expect(chamadoDaConversa([{ id: 'x', numero: '87999990000@c.us', status: 'aberto' }], '5587999990000')?.id).toBe('x');
  });
  it('sem chamado ativo ou sem numero: null', () => {
    expect(chamadoDaConversa(lista, '5587000000000')).toBeNull();
    expect(chamadoDaConversa(lista, '')).toBeNull();
    expect(chamadoDaConversa(null, '5587999990000')).toBeNull();
  });
});
