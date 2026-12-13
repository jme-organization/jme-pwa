// Fatia E3 (issue #17): checklist e fotos da OS. Um bloco por cenario Gherkin
// da issue, mais o que o contrato do backend pede (justificativa so com o
// armazenamento fora, remover foto no despacho, cadastro dos checklists).
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
const putMock = vi.fn();
vi.mock('../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a), put: (...a) => putMock(...a), patch: vi.fn() },
  getToken: () => 'tk',
}));
vi.mock('../hooks/useSSEData', () => ({ useAoMudarRecurso: () => {}, aoReconectarSse: () => () => {} }));

let permissoes = null;
let eu = { id: 'tec1', nome: 'Tito' };
vi.mock('../contexts/AuthContext', () => ({
  usePode: () => (p) => (permissoes === null ? true : permissoes.includes(p)),
  useEu: () => eu,
}));

// A compressao de verdade precisa de canvas (o jsdom nao tem): o teste dela
// mora em utils/fotosOs.test.js. Aqui so se confere que a tela comprime
// ANTES de enviar e manda o resultado, nunca o arquivo original.
const comprimirMock = vi.fn();
vi.mock('../utils/fotosOs', async (original) => ({ ...(await original()), comprimirFoto: (...a) => comprimirMock(...a) }));

import { PageOs } from './os';
import { PageMinhasOs } from './minhasOs';
import { PageAtendimentoConfig } from './atendimentoConfig';
import { esquecerEstadoOs } from '../hooks/useOsEstado';
import { esquecerConfigAtendimento } from '../hooks/useAtendimentoEstado';
import { esquecerFilaFotos } from '../hooks/useFotosOs';
import { hojeBrt } from '../utils/os';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });
const HOJE = hojeBrt();
const MB = 1024 * 1024;

// Dados de mentira: nenhum nome, telefone ou endereco real.
const umaOs = (id, extra = {}) => ({
  id, numero: 'OS-2026-000001', status: 'em_execucao', em_aberto: true, prioridade: 'normal', motivo: 'instalacao',
  cliente_nome: 'Cliente Teste', contrato_id: '900', ocorrencia_id: 'o1', protocolo: '2026-000001',
  endereco: { logradouro: 'Rua Exemplo', numero: '10', bairro: 'Centro', cidade: 'Cidade', uf: 'PE' },
  contato: { nome: 'Contato Teste', telefone: '81900000000' },
  tecnico_id: 'tec1', tecnico_nome: 'Tito', auxiliares: [], auxiliares_nomes: [], equipe: ['tec1'],
  agenda: { data: HOJE, janela: 'manha', hora: null }, agenda_data: HOJE, versao: 4, fotos_total: 0, fotos_por_item: {}, ...extra,
});
const ITENS = [
  { id: 'serial_onu', nome: 'Serial da ONU', tipo: 'texto', obrigatorio: true, ativo: true },
  { id: 'rx_dbm', nome: 'Rx (dBm)', tipo: 'numero', obrigatorio: true, ativo: true },
  { id: 'foto_potencia', nome: 'Foto da potência', tipo: 'foto', obrigatorio: true, ativo: true },
];
const CHECKLIST = { itens: ITENS, faltando: [], limite_fotos: 10 };

let rotas;
function servir(extra = {}) {
  rotas = {
    '/api/atendimento/os': () => Promise.resolve({ ok: true, itens: [umaOs('s1')], proximo: null }),
    '/api/atendimento/os/minhas': () => Promise.resolve({ ok: true, hoje: HOJE, cortado: false, itens: [umaOs('s1')] }),
    '/api/atendimento/os/s1': () => Promise.resolve({ ok: true, os: umaOs('s1'), eventos: [], checklist: CHECKLIST }),
    '/api/atendimento/os/s1/fotos': () => Promise.resolve({ ok: true, fotos: [], limite: 10, armazenamento_disponivel: true }),
    ...extra,
  };
  getMock.mockImplementation((url) => {
    const r = rotas[url.split('?')[0]];
    return r ? r(url) : Promise.reject(erroHttp(404));
  });
}

