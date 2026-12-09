// src/utils/onus.js — pecas puras da lista de ONUs da tela Rede.

// O SGP entrega o serial em hexadecimal (`4442313946629D62`). Na etiqueta da
// ONU os 4 primeiros bytes sao letras do fabricante: 44 42 31 39 = "DB19", e o
// serial impresso fica "DB1946629D62". So converte quando os 4 bytes sao
// letras/numeros visiveis; senao devolve null e a tela mostra so o hex.
export function serialEtiqueta(hex) {
  const s = String(hex || '').trim().toUpperCase();
  if (!/^[0-9A-F]{16}$/.test(s)) return null;
  let fab = '';
  for (let i = 0; i < 8; i += 2) {
    const c = parseInt(s.slice(i, i + 2), 16);
    if (!(c >= 48 && c <= 57) && !(c >= 65 && c <= 90)) return null;
    fab += String.fromCharCode(c);
  }
  return fab + s.slice(8);
}

// "2025-04-24 12:38:54" -> "24/04/2025"; sem data, "—".
export function dataCadastro(valor) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(valor || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
}

export const FILTROS_ONU_PADRAO = { pagina: 1, busca: '', pon: '', sinal: '', cliente: '', ordem: 'recentes' };

// Query da lista paginada. `fresco` ignora a copia de 60 s do backend.
export function urlOnus(f, { fresco = false } = {}) {
  const p = new URLSearchParams({ pagina: String(f.pagina || 1), por_pagina: '50', ordem: f.ordem || 'recentes' });
  for (const k of ['busca', 'pon', 'sinal', 'cliente']) if (f[k]) p.set(k, f[k]);
  if (fresco) p.set('fresco', '1');
  return `/api/fttx/onus?${p.toString()}`;
}
