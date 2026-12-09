import { describe, it, expect } from 'vitest';
import { isValidEmail, isValidCPF, isValidTelefone, isValidWhatsApp } from './validadores';

describe('isValidCPF', () => {
  it('aceita CPF válido, com ou sem máscara', () => {
    expect(isValidCPF('529.982.247-25')).toBe(true);
    expect(isValidCPF('52998224725')).toBe(true);
  });
  it('rejeita dígito verificador errado, repetidos e tamanho errado', () => {
    expect(isValidCPF('529.982.247-24')).toBe(false);
    expect(isValidCPF('111.111.111-11')).toBe(false);
    expect(isValidCPF('123')).toBe(false);
  });
});

describe('isValidEmail', () => {
  it('valida formato básico', () => {
    expect(isValidEmail('a@b.com')).toBe(true);
    expect(isValidEmail('a@b')).toBe(false);
    expect(isValidEmail('a b@c.com')).toBe(false);
  });
});

describe('telefone', () => {
  it('isValidTelefone exige 10 ou 11 dígitos', () => {
    expect(isValidTelefone('(21) 99999-8888')).toBe(true);
    expect(isValidTelefone('2199998888')).toBe(true);
    expect(isValidTelefone('999998888')).toBe(false);
    expect(isValidTelefone('552199999888877')).toBe(false);
  });
  it('isValidWhatsApp aceita até 13 dígitos (com DDI)', () => {
    expect(isValidWhatsApp('5521999998888')).toBe(true);
    expect(isValidWhatsApp('21999998888')).toBe(true);
    expect(isValidWhatsApp('12345')).toBe(false);
  });
});

describe('isValidCNPJ', () => {
  it('aceita CNPJ válido, com ou sem máscara', async () => {
    const { isValidCNPJ } = await import('./validadores');
    expect(isValidCNPJ('11.222.333/0001-81')).toBe(true);
    expect(isValidCNPJ('11222333000181')).toBe(true);
  });
  it('rejeita dígito errado, repetidos, tamanho errado e vazio', async () => {
    const { isValidCNPJ } = await import('./validadores');
    expect(isValidCNPJ('11.222.333/0001-82')).toBe(false);
    expect(isValidCNPJ('11111111111111')).toBe(false);
    expect(isValidCNPJ('123')).toBe(false);
    expect(isValidCNPJ(null)).toBe(false);
  });
  it('aceita o CNPJ alfanumérico da Receita (letras nos 12 primeiros, verificadores numéricos)', async () => {
    const { isValidCNPJ, normalizarCNPJ } = await import('./validadores');
    // exemplo oficial da Receita: 12.ABC.345/01DE-35
    expect(isValidCNPJ('12.ABC.345/01DE-35')).toBe(true);
    expect(isValidCNPJ('12abc34501de35')).toBe(true);
    expect(normalizarCNPJ('12.abc.345/01de-35')).toBe('12ABC34501DE35');
    expect(isValidCNPJ('12ABC34501DE36')).toBe(false);
    // verificador nao pode ser letra; letra fora de A-Z nao vale
    expect(isValidCNPJ('12ABC34501DE3A')).toBe(false);
    expect(isValidCNPJ('AAAAAAAAAAAAAA')).toBe(false);
  });
});