const desenhar = (url) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route element={<Outlet context={{ pop: 'Todos' }} />}>
        <Route path="/painel/os" element={<PageOs />} />
        <Route path="/painel/minhas-os" element={<PageMinhasOs />} />
        <Route path="/painel/atendimento/config" element={<PageAtendimentoConfig />} />
      </Route>
    </Routes>
  </MemoryRouter>,
);

const postsPara = (fim) => postMock.mock.calls.filter(([u]) => u.endsWith(fim));
const abrirConcluir = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Concluir' }));
  const folha = await screen.findByRole('dialog', { name: 'Concluir OS-2026-000001' });
  await within(folha).findByLabelText(/Serial da ONU/);
  return folha;
};
const tirarFoto = (onde, rotulo, arquivo) => fireEvent.change(within(onde).getByLabelText(rotulo), { target: { files: [arquivo] } });
const fotoDe8Mb = () => new globalThis.File([new Uint8Array(16)], 'IMG_0001.jpg', { type: 'image/jpeg' });

beforeEach(() => {
  getMock.mockReset(); postMock.mockReset(); putMock.mockReset(); comprimirMock.mockReset();
  esquecerEstadoOs(); esquecerConfigAtendimento(); esquecerFilaFotos();
  permissoes = ['os.executar']; eu = { id: 'tec1', nome: 'Tito' };
  try { localStorage.clear(); } catch { /* sem storage */ }
  comprimirMock.mockResolvedValue({ base64: '/9j/COMPRIMIDA', tamanho: 900 * 1024, largura: 1600, altura: 1200, original: 8 * MB });
});
afterEach(cleanup);

