import { describe, it, expect, vi } from 'vitest';
import {
  ALVO_BYTES_FOTO, ErroFoto, classificarFalhaFoto, comprimirFoto, contadoresFotoDaResposta, corpoFoto, criarFilaFotos, dimensoesAlvo, dimensoesDoCabecalho, pendentesPorItem,
} from './fotosOs';

const MB = 1024 * 1024;
const jpeg = (n) => { const b = new Uint8Array(n); b.set([0xff, 0xd8, 0xff]); b[n - 2] = 0xff; b[n - 1] = 0xd9; return b; };
const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });

function canvasDeMentira() {
  const ctx = { fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: '' };
  return { width: 0, height: 0, getContext: () => ctx, ctx };
}

const jpegComTamanho = (largura, altura) => new Uint8Array([
  0xff, 0xd8, // SOI
  0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, // APP0 pequeno
  0xff, 0xc0, 0x00, 0x0b, 0x08, // SOF0
  (altura >> 8) & 0xff, altura & 0xff,
  (largura >> 8) & 0xff, largura & 0xff,
  0x01, 0x01, 0x11, 0x00,
  0xff, 0xd9, 0x00, // padding p/ >= 24 bytes
]);

const pngComTamanho = (largura, altura) => new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  (largura >>> 24) & 0xff, (largura >>> 16) & 0xff, (largura >>> 8) & 0xff, largura & 0xff,
  (altura >>> 24) & 0xff, (altura >>> 16) & 0xff, (altura >>> 8) & 0xff, altura & 0xff,
]);

