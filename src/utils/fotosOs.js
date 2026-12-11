// src/utils/fotosOs.js — fotos da OS (fatia E3): compressao no aparelho e a
// fila de envio.
//
// Compressao: a foto da camera do celular tem 4-12 MB; o backend aceita ate
// 5 MB (413) e so JPG/PNG pelos bytes (415). Aqui ela vira JPEG com o lado
// maior em ate 1600 px, baixando a qualidade ate caber no alvo (1,5 MB) — bem
// abaixo do teto, porque o envio e base64 em JSON (+33%) em rede de rua.
//
// Fila: cada foto e um envio independente, com `chave` propria (a mesma em
// toda nova tentativa: o servidor nao duplica). Falha de rede/servidor deixa a
// foto "esperando" no aparelho com "Tentar de novo"; recusa definitiva (413,
// 415, 409 fotos_demais...) fica "recusada" so com "Descartar". Nada disso
// trava o checklist nem o concluir. A fila vai para o localStorage quando
// cabe; quando nao cabe, fica so na memoria e a tela avisa.
//
// Puro e com teste: o envio, o armazem e a chave entram por parametro.
import { base64DosBytes, formatoDosBytes, novaChaveA5, textoTamanho } from './cadastroA5';

export const MAX_LADO_FOTO = 1600;
export const MAX_BYTES_FOTO = 5 * 1024 * 1024;
export const ALVO_BYTES_FOTO = 1.5 * 1024 * 1024;
export const QUALIDADES_FOTO = [0.82, 0.72, 0.62, 0.5];

export class ErroFoto extends Error {}

/** Largura/altura para o lado maior caber em `max` (nunca aumenta). null se invalido. */
export function dimensoesAlvo(largura, altura, max = MAX_LADO_FOTO) {
  const w = Number(largura);
  const h = Number(altura);
  if (!(w > 0 && h > 0)) return null;
  const escala = Math.min(1, max / Math.max(w, h));
  return { largura: Math.max(1, Math.round(w * escala)), altura: Math.max(1, Math.round(h * escala)) };
}

async function carregarImagem(arquivo) {
  if (typeof globalThis.createImageBitmap === 'function') {
    // `from-image`: a foto em pe do celular fica em pe (EXIF).
    try { return await globalThis.createImageBitmap(arquivo, { imageOrientation: 'from-image' }); } catch { /* cai no <img> */ }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo);
    const img = new globalThis.Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new ErroFoto('Não consegui abrir esta foto. Tire outra.')); };
    img.src = url;
  });
}
const blobDoCanvas = (canvas, qualidade) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', qualidade));
const bytesDoBlob = async (blob) => new Uint8Array(await blob.arrayBuffer());

/**
 * Arquivo da camera -> { base64, tamanho, largura, altura, original } (JPEG).
 * Lanca ErroFoto com a frase para o tecnico. Dependencias do navegador
 * entram por parametro (o teste roda sem canvas).
 */
export async function comprimirFoto(arquivo, {
  carregar = carregarImagem,
  criarCanvas = () => document.createElement('canvas'),
  paraBlob = blobDoCanvas,
  lerBytes = bytesDoBlob,
  maxLado = MAX_LADO_FOTO,
  alvo = ALVO_BYTES_FOTO,
  teto = MAX_BYTES_FOTO,
  qualidades = QUALIDADES_FOTO,
} = {}) {
  if (!arquivo) throw new ErroFoto('Tire a foto de novo.');
  const tipo = String(arquivo.type || '').toLowerCase();
  if (tipo && !tipo.startsWith('image/')) throw new ErroFoto('Só foto (JPG ou PNG).');
  const img = await carregar(arquivo);
  const dim = dimensoesAlvo(img?.width || img?.naturalWidth, img?.height || img?.naturalHeight, maxLado);
  if (!dim) throw new ErroFoto('Não consegui ler o tamanho desta foto. Tire outra.');
  const canvas = criarCanvas();
  canvas.width = dim.largura;
  canvas.height = dim.altura;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ErroFoto('Este navegador não consegue preparar a foto.');
  // Fundo branco: PNG com transparencia viraria preto no JPEG.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, dim.largura, dim.altura);
  ctx.drawImage(img, 0, 0, dim.largura, dim.altura);
  try { img.close?.(); } catch { /* <img> nao fecha */ }
  let melhor = null;
  for (const q of qualidades) {
    const blob = await paraBlob(canvas, q);
    if (!blob) continue;
    melhor = blob;
    if (blob.size <= alvo) break;
  }
  canvas.width = 0; // libera a memoria do canvas no celular
  canvas.height = 0;
  if (!melhor) throw new ErroFoto('Não consegui preparar a foto. Tire outra.');
  if (melhor.size > teto) throw new ErroFoto(`A foto ficou com ${textoTamanho(melhor.size)}: o limite é 5 MB. Tire outra, mais de perto.`);
  const bytes = await lerBytes(melhor);
  if (formatoDosBytes(bytes) !== 'jpg') throw new ErroFoto('Não consegui preparar a foto. Tire outra.');
  return { base64: base64DosBytes(bytes), tamanho: bytes.length, largura: dim.largura, altura: dim.altura, original: Number(arquivo.size) || 0 };
}

