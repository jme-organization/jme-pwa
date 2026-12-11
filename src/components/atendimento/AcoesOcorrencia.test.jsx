import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';

const postMock = vi.fn();
vi.mock('../../api/client', () => ({ api: { post: (...a) => postMock(...a), patch: vi.fn(), get: vi.fn() } }));

import { AcoesOcorrencia } from './AcoesOcorrencia';

afterEach(cleanup);

const OC = { id: 'o1', status: 'aberta', em_aberto: true, prioridade: 'normal', tipo: 't', setor: 's', classificacoes: [], versao: 1 };
const escrever = async (fazer) => { await fazer(); return { ok: true }; };

describe('AcoesOcorrencia', () => {
  it('a folha de encerrar manda a versao de quando abriu, nao a que chegou depois pelo SSE', async () => {
    postMock.mockResolvedValue({ ok: true });
    const props = { config: {}, eu: { id: 'ana' }, pessoas: null, escrever, ocupado: false };
    const { rerender } = render(<AcoesOcorrencia oc={OC} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar' }));
    // Outra pessoa mudou a ocorrencia enquanto a folha estava aberta.
    rerender(<AcoesOcorrencia oc={{ ...OC, versao: 2 }} {...props} />);
    fireEvent.change(screen.getByLabelText('Solução'), { target: { value: 'Resolvido' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Encerrar' }).at(-1));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/atendimento/ocorrencias/o1/status', { versao: 1, status: 'encerrada', solucao: 'Resolvido' }, 20000));
  });
});