describe('dimensoesDoCabecalho', () => {
  it('le largura e altura de JPEG e PNG sem decodificar pixels', () => {
    expect(dimensoesDoCabecalho(jpegComTamanho(4000, 3000))).toEqual({ largura: 4000, altura: 3000 });
    expect(dimensoesDoCabecalho(pngComTamanho(3000, 4000))).toEqual({ largura: 3000, altura: 4000 });
    expect(dimensoesDoCabecalho(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});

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

  it('decodifica foto grande ja reduzida com createImageBitmap e avisa "tire em resolução menor" se falhar', async () => {
    const bitmapOriginal = globalThis.createImageBitmap;
    const imgOriginal = globalThis.Image;
    const revokeOriginal = URL.revokeObjectURL;
    const createOriginal = URL.createObjectURL;
    const createBitmapMock = vi.fn().mockResolvedValue({ width: 1600, height: 1200, close: vi.fn() });
    globalThis.createImageBitmap = createBitmapMock;
    try {
      const arquivoGrande = new Blob([jpegComTamanho(8000, 6000)], { type: 'image/jpeg' });
      const canvas = canvasDeMentira();
      await comprimirFoto(arquivoGrande, {
        criarCanvas: () => canvas,
        paraBlob: async () => ({ size: 500 * 1024 }),
        lerBytes: async () => jpeg(500),
      });
      expect(createBitmapMock).toHaveBeenCalledWith(arquivoGrande, {
        imageOrientation: 'from-image', resizeWidth: 1600, resizeQuality: 'high',
      });

      // Foto em pe usa resizeHeight; foto pequena nao amplia
      createBitmapMock.mockClear();
      const arquivoEmPe = new Blob([pngComTamanho(3000, 4000)], { type: 'image/png' });
      await comprimirFoto(arquivoEmPe, {
        criarCanvas: canvasDeMentira, paraBlob: async () => ({ size: 100 }), lerBytes: async () => jpeg(100),
      });
      expect(createBitmapMock).toHaveBeenCalledWith(arquivoEmPe, {
        imageOrientation: 'from-image', resizeHeight: 1600, resizeQuality: 'high',
      });

      createBitmapMock.mockClear();
      const arquivoPequeno = new Blob([jpegComTamanho(800, 600)], { type: 'image/jpeg' });
      await comprimirFoto(arquivoPequeno, {
        criarCanvas: canvasDeMentira, paraBlob: async () => ({ size: 100 }), lerBytes: async () => jpeg(100),
      });
      expect(createBitmapMock).toHaveBeenCalledWith(arquivoPequeno, { imageOrientation: 'from-image' });

      // Se createImageBitmap e <img> falharem, pede resolucao menor
      createBitmapMock.mockRejectedValue(new Error('OOM'));
      URL.createObjectURL = () => 'blob:teste';
      URL.revokeObjectURL = vi.fn();
      globalThis.Image = class {
        set src(_v) { Promise.resolve().then(() => this.onerror?.()); }
      };
      await expect(comprimirFoto(arquivoGrande, { criarCanvas: canvasDeMentira }))
        .rejects.toThrow(/tire em resolução menor/i);
    } finally {
      globalThis.createImageBitmap = bitmapOriginal;
      globalThis.Image = imgOriginal;
      URL.createObjectURL = createOriginal;
      URL.revokeObjectURL = revokeOriginal;
    }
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

  it('recusa definitiva nao tenta sozinha; descartar tira da fila; recusada nao vai pro storage e limparRecusadas remove', async () => {
    const armazem = armazemDeMentira();
    const enviar = vi.fn().mockRejectedValue(erroHttp(409, { codigo: 'fotos_demais' }));
    const fila = novaFila(enviar, armazem);
    await fila.adicionar({ osId: 's1', base64: 'A' }).envio;
    const x = fila.doOs('s1')[0];
    expect(x.estado).toBe('recusada');
    expect(armazem.m.size).toBe(0); // recusada nao ocupa o storage nem volta ao recarregar
    await fila.tentar(x.id);
    await fila.tentarTodas();
    expect(enviar).toHaveBeenCalledTimes(1);
    fila.limparRecusadas('s1', [x.id]);
    expect(fila.doOs('s1')).toEqual([]);

    // Descartar tambem tira da fila
    await fila.adicionar({ osId: 's1', base64: 'B' }).envio;
    fila.descartar(fila.doOs('s1')[0].id);
    expect(fila.doOs('s1')).toEqual([]);
  });

  it('limparOs remove toda a fila daquela OS (memoria e storage) sem mexer nas outras OS', async () => {
    const armazem = armazemDeMentira();
    const fila = novaFila(vi.fn().mockRejectedValue(new TypeError('Failed to fetch')), armazem);
    await fila.adicionar({ osId: 's1', base64: 'A' }).envio;
    await fila.adicionar({ osId: 's2', base64: 'B' }).envio;
    fila.limparOs('s1');
    expect(fila.doOs('s1')).toEqual([]);
    expect(fila.doOs('s2')).toHaveLength(1);
    const depois = novaFila(vi.fn(), armazem);
    expect(depois.doOs('s1')).toEqual([]);
    expect(depois.doOs('s2')).toHaveLength(1);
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

  it('storage cheio: apaga a chave antiga (lista velha nunca volta) e segue na memoria', async () => {
    const m = new Map();
    let encheu = false;
    const armazem = {
      getItem: (k) => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => {
        if (encheu) throw new Error('QuotaExceededError');
        m.set(k, String(v));
      },
      removeItem: vi.fn((k) => m.delete(k)),
    };
    const fila = novaFila(vi.fn().mockRejectedValue(new TypeError('x')), armazem);
    await fila.adicionar({ osId: 's1', base64: 'ANTIGA' }).envio;
    expect(m.size).toBe(1);

    // Storage enche ao adicionar a segunda foto: a chave velha e apagada.
    encheu = true;
    await fila.adicionar({ osId: 's1', base64: 'GRANDE' }).envio;
    expect(fila.doOs('s1')).toHaveLength(2);
    expect(fila.soNaMemoria()).toBe(true);
    expect(armazem.removeItem).toHaveBeenCalledWith('jme_os_fotos_fila');
    expect(m.size).toBe(0);

    // Recarregar nunca ressuscita a lista velha que estava salva antes.
    const depois = novaFila(vi.fn(), armazem);
    expect(depois.doOs('s1')).toEqual([]);
  });

  it('pendentesPorItem conta o que ainda nao chegou (recusada nao conta)', () => {
    expect(pendentesPorItem([{ itemId: 'a', estado: 'esperando' }, { itemId: 'a', estado: 'enviando' }, { itemId: null, estado: 'esperando' }, { itemId: 'b', estado: 'recusada' }]))
      .toEqual({ a: 2, '': 1 });
  });

  it('contadoresFotoDaResposta pega so os contadores, nunca status nem versao', () => {
    expect(contadoresFotoDaResposta({
      ok: true,
      foto: { id: 'f1' },
      os: { id: 's1', status: 'agendada', versao: 1, cliente_nome: 'Velho', fotos_total: 2, fotos_por_item: { a: 1 }, fotos_enviadas: 2 },
    }, 's1')).toEqual({ id: 's1', fotos_total: 2, fotos_por_item: { a: 1 }, fotos_enviadas: 2 });
    expect(contadoresFotoDaResposta({ ok: true, os: { id: 's1', status: 'agendada' } }, 's1')).toBeNull();
  });
});
