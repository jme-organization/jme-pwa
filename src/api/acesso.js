// src/api/acesso.js — catalogo de permissoes (uma busca por sessao) e o
// evento que avisa "a lista de pedidos mudou" (badge da trilha + aba Pedidos).
import { api } from './client';

let _catalogo = null;

/** GET /api/permissoes/catalogo, guardado. Falhou: a proxima chamada tenta de novo. */
export function obterCatalogo() {
  if (!_catalogo) {
    _catalogo = api.get('/api/permissoes/catalogo').catch((e) => {
      _catalogo = null;
      throw e;
    });
  }
  return _catalogo;
}

/** So para teste e para o "sair": o proximo login pode ser em outro backend. */
export function esquecerCatalogo() { _catalogo = null; }

export const EVENTO_PEDIDOS = 'jme:pedidos-mudou';

export function avisarPedidosMudou() {
  try { window.dispatchEvent(new CustomEvent(EVENTO_PEDIDOS)); } catch (_) { /* sem window */ }
}
