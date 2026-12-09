import { describe, it, expect } from 'vitest';
import { serialEtiqueta, dataCadastro, urlOnus, FILTROS_ONU_PADRAO } from './onus';

describe('onus', () => {
  it('serial hex vira o da etiqueta quando o fabricante e legivel', () => {
    expect(serialEtiqueta('4442313946629D62')).toBe('DB1946629D62');
    expect(serialEtiqueta('48575443A1B2C3D4')).toBe('HWTCA1B2C3D4');
    expect(serialEtiqueta('0001020346629D62')).toBeNull();
    expect(serialEtiqueta('HWTC1234')).toBeNull();
  });
  it('data de cadastro', () => {
    expect(dataCadastro('2025-04-24 12:38:54')).toBe('24/04/2025');
    expect(dataCadastro(null)).toBe('—');
  });
  it('url so leva o filtro preenchido', () => {
    expect(urlOnus(FILTROS_ONU_PADRAO)).toBe('/api/fttx/onus?pagina=1&por_pagina=50&ordem=recentes');
    expect(urlOnus({ ...FILTROS_ONU_PADRAO, pagina: 2, pon: '7/0', busca: 'maria' }, { fresco: true }))
      .toBe('/api/fttx/onus?pagina=2&por_pagina=50&ordem=recentes&busca=maria&pon=7%2F0&fresco=1');
  });
});