describe('Cenário: Concluir com item faltando', () => {
  it('409 checklist_incompleto: ve a lista do que falta, e o rascunho continua la (tela e aparelho)', async () => {
    servir();
    postMock.mockRejectedValueOnce(erroHttp(409, {
      codigo: 'checklist_incompleto', faltando: [{ id: 'rx_dbm', nome: 'Rx (dBm)', tipo: 'numero' }, { id: 'foto_potencia', nome: 'Foto da potência', tipo: 'foto' }],
      armazenamento_disponivel: true, ignorados: [],
    }));
    desenhar('/painel/minhas-os');
    const folha = await abrirConcluir();
    fireEvent.change(within(folha).getByLabelText(/Serial da ONU/), { target: { value: 'ZTEG1234' } });
    fireEvent.change(within(folha).getByLabelText('Serviço prestado'), { target: { value: 'Instalação feita' } });
    fireEvent.change(within(folha).getByLabelText('Recebido por'), { target: { value: 'Maria Teste' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir OS' }));

    expect(await within(folha).findByText('Falta: Rx (dBm), Foto da potência.')).toBeTruthy();
    expect(postsPara('/concluir')[0][1]).toMatchObject({
      versao: 4, servico_prestado: 'Instalação feita', recebido_por: { nome: 'Maria Teste' }, checklist: { serial_onu: 'ZTEG1234' },
    });
    expect(screen.getByRole('dialog', { name: 'Concluir OS-2026-000001' })).toBeTruthy();
    expect(within(folha).getByLabelText(/Serial da ONU/).value).toBe('ZTEG1234');
    expect(within(folha).getByLabelText(/Rx \(dBm\)/).getAttribute('aria-invalid')).toBe('true');
    expect(JSON.parse(localStorage.getItem('jme_os_checklist:s1')).respostas).toEqual({ serial_onu: 'ZTEG1234' });

    // Fecha e abre de novo: continua tudo la (o rascunho e do aparelho).
    fireEvent.click(within(folha).getByRole('button', { name: 'Voltar' }));
    const de_novo = await abrirConcluir();
    expect(within(de_novo).getByLabelText(/Serial da ONU/).value).toBe('ZTEG1234');
    expect(within(de_novo).getByLabelText('Recebido por').value).toBe('Maria Teste');

    // Preenche o que faltava e conclui: numero com virgula vira numero.
    postMock.mockResolvedValueOnce({ ok: true, os: umaOs('s1', { status: 'concluida', em_aberto: false, versao: 5 }), ocorrencia: { id: 'o1', os_em_aberto: 0, sugerir_encerrar: true }, ignorados: [] });
    fireEvent.change(within(de_novo).getByLabelText(/Rx \(dBm\)/), { target: { value: '-19,5' } });
    fireEvent.click(within(de_novo).getByRole('button', { name: 'Concluir OS' }));
    await waitFor(() => expect(postsPara('/concluir')).toHaveLength(2));
    expect(postsPara('/concluir')[1][1].checklist).toEqual({ serial_onu: 'ZTEG1234', rx_dbm: -19.5 });
    await waitFor(() => expect(localStorage.getItem('jme_os_checklist:s1')).toBeNull());
  });

  it('409 com ignorados mostra o aviso dentro da folha aberta', async () => {
    servir();
    postMock.mockRejectedValueOnce(erroHttp(409, {
      codigo: 'checklist_incompleto',
      faltando: [{ id: 'rx_dbm', nome: 'Rx (dBm)', tipo: 'numero' }],
      armazenamento_disponivel: true,
      ignorados: ['antigo_1', 'antigo_2'],
    }));
    desenhar('/painel/minhas-os');
    const folha = await abrirConcluir();
    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir OS' }));
    expect(await within(folha).findByText('Falta: Rx (dBm).')).toBeTruthy();
    expect(within(folha).getByText('2 respostas do checklist foram ignoradas: o item mudou no cadastro.')).toBeTruthy();
  });

  it('numero que nao e numero nao sai do aparelho', async () => {
    servir();
    desenhar('/painel/minhas-os');
    const folha = await abrirConcluir();
    fireEvent.change(within(folha).getByLabelText(/Rx \(dBm\)/), { target: { value: '-19x' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir OS' }));
    expect(await within(folha).findByText('Escreva só o número (ex.: -19,5).')).toBeTruthy();
    expect(postsPara('/concluir')).toHaveLength(0);
  });
});

describe('Cenário: Foto pela câmera', () => {
  it('foto de 8 MB: comprime antes de enviar e a foto aparece na OS', async () => {
    servir();
    postMock.mockImplementation((url) => (url.endsWith('/fotos')
      ? Promise.resolve({ ok: true, foto: { id: 'f1' }, os: umaOs('s1', { fotos_total: 1, fotos_por_item: { foto_potencia: 1 } }) })
      : Promise.reject(erroHttp(500))));
    desenhar('/painel/minhas-os');
    const folha = await abrirConcluir();
    const arquivo = fotoDe8Mb();
    Object.defineProperty(arquivo, 'size', { value: 8 * MB });
    tirarFoto(folha, 'Foto: Foto da potência', arquivo);

    await waitFor(() => expect(postsPara('/fotos')).toHaveLength(1));
    expect(comprimirMock).toHaveBeenCalledWith(arquivo);
    const [url, corpo] = postsPara('/fotos')[0];
    expect(url).toBe('/api/atendimento/os/s1/fotos');
    expect(corpo).toEqual({ chave: expect.stringMatching(/^foto-/), conteudo_base64: '/9j/COMPRIMIDA', item_id: 'foto_potencia', nome_arquivo: 'IMG_0001.jpg' });
    expect(await within(folha).findByText('1 foto enviada')).toBeTruthy();
  });

  it('na gaveta: foto avulsa enviada aparece na lista de fotos da OS', async () => {
    let fotos = [];
    servir({ '/api/atendimento/os/s1/fotos': () => Promise.resolve({ ok: true, fotos, limite: 10, armazenamento_disponivel: true }) });
    postMock.mockImplementation((url) => {
      if (!url.endsWith('/fotos')) return Promise.reject(erroHttp(500));
      fotos = [{ id: 'f1', item_id: null, legenda: null, criado_em: '2026-12-10T12:00:00Z', por: { nome: 'Tito' }, tamanho_bytes: 900 * 1024, url: 'https://exemplo.invalid/f1.jpg' }];
      return Promise.resolve({ ok: true, foto: { id: 'f1' }, os: umaOs('s1', { fotos_total: 1 }) });
    });
    desenhar('/painel/minhas-os?os=s1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ordem de serviço OS-2026-000001' });
    expect(await within(gaveta).findByText('Nenhuma foto nesta OS.')).toBeTruthy();
    tirarFoto(gaveta, 'Foto avulsa', fotoDe8Mb());
    const lista = await within(gaveta).findByRole('list', { name: 'Fotos da OS (1 de 10)' });
    expect(within(lista).getByRole('img').getAttribute('src')).toBe('https://exemplo.invalid/f1.jpg');
  });
  it('resposta atrasada do envio de foto aplica so os contadores, nunca o status nem a versao da OS', async () => {
    servir({
      '/api/atendimento/os/s1/fotos': () => Promise.resolve({
        ok: true, fotos: [{ id: 'f1', item_id: 'foto_potencia', url: 'https://exemplo.invalid/f1.jpg' }], limite: 10, armazenamento_disponivel: true,
      }),
    });
    postMock.mockImplementation((url) => {
      if (url.endsWith('/fotos')) {
        // Resposta traz status/versao velhos junto com os contadores novos.
        return Promise.resolve({
          ok: true,
          foto: { id: 'f1' },
          os: umaOs('s1', { status: 'agendada', versao: 1, fotos_total: 1, fotos_por_item: { foto_potencia: 1 }, fotos_enviadas: 1 }),
        });
      }
      if (url.endsWith('/concluir')) {
        return Promise.resolve({ ok: true, os: umaOs('s1', { status: 'concluida', em_aberto: false, versao: 5 }), ocorrencia: { id: 'o1', os_em_aberto: 0, sugerir_encerrar: true }, ignorados: [] });
      }
      return Promise.reject(erroHttp(500));
    });

    // Na folha Concluir: status nao volta para 'agendada' e o concluir continua habilitado com versao 4.
    desenhar('/painel/minhas-os');
    const folha = await abrirConcluir();
    tirarFoto(folha, 'Foto: Foto da potência', fotoDe8Mb());
    expect(await within(folha).findByText('1 foto enviada')).toBeTruthy();
    expect(within(folha).getByRole('button', { name: 'Concluir OS' }).disabled).toBe(false);
    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir OS' }));
    await waitFor(() => expect(postsPara('/concluir')).toHaveLength(1));
    expect(postsPara('/concluir')[0][1].versao).toBe(4);

    // Na gaveta (FotosOs): status da OS permanece 'Em execução' (nunca vira 'Agendada').
    cleanup();
    esquecerFilaFotos();
    desenhar('/painel/minhas-os?os=s1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ordem de serviço OS-2026-000001' });
    tirarFoto(gaveta, 'Foto avulsa', fotoDe8Mb());
    await within(gaveta).findByRole('list', { name: 'Fotos da OS (1 de 10)' });
    expect(within(gaveta).getByText('Em execução')).toBeTruthy();
    expect(within(gaveta).queryByText('Agendada')).toBeNull();
  });
});

describe('Cenário: Sem sinal', () => {
  it('a foto fica na fila do aparelho com "tentar de novo", sem travar o resto', async () => {
    servir();
    postMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    desenhar('/painel/minhas-os');
    const folha = await abrirConcluir();
    tirarFoto(folha, 'Foto: Foto da potência', fotoDe8Mb());

    const fila = await within(folha).findByRole('list', { name: 'Fotos ainda no aparelho' });
    expect(within(fila).getByText('Na fila do aparelho · 900 KB')).toBeTruthy();
    expect(within(fila).getByText(/Sem sinal/)).toBeTruthy();
    expect(within(folha).getByText('1 foto ainda não chegou ao servidor. Foto obrigatória na fila ainda conta como faltando.')).toBeTruthy();
    expect(within(folha).getByText('0 fotos enviadas · 1 na fila do aparelho')).toBeTruthy();
    // O resto segue: checklist editavel e o Concluir ativo.
    fireEvent.change(within(folha).getByLabelText(/Serial da ONU/), { target: { value: 'ZTEG1' } });
    expect(within(folha).getByRole('button', { name: 'Concluir OS' }).disabled).toBe(false);

    postMock.mockResolvedValueOnce({ ok: true, foto: { id: 'f1' }, os: umaOs('s1', { fotos_total: 1, fotos_por_item: { foto_potencia: 1 } }) });
    fireEvent.click(within(fila).getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(within(folha).queryByRole('list', { name: 'Fotos ainda no aparelho' })).toBeNull());
    expect(postsPara('/fotos')[1][1].chave).toBe(postsPara('/fotos')[0][1].chave); // nao duplica no servidor
    expect(await within(folha).findByText('1 foto enviada')).toBeTruthy();
  });

  it('ao concluir com fotos na fila, tenta reenviar antes; se chegar, conclui direto sem perguntar', async () => {
    servir();
    postMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    desenhar('/painel/minhas-os');
    const folha = await abrirConcluir();
    tirarFoto(folha, 'Foto: Foto da potência', fotoDe8Mb());
    await within(folha).findByRole('list', { name: 'Fotos ainda no aparelho' });

    // No toque de Concluir, reenvia a fila; como agora chega, conclui direto.
    postMock
      .mockResolvedValueOnce({ ok: true, foto: { id: 'f1' }, os: umaOs('s1', { fotos_total: 1, fotos_por_item: { foto_potencia: 1 } }) })
      .mockResolvedValueOnce({ ok: true, os: umaOs('s1', { status: 'concluida', em_aberto: false, versao: 5 }), ocorrencia: { id: 'o1', os_em_aberto: 0, sugerir_encerrar: true }, ignorados: [] });
    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir OS' }));
    await waitFor(() => expect(postsPara('/concluir')).toHaveLength(1));
    expect(postsPara('/fotos')).toHaveLength(2);
    expect(within(folha).queryByText(/serão perdidas/)).toBeNull();
  });

  it('armazenamento fora (503): tenta reenviar ao concluir, pede confirmacao de perda, manda justificativa e limpa a fila', async () => {
    servir();
    postMock
      .mockRejectedValueOnce(erroHttp(503, { codigo: 'armazenamento_indisponivel' }))
      .mockRejectedValueOnce(erroHttp(503, { codigo: 'armazenamento_indisponivel' }))
      .mockResolvedValueOnce({ ok: true, os: umaOs('s1', { status: 'concluida', em_aberto: false, versao: 5 }), ocorrencia: { id: 'o1', os_em_aberto: 1, sugerir_encerrar: false }, ignorados: [] });
    desenhar('/painel/minhas-os');
    const folha = await abrirConcluir();
    expect(within(folha).queryByLabelText('Por que ficou sem foto')).toBeNull();
    tirarFoto(folha, 'Foto: Foto da potência', fotoDe8Mb());
    const campo = await within(folha).findByLabelText('Por que ficou sem foto');
    fireEvent.change(campo, { target: { value: 'Armazenamento fora do ar na visita' } });

    // 1o toque tenta reenviar a fila; como ainda sobrou 1 foto, pede confirmacao antes de concluir.
    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir OS' }));
    expect(await within(folha).findByText('1 foto não chegou e será perdida — concluir mesmo assim?')).toBeTruthy();
    expect(postsPara('/fotos')).toHaveLength(2);
    expect(postsPara('/concluir')).toHaveLength(0);

    // 2o toque confirma a perda, conclui com justificativa e limpa a fila da OS.
    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir mesmo assim' }));
    await waitFor(() => expect(postsPara('/concluir')).toHaveLength(1));
    expect(postsPara('/concluir')[0][1].justificativa_sem_foto).toBe('Armazenamento fora do ar na visita');
    await waitFor(() => expect(localStorage.getItem('jme_os_fotos_fila')).toBeNull());
  });

  it('foto recusada e exibida e sai da fila quando a folha fecha', async () => {
    servir();
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'fotos_demais' }));
    desenhar('/painel/minhas-os');
    const folha = await abrirConcluir();
    tirarFoto(folha, 'Foto: Foto da potência', fotoDe8Mb());
    const fila = await within(folha).findByRole('list', { name: 'Fotos ainda no aparelho' });
    expect(within(fila).getByText(/Recusada/)).toBeTruthy();
    expect(localStorage.getItem('jme_os_fotos_fila')).toBeNull();

    // Fechar a folha depois de mostrar a recusada tira o item da fila.
    fireEvent.click(within(folha).getByRole('button', { name: 'Voltar' }));
    const deNovo = await abrirConcluir();
    expect(within(deNovo).queryByRole('list', { name: 'Fotos ainda no aparelho' })).toBeNull();
  });

  it('o 409 com armazenamento fora tambem mostra a justificativa', async () => {
    servir();
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'checklist_incompleto', faltando: [{ id: 'foto_potencia', nome: 'Foto da potência', tipo: 'foto' }], armazenamento_disponivel: false }));
    desenhar('/painel/minhas-os');
    const folha = await abrirConcluir();
    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir OS' }));
    expect(await within(folha).findByLabelText('Por que ficou sem foto')).toBeTruthy();
    expect(within(folha).getByText('Falta: Foto da potência.')).toBeTruthy();
  });
});

