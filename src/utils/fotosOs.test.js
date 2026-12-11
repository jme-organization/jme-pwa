import { describe, it, expect, vi } from 'vitest';
import {
  ALVO_BYTES_FOTO, ErroFoto, classificarFalhaFoto, comprimirFoto, corpoFoto, criarFilaFotos, dimensoesAlvo, pendentesPorItem,
} from './fotosOs';

const MB = 1024 * 1024;
const jpeg = (n) => { const b = new Uint8Array(n); b.set([0xff, 0xd8, 0xff]); b[n - 2] = 0xff; b[n - 1] = 0xd9; return b; };
const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });

function canvasDeMentira() {
  const ctx = { fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: '' };
  return { width: 0, height: 0, getContext: () => ctx, ctx };
}

describe('dimensoesAlvo', () => {
  it('lado maior em ate 1600, sem aumentar e sem distorcer', () => {
    expect(dimensoesAlvo(4000, 3000)).toEqual({ largura: 1600, altura: 1200 });
    expect(dimensoesAlvo(3000, 4000)).toEqual({ largura: 1200, altura: 1600 });
    expect(dimensoesAlvo(800, 600)).toEqual({ largura: 800, altura: 600 });
    expect(dimensoesAlvo(0, 600)).toBeNull();
  });
});

describe('comprimirFoto', () => {
  it('foto de 8 MB da camera vira JPEG de 1600 px abaixo do alvo, baixando a qualidade', async () => {
    const arquivo = { name: 'camera.jpg', type: 'image/jpeg', size: 8 * MB };
    const canvas = canvasDeMentira();
    const qualidades = [];
    const r = await comprimirFoto(arquivo, {
      carregar: async () => ({ width: 4000, height: 3000 }),
      criarCanvas: () => canvas,
      paraBlob: async (_c, q) => { qualidades.push(q); return { size: q > 0.7 ? 2.4 * MB : 0.9 * MB, q }; },
      lerBytes: async (blob) => jpeg(Math.round(blob.size)),
    });
    expect(canvas.ctx.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 1200);
    expect(qualidades).toEqual([0.82, 0.72, 0.62]); // parou na primeira que coube
    expect(r.tamanho).toBeLessThanOrEqual(ALVO_BYTES_FOTO);
    expect(r.original).toBe(8 * MB);
    expect(r.base64.startsWith('/9j/')).toBe(true); // FF D8 FF
    expect(canvas.width).toBe(0); // memoria liberada
  });

  it('recusa o que nao e foto, foto ilegivel e resultado acima de 5 MB', async () => {
    await expect(comprimirFoto({ type: 'application/pdf', size: 10 })).rejects.toBeInstanceOf(ErroFoto);
    await expect(comprimirFoto({ type: 'image/jpeg', size: 10 }, { carregar: async () => ({ width: 0, height: 0 }), criarCanvas: canvasDeMentira }))
      .rejects.toThrow(/tamanho/);
    await expect(comprimirFoto({ type: 'image/jpeg', size: 10 }, {
      carregar: async () => ({ width: 10, height: 10 }), criarCanvas: canvasDeMentira, paraBlob: async () => ({ size: 6 * MB }), lerBytes: async () => jpeg(10),
    })).rejects.toThrow(/5 MB/);
    await expect(comprimirFoto({ type: 'image/jpeg', size: 10 }, {
      carregar: async () => ({ width: 10, height: 10 }), criarCanvas: canvasDeMentira, paraBlob: async () => ({ size: 100 }), lerBytes: async () => new Uint8Array([1, 2, 3]),
    })).rejects.toThrow(/preparar/);
  });
});

describe('classificarFalhaFoto', () => {
  it('rede tenta de novo, armazenamento pede justificativa, recusa so descarta', () => {
    expect(classificarFalhaFoto(new TypeError('Failed to fetch')).tipo).toBe('rede');
    expect(classificarFalhaFoto(new Error('O servidor demorou demais para responder.')).tipo).toBe('rede');
    expect(classificarFalhaFoto(erroHttp(502)).tipo).toBe('rede');
    expect(classificarFalhaFoto(erroHttp(400, { codigo: 'arquivo_incompleto' })).tipo).toBe('rede');
    expect(classificarFalhaFoto(erroHttp(503, { codigo: 'armazenamento_indisponivel' })).tipo).toBe('armazenamento');
    expect(classificarFalhaFoto(erroHttp(503, { codigo: 'armazenamento_falhou' })).tipo).toBe('armazenamento');
    for (const c of ['arquivo_grande', 'tipo_arquivo', 'fotos_demais', 'os_fora_de_execucao']) {
      expect(classificarFalhaFoto(erroHttp(c === 'arquivo_grande' ? 413 : 409, { codigo: c })).tipo).toBe('recusada');
    }
    expect(classificarFalhaFoto(erroHttp(413)).tipo).toBe('recusada'); // corpo > 7 MB, antes do handler
  });
});

