import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { api, buscarEu, EVENTO_PERMISSAO, EVENTO_TROCAR_SENHA } from './client';

function resposta(status, corpo, ct = 'application/json') {
  return Promise.resolve({
    ok: status >= 200 && status < 300, status, statusText: String(status),
    headers: { get: () => ct },
    json: () => (corpo instanceof Error ? Promise.reject(corpo) : Promise.resolve(corpo)),
  });
}

const RECUSA = { erro: 'Precisa de permissão', codigo: 'precisa_permissao', permissao: 'baixar', alvo: 'cliente_id:7', pedido_possivel: true };

describe('api client — 403 de permissao', () => {
  let ouvido;
  const ouvir = (e) => ouvido.push(e.type);
  beforeEach(() => {
    ouvido = [];
    localStorage.setItem('jme_token', 't');
    window.addEventListener(EVENTO_PERMISSAO, ouvir);
    window.addEventListener(EVENTO_TROCAR_SENHA, ouvir);
    window.addEventListener('jme:sessao-expirada', ouvir);
  });
  afterEach(() => {
    window.removeEventListener(EVENTO_PERMISSAO, ouvir);
    window.removeEventListener(EVENTO_TROCAR_SENHA, ouvir);
    window.removeEventListener('jme:sessao-expirada', ouvir);
  });

  it('escrita com precisa_permissao avisa o dialogo, mantem o token e o erro leva o corpo', async () => {
    globalThis.fetch = vi.fn(() => resposta(403, RECUSA));
    const err = await api.post('/api/clientes/7/historico/12%2F2026/pagar', {}).catch(e => e);
    expect(err.status).toBe(403);
    expect(err.corpo.permissao).toBe('baixar');
    expect(ouvido).toEqual([EVENTO_PERMISSAO]);
    expect(localStorage.getItem('jme_token')).toBe('t');
  });

  it('silenciarPermissao: escrita de fundo com 403 nao abre o dialogo, mas o erro sobe', async () => {
    globalThis.fetch = vi.fn(() => resposta(403, RECUSA));
    const err = await api.post('/api/conversas/5/lida', undefined, undefined, { silenciarPermissao: true }).catch(e => e);
    expect(err.status).toBe(403);
    expect(ouvido).toEqual([]);
  });

  it('leitura com 403 NAO abre dialogo (tela que carrega 5 rotas abriria 5)', async () => {
    globalThis.fetch = vi.fn(() => resposta(403, RECUSA));
    await api.get('/api/relatorio').catch(() => {});
    expect(ouvido).toEqual([]);
  });

  it('sem_permissao em DELETE tambem avisa; pop_negado nao', async () => {
    globalThis.fetch = vi.fn(() => resposta(403, { codigo: 'sem_permissao', permissao: 'sistema.admin', pedido_possivel: false }));
    await api.delete('/api/bases/1').catch(() => {});
    globalThis.fetch = vi.fn(() => resposta(403, { codigo: 'pop_negado' }));
    await api.put('/api/x', {}).catch(() => {});
    expect(ouvido).toEqual([EVENTO_PERMISSAO]);
  });

  it('trocar_senha avisa a troca mesmo em GET', async () => {
    globalThis.fetch = vi.fn(() => resposta(403, { codigo: 'trocar_senha' }));
    await api.get('/api/painel').catch(() => {});
    expect(ouvido).toEqual([EVENTO_TROCAR_SENHA]);
  });

  it('recusa que so traz aviso (409 bot desligado) mostra o aviso, nao "Erro na requisição"', async () => {
    const aviso = 'Bot está desligado no painel. Ligue o bot para disparar cobrança em lote.';
    globalThis.fetch = vi.fn(() => resposta(409, { ok: false, botDesligado: true, aviso }));
    const err = await api.post('/api/cobrar/manual', { data: '30' }).catch(e => e);
    expect(err.message).toBe(aviso);
    expect(err.status).toBe(409);
  });

  it('401 continua derrubando a sessao', async () => {
    globalThis.fetch = vi.fn(() => resposta(401, { codigo: 'sessao_revogada' }));
    await api.get('/api/painel').catch(() => {});
    expect(ouvido).toEqual(['jme:sessao-expirada']);
    expect(localStorage.getItem('jme_token')).toBeNull();
  });
});

describe('buscarEu', () => {
  beforeEach(() => localStorage.setItem('jme_token', 't'));

  it('ok, antigo (404 ou HTML), sem sessao (401) e fora (rede)', async () => {
    globalThis.fetch = vi.fn(() => resposta(200, { id: 'a' }));
    expect(await buscarEu()).toEqual({ estado: 'ok', eu: { id: 'a' } });
    globalThis.fetch = vi.fn(() => resposta(404, {}));
    expect(await buscarEu()).toEqual({ estado: 'antigo' });
    globalThis.fetch = vi.fn(() => resposta(200, new Error('html'), 'text/html'));
    expect(await buscarEu()).toEqual({ estado: 'antigo' });
    globalThis.fetch = vi.fn(() => Promise.reject(new Error('rede')));
    expect(await buscarEu()).toEqual({ estado: 'fora' });
    globalThis.fetch = vi.fn(() => resposta(500, {}));
    expect(await buscarEu()).toEqual({ estado: 'fora' });
    globalThis.fetch = vi.fn(() => resposta(401, {}));
    expect(await buscarEu()).toEqual({ estado: 'sem_sessao' });
    expect(localStorage.getItem('jme_token')).toBeNull();
    expect(await buscarEu()).toEqual({ estado: 'sem_sessao' });
  });
});