describe('Cenário: Revisão', () => {
  const dispensada = umaOs('s1', {
    status: 'concluida', em_aberto: false, fotos_total: 1,
    fotos_dispensadas: { itens: ['foto_potencia'], motivo: 'Armazenamento fora do ar', causa: 'falha', revisar: true, em: '2026-12-10T12:00:00Z', por: { nome: 'Tito' } },
  });

  it('o despacho ve a marca de revisao na lista e na gaveta, e tira a foto errada', async () => {
    permissoes = ['os.ver', 'os.despachar'];
    eu = { id: 'ana', nome: 'Ana' };
    servir({
      '/api/atendimento/os': () => Promise.resolve({ ok: true, itens: [dispensada], proximo: null }),
      '/api/atendimento/os/s1': () => Promise.resolve({ ok: true, os: dispensada, eventos: [], checklist: CHECKLIST }),
      '/api/atendimento/os/s1/fotos': () => Promise.resolve({ ok: true, limite: 10, armazenamento_disponivel: true,
        fotos: [{ id: 'f0123456789abcdef01234567', item_id: null, legenda: 'Fachada', criado_em: '2026-12-10T12:00:00Z', por: { nome: 'Tito' }, tamanho_bytes: 1000, url: 'https://exemplo.invalid/f.jpg' }] }),
      '/api/atendimento/os/tecnicos': () => Promise.resolve({ ok: true, tecnicos: [] }),
    });
    desenhar('/painel/os?status=todas');
    expect((await screen.findAllByText('Revisar fotos')).length).toBeGreaterThan(0);

    cleanup();
    desenhar('/painel/os?os=s1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ordem de serviço OS-2026-000001' });
    expect(await within(gaveta).findByText('Revisar fotos')).toBeTruthy();
    expect(within(gaveta).getByText(/Revisar: Concluída sem 1 foto obrigatória \(armazenamento de fotos falhou na visita\)\. Justificativa do técnico: Armazenamento fora do ar/)).toBeTruthy();

    postMock.mockResolvedValueOnce({ ok: true, foto: { id: 'f0123456789abcdef01234567' }, os: { ...dispensada, fotos_total: 0 }, arquivo: 'apagado' });
    fireEvent.click(await within(gaveta).findByRole('button', { name: 'Tirar foto' }));
    const folha = await screen.findByRole('dialog', { name: 'Tirar esta foto da OS' });
    expect(within(folha).getByRole('button', { name: 'Tirar a foto' }).disabled).toBe(true);
    fireEvent.change(within(folha).getByLabelText('Motivo'), { target: { value: 'Foto de outra casa' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Tirar a foto' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/atendimento/os/s1/fotos/f0123456789abcdef01234567/remover', { motivo: 'Foto de outra casa' }, 20000));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tirar esta foto da OS' })).toBeNull());
  });

  it('quem so executa nao ve o botao de tirar foto', async () => {
    servir({
      '/api/atendimento/os/s1': () => Promise.resolve({ ok: true, os: dispensada, eventos: [], checklist: CHECKLIST }),
      '/api/atendimento/os/s1/fotos': () => Promise.resolve({ ok: true, limite: 10, armazenamento_disponivel: true,
        fotos: [{ id: 'f1', item_id: 'foto_potencia', criado_em: '2026-12-10T12:00:00Z', url: 'https://exemplo.invalid/f.jpg' }] }),
    });
    desenhar('/painel/minhas-os?os=s1');
    const gaveta = await screen.findByRole('dialog', { name: 'Ordem de serviço OS-2026-000001' });
    expect(await within(gaveta).findByRole('list', { name: 'Fotos da OS (1 de 10)' })).toBeTruthy();
    expect(within(gaveta).queryByRole('button', { name: 'Tirar foto' })).toBeNull();
  });
});