// ── falhas do envio ──

const RECUSAS = {
  arquivo_grande: 'Foto maior que 5 MB: o servidor recusou. Tire outra.',
  tipo_arquivo: 'O servidor só aceita JPG ou PNG. Tire outra.',
  fotos_demais: 'Esta OS já tem o máximo de fotos. Peça ao escritório para tirar uma errada antes.',
  os_fora_de_execucao: 'A OS não está mais em execução: a foto não entra.',
  item_invalido: 'Este item de foto não é mais do checklist desta OS.',
  chave_reusada: 'Esta foto já tinha sido enviada com outro conteúdo.',
  nao_encontrado: 'Esta OS não existe mais ou saiu do seu acesso.',
  os_desligada: 'As ordens de serviço foram desligadas no servidor.',
  dados_invalidos: 'O servidor recusou esta foto.',
  arquivo_invalido: 'O servidor não conseguiu ler esta foto. Tire outra.',
};

/**
 * Erro do envio -> { tipo, texto }:
 *   'rede'          — sem sinal, demora, 5xx, 429, 400 arquivo_incompleto: tenta de novo;
 *   'armazenamento' — 503 armazenamento_*: tenta de novo, e o concluir aceita justificativa;
 *   'recusada'      — o servidor nao vai aceitar esta foto: so descartar.
 */
export function classificarFalhaFoto(e) {
  const s = e?.status;
  const c = e?.corpo?.codigo;
  if (c === 'armazenamento_indisponivel' || c === 'armazenamento_falhou') {
    return { tipo: 'armazenamento', texto: 'O armazenamento de fotos está fora do ar. A foto ficou no aparelho; se não voltar, conclua explicando por que ficou sem foto.' };
  }
  if (c === 'arquivo_incompleto') return { tipo: 'rede', texto: 'A foto chegou cortada no servidor (sinal fraco). Toque em "Tentar de novo".' };
  if (c && RECUSAS[c]) return { tipo: 'recusada', texto: RECUSAS[c] };
  if (!s || s >= 500 || s === 429 || s === 408 || s === 401) {
    return { tipo: 'rede', texto: 'Sem sinal ou o servidor não respondeu. A foto ficou no aparelho.' };
  }
  if (s === 413) return { tipo: 'recusada', texto: RECUSAS.arquivo_grande };
  if (s === 415) return { tipo: 'recusada', texto: RECUSAS.tipo_arquivo };
  return { tipo: 'recusada', texto: e?.corpo?.erro || e?.message || 'O servidor recusou esta foto.' };
}

// ── fila ──

const CHAVE_FILA = 'jme_os_fotos_fila';

/** Corpo do POST /os/:id/fotos (campo vazio nao vai). */
export function corpoFoto(item) {
  const corpo = { chave: item.chave, conteudo_base64: item.base64 };
  if (item.itemId) corpo.item_id = item.itemId;
  if (item.legenda) corpo.legenda = String(item.legenda).slice(0, 200);
  if (item.nomeArquivo) corpo.nome_arquivo = String(item.nomeArquivo).slice(0, 120);
  return corpo;
}

/**
 * Fila de fotos. `enviar(item)` faz o POST e devolve a resposta ({ foto, os }).
 *   adicionar({ osId, itemId?, legenda?, nomeArquivo?, base64, tamanho }) -> item (ja enviando)
 *   tentar(id) / tentarTodas(osId?) / descartar(id) / doOs(osId) / assinar(cb) -> desassinar
 * `cb(evento)`: { tipo: 'mudou' } a cada troca de estado e
 * { tipo: 'enviada', item, resposta } quando o servidor gravou.
 */