function armazemDeMentira() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

describe('fila de fotos', () => {
  const novaFila = (enviar, armazem = armazemDeMentira()) => {
    let n = 0;
    return criarFilaFotos({ enviar, armazem, gerarChave: () => `foto-chave-${++n}`, agora: () => 1000 });
  };

  it('envio ok sai da fila e avisa com a resposta do servidor', async () => {
    const enviar = vi.fn().mockResolvedValue({ foto: { id: 'f1' }, os: { id: 's1', fotos_total: 1 } });
    const fila = novaFila(enviar);
    const eventos = [];
    fila.assinar((ev) => eventos.push(ev));
    const { envio } = fila.adicionar({ osId: 's1', itemId: 'foto_rx', base64: '/9j/AA', tamanho: 10 });
    expect(fila.doOs('s1')[0].estado).toBe('enviando');
    await envio;
    expect(corpoFoto(enviar.mock.calls[0][0])).toEqual({ chave: 'foto-chave-1', conteudo_base64: '/9j/AA', item_id: 'foto_rx' });
    expect(fila.doOs('s1')).toEqual([]);
    expect(eventos.find((e) => e.tipo === 'enviada').resposta.os.fotos_total).toBe(1);
  });

  it('sem sinal: fica esperando, a mesma chave vai na nova tentativa, e as outras fotos seguem', async () => {
    const enviar = vi.fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ foto: { id: 'f2' } })
      .mockResolvedValueOnce({ foto: { id: 'f1' } });
    const fila = novaFila(enviar);
    await fila.adicionar({ osId: 's1', base64: 'A', tamanho: 1 }).envio;
    await fila.adicionar({ osId: 's1', base64: 'B', tamanho: 1 }).envio;
    expect(fila.doOs('s1')).toHaveLength(1);
    const presa = fila.doOs('s1')[0];
    expect(presa).toMatchObject({ estado: 'esperando', base64: 'A', armazenamento: false });
    expect(presa.erro).toMatch(/Sem sinal/);
    await fila.tentar(presa.id);
    expect(enviar.mock.calls[2][0].chave).toBe(enviar.mock.calls[0][0].chave);
    expect(fila.doOs('s1')).toEqual([]);
  });

  it('recusa definitiva nao tenta sozinha; descartar tira da fila', async () => {
    const enviar = vi.fn().mockRejectedValue(erroHttp(409, { codigo: 'fotos_demais' }));
    const fila = novaFila(enviar);
    await fila.adicionar({ osId: 's1', base64: 'A' }).envio;
    const x = fila.doOs('s1')[0];
    expect(x.estado).toBe('recusada');
    await fila.tentar(x.id);
    await fila.tentarTodas();
    expect(enviar).toHaveBeenCalledTimes(1);
    fila.descartar(x.id);
    expect(fila.doOs('s1')).toEqual([]);
  });

  it('armazenamento fora: marca a foto (a folha mostra a justificativa)', async () => {
    const fila = novaFila(vi.fn().mockRejectedValue(erroHttp(503, { codigo: 'armazenamento_indisponivel' })));
    await fila.adicionar({ osId: 's1', base64: 'A' }).envio;
    expect(fila.doOs('s1')[0]).toMatchObject({ estado: 'esperando', armazenamento: true });
  });

  it('a fila sobrevive a recarregar a pagina (volta esperando, sem enviar sozinha)', async () => {
    const armazem = armazemDeMentira();
    const fila = novaFila(vi.fn().mockRejectedValue(new TypeError('Failed to fetch')), armazem);
    await fila.adicionar({ osId: 's1', itemId: 'foto_rx', base64: 'A' }).envio;
    const enviar2 = vi.fn().mockResolvedValue({});
    const depois = novaFila(enviar2, armazem);
    expect(depois.doOs('s1')).toEqual([expect.objectContaining({ estado: 'esperando', itemId: 'foto_rx' })]);
    expect(enviar2).not.toHaveBeenCalled();
    await depois.tentarTodas('s1');
    expect(enviar2).toHaveBeenCalledTimes(1);
    expect(armazem.m.size).toBe(0);
  });

  it('storage cheio: a fila segue na memoria e avisa', async () => {
    const cheio = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => {} };
    const fila = novaFila(vi.fn().mockRejectedValue(new TypeError('x')), cheio);
    await fila.adicionar({ osId: 's1', base64: 'A' }).envio;
    expect(fila.doOs('s1')).toHaveLength(1);
    expect(fila.soNaMemoria()).toBe(true);
  });

  it('pendentesPorItem conta o que ainda nao chegou (recusada nao conta)', () => {
    expect(pendentesPorItem([{ itemId: 'a', estado: 'esperando' }, { itemId: 'a', estado: 'enviando' }, { itemId: null, estado: 'esperando' }, { itemId: 'b', estado: 'recusada' }]))
      .toEqual({ a: 2, '': 1 });
  });
});