describe('Configuração dos checklists', () => {
  it('edita o checklist de um motivo e manda so ele, com a versao', async () => {
    permissoes = null;
    const config = {
      ok: true, setores: [{ id: 'suporte', nome: 'Suporte', ativo: true }], tipos: [], classificacoes: [], origens: [], sla: {},
      checklists: { instalacao: ITENS, reparo: [] }, versoes: { checklists: 3 }, prioridades: [],
    };
    servir({ '/api/atendimento/config': () => Promise.resolve(config) });
    putMock.mockResolvedValue({ ok: true });
    desenhar('/painel/atendimento/config?cad=checklists');
    const motivo = await screen.findByLabelText('Motivo da OS');
    expect(screen.getAllByLabelText('Item').map((x) => x.value)).toEqual(['Serial da ONU', 'Rx (dBm)', 'Foto da potência']);
    fireEvent.change(screen.getByLabelText('Novo item'), { target: { value: 'Causa da troca' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    const tipos = screen.getAllByLabelText('Tipo');
    // Itens ja salvos tem o tipo travado; so o novo permite escolher tipo.
    expect(tipos[0].disabled).toBe(true);
    expect(tipos[1].disabled).toBe(true);
    expect(tipos[2].disabled).toBe(true);
    expect(tipos[3].disabled).toBe(false);
    fireEvent.change(tipos[3], { target: { value: 'opcao' } });
    expect(screen.getByRole('button', { name: 'Salvar checklist' }).disabled).toBe(true); // opcao sem opcoes
    fireEvent.change(screen.getByLabelText('Opções (uma por linha)'), { target: { value: 'Defeito\nUpgrade' } });
    fireEvent.click(screen.getAllByLabelText(/Ativo/)[0]); // desativa o primeiro
    fireEvent.click(screen.getByRole('button', { name: 'Salvar checklist' }));
    await waitFor(() => expect(putMock).toHaveBeenCalledTimes(1));
    const [url, corpo] = putMock.mock.calls[0];
    expect(url).toBe('/api/atendimento/config/checklists');
    expect(Object.keys(corpo.valores)).toEqual(['instalacao']);
    expect(corpo.versao).toBe(3);
    expect(corpo.valores.instalacao[0]).toMatchObject({ id: 'serial_onu', ativo: false });
    expect(corpo.valores.instalacao[3]).toEqual({
      id: 'causa_da_troca', nome: 'Causa da troca', tipo: 'opcao', obrigatorio: false, ativo: true,
      opcoes: [{ id: 'defeito', nome: 'Defeito' }, { id: 'upgrade', nome: 'Upgrade' }],
    });
    // Trocar de motivo com mudanca na tela pergunta antes (aqui o GET de mentira devolve a config antiga).
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
    try {
      fireEvent.change(motivo, { target: { value: 'reparo' } });
      expect(confirmar).toHaveBeenCalledTimes(1);
      expect(await screen.findByText(/Reparo ainda não tem checklist/)).toBeTruthy();
    } finally {
      confirmar.mockRestore();
    }
  });

  it('renomear uma opcao salva no ConfigChecklists mantem o id dela no PUT', async () => {
    permissoes = null;
    const itemOpcao = {
      id: 'causa', nome: 'Causa', tipo: 'opcao', obrigatorio: false, ativo: true,
      opcoes: [{ id: 'drop', nome: 'Drop rompido' }, { id: 'conector', nome: 'Conector sujo' }],
    };
    const config = {
      ok: true, setores: [{ id: 'suporte', nome: 'Suporte', ativo: true }], tipos: [], classificacoes: [], origens: [], sla: {},
      checklists: { instalacao: [itemOpcao], reparo: [] }, versoes: { checklists: 1 }, prioridades: [],
    };
    servir({ '/api/atendimento/config': () => Promise.resolve(config) });
    putMock.mockResolvedValue({ ok: true });
    desenhar('/painel/atendimento/config?cad=checklists');
    const campoOpcoes = await screen.findByLabelText('Opções (uma por linha)');
    expect(screen.getByLabelText('Tipo').disabled).toBe(true);
    fireEvent.change(campoOpcoes, { target: { value: 'Drop partido\nConector sujo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar checklist' }));
    await waitFor(() => expect(putMock).toHaveBeenCalledTimes(1));
    expect(putMock.mock.calls[0][1].valores.instalacao[0].opcoes).toEqual([
      { id: 'drop', nome: 'Drop partido' },
      { id: 'conector', nome: 'Conector sujo' },
    ]);
  });
});