export function criarFilaFotos({ enviar, armazem = globalThis.localStorage, gerarChave = () => novaChaveA5('foto'), agora = Date.now } = {}) {
  let itens = [];
  let naMemoria = false;
  const ouvintes = new Set();
  const avisar = (ev) => ouvintes.forEach((cb) => { try { cb(ev); } catch { /* um ouvinte nao derruba os outros */ } });

  const persistir = () => {
    try {
      if (!itens.length) armazem?.removeItem(CHAVE_FILA);
      else armazem?.setItem(CHAVE_FILA, JSON.stringify(itens.map(({ estado, ...resto }) => ({ ...resto, estado: estado === 'enviando' ? 'esperando' : estado }))));
      naMemoria = false;
    } catch {
      naMemoria = itens.length > 0; // nao coube (foto grande): fica so enquanto o painel estiver aberto
    }
  };

  // Fila de uma sessao anterior: tudo volta como "esperando" (ninguem envia sozinho ao abrir).
  try {
    const salvo = JSON.parse(armazem?.getItem(CHAVE_FILA) || '[]');
    if (Array.isArray(salvo)) {
      itens = salvo.filter((x) => x && x.id && x.osId && x.base64)
        .map((x) => ({ ...x, estado: x.estado === 'recusada' ? 'recusada' : 'esperando' }));
    }
  } catch { itens = []; }

  const trocar = (id, mudar) => { itens = itens.map((x) => (x.id === id ? { ...x, ...mudar } : x)); };

  async function processar(id) {
    const item = itens.find((x) => x.id === id);
    if (!item || item.estado === 'enviando' || item.estado === 'recusada') return;
    trocar(id, { estado: 'enviando', erro: null, tentativas: (item.tentativas || 0) + 1 });
    avisar({ tipo: 'mudou' });
    try {
      const resposta = await enviar(itens.find((x) => x.id === id));
      const enviado = itens.find((x) => x.id === id) || item;
      itens = itens.filter((x) => x.id !== id);
      persistir();
      avisar({ tipo: 'mudou' });
      avisar({ tipo: 'enviada', item: enviado, resposta });
    } catch (e) {
      if (!itens.some((x) => x.id === id)) return; // descartada no meio
      const f = classificarFalhaFoto(e);
      trocar(id, { estado: f.tipo === 'recusada' ? 'recusada' : 'esperando', erro: f.texto, armazenamento: f.tipo === 'armazenamento' });
      persistir();
      avisar({ tipo: 'mudou' });
    }
  }

  return {
    adicionar({ osId, itemId = null, legenda = '', nomeArquivo = '', base64, tamanho = 0 }) {
      const chave = gerarChave();
      const item = { id: chave, chave, osId: String(osId), itemId: itemId || null, legenda, nomeArquivo, base64, tamanho, estado: 'esperando', erro: null, armazenamento: false, tentativas: 0, criado: agora() };
      itens = [...itens, item];
      persistir();
      avisar({ tipo: 'mudou' });
      const envio = processar(item.id);
      return { item, envio };
    },
    tentar: (id) => processar(id),
    tentarTodas(osId) {
      return Promise.all(itens.filter((x) => x.estado === 'esperando' && (!osId || x.osId === String(osId))).map((x) => processar(x.id)));
    },
    descartar(id) {
      itens = itens.filter((x) => x.id !== id);
      persistir();
      avisar({ tipo: 'mudou' });
    },
    doOs: (osId) => itens.filter((x) => x.osId === String(osId)),
    soNaMemoria: () => naMemoria,
    assinar(cb) { ouvintes.add(cb); return () => ouvintes.delete(cb); },
  };
}

/** Quantas fotos de cada item ainda estao na fila (nao contam para o servidor). */
export function pendentesPorItem(filaDoOs) {
  const saida = {};
  for (const x of Array.isArray(filaDoOs) ? filaDoOs : []) {
    if (x.estado === 'recusada') continue;
    const k = x.itemId || '';
    saida[k] = (saida[k] || 0) + 1;
  }
  return saida;
}
