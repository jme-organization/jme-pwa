// src/utils/toast.js — aviso curto de "deu certo" que some sozinho.
// Quem desenha e o <Toasts/> (montado uma vez no app); quem avisa so dispara.
export const EVENTO_TOAST = 'jme:toast';

/** tom: ok | erro | info */
export function avisar(texto, tom = 'ok') {
  try { window.dispatchEvent(new CustomEvent(EVENTO_TOAST, { detail: { texto, tom } })); } catch (_) { /* sem window */ }
}
