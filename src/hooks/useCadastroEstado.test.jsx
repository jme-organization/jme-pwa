import { describe, it, expect, vi, beforeEach } from 'vitest';

const getMock = vi.fn();
let token = 'tk-ana';
vi.mock('../api/client', () => ({
  api: { get: (...a) => getMock(...a) },
  getToken: () => token,
}));

import { lerEstadoCadastro, esquecerEstadoCadastro } from './useCadastroEstado';

const erro = (status) => Object.assign(new Error('x'), { status });

beforeEach(() => { getMock.mockReset(); esquecerEstadoCadastro(); token = 'tk-ana'; });

describe('lerEstadoCadastro', () => {
  it('ligado, desligado (503/404), sem acesso (403) e erro de rede', async () => {
    getMock.mockResolvedValueOnce({ ok: true, ligado: true });
    expect((await lerEstadoCadastro()).estado).toBe('ligado');
    for (const [status, esperado] of [[503, 'desligado'], [404, 'desligado'], [403, 'sem_acesso'], [500, 'erro']]) {
      esquecerEstadoCadastro();
      getMock.mockRejectedValueOnce(erro(status));
      expect((await lerEstadoCadastro()).estado).toBe(esperado);
    }
    esquecerEstadoCadastro();
    getMock.mockResolvedValueOnce({ ok: true, ligado: false });
    expect((await lerEstadoCadastro()).estado).toBe('desligado');
  });
  it('guarda por sessao: mesma pessoa le uma vez; trocou o token (sair/entrar), le de novo', async () => {
    getMock.mockResolvedValue({ ok: true, ligado: true });
    await lerEstadoCadastro();
    await lerEstadoCadastro();
    expect(getMock).toHaveBeenCalledTimes(1);
    token = 'tk-joao';
    getMock.mockRejectedValueOnce(erro(403));
    expect((await lerEstadoCadastro()).estado).toBe('sem_acesso');
    expect(getMock).toHaveBeenCalledTimes(2);
  });
  it('erro de rede nao fica guardado; forcar le de novo; validade de 5 min', async () => {
    getMock.mockRejectedValueOnce(erro(500));
    await lerEstadoCadastro();
    getMock.mockResolvedValue({ ok: true, ligado: true });
    expect((await lerEstadoCadastro()).estado).toBe('ligado');
    await lerEstadoCadastro({ forcar: true });
    await lerEstadoCadastro({ agora: Date.now() + 6 * 60 * 1000 });
    expect(getMock).toHaveBeenCalledTimes(4);
  });
});
