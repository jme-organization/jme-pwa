import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  paraData, fmtDataCurta, fmtDataInput, fmtTel, fmtMoeda,
  tempoDecorrido, truncar, capitalizar, removerAcentos,
} from './formatadores';

afterEach(() => vi.useRealTimers());

describe('paraData', () => {
  it('converte Timestamp do Firestore ({ _seconds })', () => {
    expect(paraData({ _seconds: 1700000000, _nanoseconds: 0 }).getTime()).toBe(1700000000000);
  });
  it('aceita string ISO, número e Date', () => {
    expect(paraData('2024-05-10T12:00:00Z').toISOString()).toBe('2024-05-10T12:00:00.000Z');
    expect(paraData(1700000000000).getTime()).toBe(1700000000000);
    const d = new Date();
    expect(paraData(d)).toBe(d);
  });
  it('devolve null para vazio ou inválido', () => {
    expect(paraData(null)).toBeNull();
    expect(paraData('lixo')).toBeNull();
    expect(paraData({})).toBeNull();
    expect(paraData(new Date('x'))).toBeNull();
  });
});

describe('formatação de data', () => {
  it('fmtDataCurta usa dd/mm/aaaa e traço quando inválida', () => {
    expect(fmtDataCurta(new Date(2024, 4, 10, 12))).toBe('10/05/2024');
    expect(fmtDataCurta(null)).toBe('—');
  });
  it('fmtDataInput gera yyyy-mm-dd com zero à esquerda', () => {
    expect(fmtDataInput(new Date(2024, 0, 5, 12))).toBe('2024-01-05');
    expect(fmtDataInput('')).toBe('');
  });
});

describe('fmtTel', () => {
  it('remove sufixo do WhatsApp e o 55 inicial', () => {
    expect(fmtTel('5521999998888@c.us')).toBe('21999998888');
  });
  it('traço para vazio', () => {
    expect(fmtTel('')).toBe('—');
    expect(fmtTel(undefined)).toBe('—');
  });
});

describe('fmtMoeda', () => {
  it('formata em reais', () => {
    expect(fmtMoeda(1234.5).replace(/\s/g, ' ')).toBe('R$ 1.234,50');
    expect(fmtMoeda('99.9').replace(/\s/g, ' ')).toBe('R$ 99,90');
  });
  it('traço para nulo ou não numérico', () => {
    expect(fmtMoeda(null)).toBe('—');
    expect(fmtMoeda(undefined)).toBe('—');
    expect(fmtMoeda('abc')).toBe('—');
  });
});

describe('tempoDecorrido', () => {
  const base = new Date('2024-05-10T12:00:00Z');
  const atras = (ms) => new Date(base.getTime() - ms);
  it('escolhe a unidade pelo intervalo', () => {
    vi.useFakeTimers();
    vi.setSystemTime(base);
    expect(tempoDecorrido(atras(30 * 1000))).toBe('agora');
    expect(tempoDecorrido(atras(45 * 60000))).toBe('45min');
    expect(tempoDecorrido(atras(150 * 60000))).toBe('2h 30min');
    expect(tempoDecorrido(atras(27 * 3600000))).toBe('1d 3h');
    expect(tempoDecorrido(null)).toBe('—');
  });
});

describe('texto', () => {
  it('truncar corta com reticências só quando passa do limite', () => {
    expect(truncar('abcdef', 3)).toBe('abc…');
    expect(truncar('abc', 3)).toBe('abc');
    expect(truncar(null)).toBe('');
  });
  it('capitalizar e removerAcentos', () => {
    expect(capitalizar('jOÃO')).toBe('João');
    expect(capitalizar('')).toBe('');
    expect(removerAcentos('Ação não')).toBe('Acao nao');
  });
});
