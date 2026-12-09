import { describe, it, expect } from 'vitest';
import { formatarDuracaoMin, resumoQueda } from './conexaoWhatsapp';

describe('formatarDuracaoMin', () => {
  it('formata minutos, horas e dias', () => {
    expect(formatarDuracaoMin(0)).toBe('menos de 1 minuto');
    expect(formatarDuracaoMin(45)).toBe('45 min');
    expect(formatarDuracaoMin(60)).toBe('1h');
    expect(formatarDuracaoMin(135)).toBe('2h 15min');
    expect(formatarDuracaoMin(24 * 60)).toBe('1 dia e 0h');
    expect(formatarDuracaoMin(5 * 24 * 60 + 3 * 60)).toBe('5 dias e 3h');
  });
  it('devolve null para ausente ou inválido (backend antigo)', () => {
    expect(formatarDuracaoMin(undefined)).toBeNull();
    expect(formatarDuracaoMin(null)).toBeNull();
    expect(formatarDuracaoMin(-3)).toBeNull();
    expect(formatarDuracaoMin('10')).toBeNull();
  });
});

describe('resumoQueda', () => {
  it('não mostra nada conectado, sem status ou com backend antigo', () => {
    expect(resumoQueda(null)).toBeNull();
    expect(resumoQueda({ online: true, ultimoMotivoDesconexao: 'x' })).toBeNull();
    expect(resumoQueda({ online: false })).toBeNull();
  });
  it('monta motivo, tempo fora e a flag de versão recusada', () => {
    expect(resumoQueda({
      online: false, ultimoMotivoDesconexao: ' codigo 405 ', foraHaMinutos: 125, versaoProtocoloRecusada: true,
    })).toEqual({ motivo: 'codigo 405', foraHa: '2h 5min', versaoRecusada: true });
  });
  it('aceita só um dos campos', () => {
    expect(resumoQueda({ online: false, foraHaMinutos: 10 })).toEqual({ motivo: null, foraHa: '10 min', versaoRecusada: false });
  });
});
