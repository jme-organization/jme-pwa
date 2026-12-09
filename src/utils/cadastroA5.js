// src/utils/cadastroA5.js — logica pura das telas da fatia A5 do cadastro proprio.
//
// Contrato do backend: jme-back `routes/cadastro.js` (bloco "Fatia A5") e
// `services/cadastro/{documentos,listaNegra,titular,comodato,remover,ofertados}.js`.
// O painel so desenha e confere o que da para conferir antes de enviar (tamanho e
// tipo do arquivo, CPF/CNPJ, motivo): quem decide e o backend, que confere de novo.
import { documentoValido, formatarDocumento, soDigitos } from './novoCliente';
import { fmtCentavos, reaisParaCentavos, centavosParaCampo } from './efi';
import { fmtQuando } from './acesso';
import { isValidEmail } from './validadores';

export const SEM_DADO = '—';
const limpo = (v) => (v === null || v === undefined ? '' : String(v)).trim();

/** Chave de idempotencia de uma escrita (uma por pedido aberto; o retry reusa). */
export function novaChaveA5(prefixo = 'a5', gerar = () => globalThis.crypto?.randomUUID?.()) {
  const uuid = gerar();
  if (uuid) return `${prefixo}-${uuid}`;
  return `${prefixo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** Motivo de 3 a `max` letras (a mesma regra dos servicos A5). */
export function erroMotivo(motivo, max = 300) {
  const t = limpo(motivo);
  if (t.length < 3) return 'Escreva o motivo (pelo menos 3 letras).';
  if (t.length > max) return `Motivo até ${max} letras.`;
  return null;
}

/** CPF ou CNPJ digitado -> { tipo, digitos } ou null (CNPJ alfanumerico incluso). */
export function lerDocumento(valor) {
  return documentoValido(valor, 'PF') || documentoValido(valor, 'PJ');
}

// ── erros comuns ──

const ERROS = {
  // documentos
  armazenamento_indisponivel: 'O armazenamento de arquivos ainda não está configurado no servidor: o documento não foi gravado.',
  armazenamento_falhou: 'O servidor não conseguiu falar com o armazenamento de arquivos. Tente de novo.',
  arquivo_grande: 'O arquivo passa de 5 MB.',
  tipo_arquivo: 'Só PDF, JPG ou PNG (o servidor confere pelo conteúdo do arquivo, não pelo nome).',
  documento_removido: 'Este documento foi removido: não dá mais para baixar.',
  contrato_de_outro_cliente: 'O contrato escolhido não é deste cliente.',
  // comuns
  registro_do_sgp: 'Este cadastro é de um POP que ainda trabalha no SGP: mude lá.',
  cliente_removido: 'Este cliente foi removido do cadastro.',
  motivo_obrigatorio: 'Escreva o motivo (pelo menos 3 letras).',
  chave_obrigatoria: 'O pedido saiu sem a chave de segurança. Feche e abra de novo.',
  // Sem "recarreguei": quem mostra esta frase nao releu nada (quem rele diz isso na propria frase).
  chave_reusada: 'Este pedido já tinha chegado ao servidor com outros dados (a resposta se perdeu). Confira se já foi feito antes de tocar de novo: o próximo toque é um pedido novo.',
  versao: 'Alguém mudou isto agora. Recarreguei: confira e tente de novo.',
  versao_obrigatoria: 'O pedido saiu sem a versão do registro. Recarregue e tente de novo.',
  cadastro_desligado: 'O cadastro próprio está desligado no servidor.',
  // lista negra
  ja_na_lista: 'Este CPF/CNPJ já está na lista negra.',
  fora_da_lista: 'Este CPF/CNPJ não está (mais) na lista negra.',
  lista_negra_requer_acesso_total: 'A lista negra é só do dono e do administrador.',
  // comodato
  equipamento_em_comodato: 'Este equipamento já está emprestado em outro contrato.',
  contrato_cancelado: 'Contrato cancelado não recebe equipamento novo nem troca de titular.',
  estado_invalido: 'O equipamento já mudou de situação. Recarreguei a lista.',
  // titular
  mesmo_titular: 'Esta pessoa já é a titular do contrato.',
  titular_nao_encontrado: 'O servidor não achou esta pessoa no cadastro (ou ela está fora do seu acesso).',
  destino_registro_do_sgp: 'Esta pessoa é cadastro de um POP que ainda trabalha no SGP: troque para um cadastro nosso ou para uma pessoa nova.',
  bloqueado_cadastro: 'Esta pessoa está bloqueada para cadastro (lista negra). Fale com o dono.',
  titular_ja_na_lista: 'A nova pessoa já tem registro próprio na lista de cobrança. Nunca dois registros da mesma pessoa: resolva à mão com o dono.',
  sem_contato_cobranca: 'O contrato está na lista de cobrança: a nova pessoa precisa de um celular para o bot cobrar.',
  cobranca_em_revisao: 'A ligação deste contrato com a lista de cobrança está em revisão: resolva em "Pendências do cadastro" antes.',
  documento_duplicado: 'Já existe cadastro com este CPF/CNPJ: escolha "Pessoa já cadastrada" e busque por ele.',
  // remover
  remover_requer_acesso_total: 'Remover cliente é só do dono e do administrador.',
  confirmacao: 'Digite o número do cliente para confirmar.',
  ja_removido: 'Este cliente já foi removido.',
  cliente_com_pendencias: 'Este cliente ainda tem contrato ou algo em aberto.',
  // ofertados
  dia_nao_suportado_pela_cobranca: 'A cobrança (bot) ainda não opera esse dia: mexa no bot antes de oferecer.',
  sem_mudanca: 'Nada mudou: os valores já são estes.',
};

/** Frase do erro de uma escrita A5 (codigo conhecido > mensagem do servidor). */
export function textoErroA5(err) {
  const c = err?.corpo && typeof err.corpo === 'object' ? err.corpo : {};
  if (!err?.status) return 'Sem resposta do servidor. Tocar de novo manda o mesmo pedido: nada sai em dobro.';
  if (c.codigo === 'dia_nao_suportado_pela_cobranca' && Array.isArray(c.dias) && c.dias.length) {
    return `A cobrança (bot) ainda não opera o dia ${textoDias(c.dias)}: mexa no bot antes de oferecer.`;
  }
  if (c.codigo && ERROS[c.codigo]) return ERROS[c.codigo];
  if (err.status === 400 && Array.isArray(c.erros) && c.erros.length) {
    const achado = c.erros.find((e) => e?.codigo && ERROS[e.codigo]);
    if (achado) return ERROS[achado.codigo];
    return `Falta corrigir: ${c.erros.map((e) => e?.mensagem || e?.campo).filter(Boolean).join('; ')}.`;
  }
  if (err.status === 403) return c.erro || 'Isto não está no seu acesso.';
  if (err.status === 404) return 'O servidor não achou este registro.';
  return c.erro || err?.message || 'Não consegui enviar.';
}

// ── documentos do cliente ──

export const PERM_LER_CADASTRO = 'clientes.ver';
export const PERM_EDITAR = 'cliente.editar';
export const PERM_FINANCEIRO_VER = 'financeiro.ver';
export const PERM_TITULAR = 'contrato.financeiro';
export const PERM_CADASTRAR = 'cliente.cadastrar';
export const PERM_OFERTADOS = 'plano.editar';

export const TIPOS_DOCUMENTO = [
  { valor: 'rg', rotulo: 'RG' },
  { valor: 'cpf', rotulo: 'CPF' },
  { valor: 'comprovante_endereco', rotulo: 'Comprovante de endereço' },
  { valor: 'contrato_assinado', rotulo: 'Contrato assinado' },
  { valor: 'foto', rotulo: 'Foto' },
  { valor: 'outro', rotulo: 'Outro' },
];
export const rotuloTipoDocumento = (t) => TIPOS_DOCUMENTO.find((o) => o.valor === t)?.rotulo || 'Documento';

export const MAX_BYTES_DOCUMENTO = 5 * 1024 * 1024;
export const ACEITA_DOCUMENTO = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';

const FORMATOS = [
  { ext: 'pdf', mimes: ['application/pdf'], exts: ['pdf'], bate: (b) => b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d },
  { ext: 'png', mimes: ['image/png'], exts: ['png'], bate: (b) => b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => b[i] === x) },
  { ext: 'jpg', mimes: ['image/jpeg', 'image/jpg'], exts: ['jpg', 'jpeg'], bate: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
];

/** "1,2 MB" / "340 KB". */
export function textoTamanho(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return SEM_DADO;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

/**
 * Conferencia antes de ler o arquivo (nome, mime e tamanho do File). Devolve a
 * frase do erro ou null. O conteudo e conferido depois (`formatoDosBytes`).
 */
export function conferirArquivo(arquivo) {
  if (!arquivo) return 'Escolha o arquivo.';
  const tamanho = Number(arquivo.size);
  if (!tamanho) return 'O arquivo está vazio.';
  if (tamanho > MAX_BYTES_DOCUMENTO) return `O arquivo tem ${textoTamanho(tamanho)}: o limite é 5 MB. Tire uma foto menor ou mande o PDF comprimido.`;
  const ext = String(arquivo.name || '').toLowerCase().split('.').pop();
  const mime = String(arquivo.type || '').toLowerCase();
  const ok = FORMATOS.some((f) => f.mimes.includes(mime) || f.exts.includes(ext));
  if (!ok) return 'Só PDF, JPG ou PNG.';
  return null;
}

/** Formato pelos primeiros bytes ('pdf'|'png'|'jpg') ou null — o mesmo teste do backend. */
export function formatoDosBytes(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  return FORMATOS.find((f) => f.bate(b))?.ext || null;
}

/** Bytes -> base64 em pedacos (um `btoa` de 5 MB de uma vez estoura a pilha). */
export function base64DosBytes(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  let bin = '';
  const PASSO = 0x8000;
  for (let i = 0; i < b.length; i += PASSO) bin += String.fromCharCode.apply(null, b.subarray(i, i + PASSO));
  return globalThis.btoa(bin);
}

/** Corpo do POST /documentos (sem a chave). */
export function corpoDocumento({ tipo, descricao, contratoId, nomeArquivo, mime, base64 }) {
  const corpo = { tipo, nome_arquivo: limpo(nomeArquivo).slice(0, 200) || undefined, mime: mime || undefined, conteudo_base64: base64 };
  const d = limpo(descricao);
  if (d) corpo.descricao = d.slice(0, 200);
  if (contratoId) corpo.contrato_id = String(contratoId);
  return corpo;
}

/** "RG · 1,2 MB · por Ana · 06/12 14:32" (o que a lista mostra de cada documento). */
export function metaDocumento(d) {
  return [
    d?.formato ? String(d.formato).toUpperCase() : null,
    d?.tamanho_bytes ? textoTamanho(d.tamanho_bytes) : null,
    d?.usuario_nome ? `por ${d.usuario_nome}` : null,
    d?.criado_em ? fmtQuando(d.criado_em) : null,
  ].filter(Boolean).join(' · ');
}

// ── lista negra ──

export const formListaNegra = () => ({ documento: '', motivo: '' });

export function validarListaNegra(f) {
  const erros = {};
  if (!lerDocumento(f?.documento)) erros.documento = 'CPF ou CNPJ inválido: confira os números.';
  const m = erroMotivo(f?.motivo, 300);
  if (m) erros.motivo = m;
  return erros;
}

export function corpoListaNegra(f) {
  return { cpfcnpj: lerDocumento(f.documento).digitos, motivo: limpo(f.motivo) };
}

export const documentoFormatado = (d) => (d ? formatarDocumento(d) : SEM_DADO);

/** "por Ana · 06/12 14:32" de quando entrou na lista. */
export const autoriaListaNegra = (item) => [item?.por ? `por ${item.por}` : null, item?.desde ? fmtQuando(item.desde) : null].filter(Boolean).join(' · ');

// ── comodato ──

export const TIPOS_EQUIPAMENTO = [
  { valor: 'onu', rotulo: 'ONU' },
  { valor: 'roteador', rotulo: 'Roteador' },
  { valor: 'onu_roteador', rotulo: 'ONU com roteador' },
  { valor: 'antena', rotulo: 'Antena' },
  { valor: 'outro', rotulo: 'Outro' },
];
export const rotuloEquipamento = (t) => TIPOS_EQUIPAMENTO.find((o) => o.valor === t)?.rotulo || 'Equipamento';

// A cor diz a situacao (DESIGN.md, "Resto do cadastro"): com o cliente e o normal
// (neutro), recolher e esperar (ambar), perdido e perdido (vermelho), devolvido
// fica na historia (contorno tracejado, sem fundo). Texto sempre junto.
const ESTADO_COMODATO = {
  com_cliente: { rotulo: 'Com o cliente', classe: 'badge-cmd--fora' },
  recolhimento_aberto: { rotulo: 'Recolher', classe: 'badge-cmd--recolher' },
  devolvido: { rotulo: 'Devolvido', classe: 'badge-cmd--devolvido' },
  perdido: { rotulo: 'Perdido', classe: 'badge-cmd--perdido' },
};
export const estadoComodato = (e) => ESTADO_COMODATO[e] || { rotulo: e ? String(e) : 'Sem situação', classe: 'badge-cmd--fora' };
export const comodatoFora = (item) => ['com_cliente', 'recolhimento_aberto'].includes(item?.estado);

const SERIAL_OK = /^[A-Z0-9:_-]{4,40}$/;
const MAC_OK = /^([0-9A-F]{2}[:-]){5}[0-9A-F]{2}$/;
const DATA_OK = /^\d{4}-\d{2}-\d{2}$/;

export const formComodato = () => ({ tipo: 'onu', modelo: '', serial: '', mac: '', valor: '', data: '', observacao: '' });

export function validarComodato(f, { comValor = false } = {}) {
  const erros = {};
  const serial = limpo(f.serial).toUpperCase().replace(/\s+/g, '');
  const mac = limpo(f.mac).toUpperCase();
  if (!TIPOS_EQUIPAMENTO.some((t) => t.valor === f.tipo)) erros.tipo = 'Escolha o tipo.';
  if (serial && !SERIAL_OK.test(serial)) erros.serial = 'Serial: 4 a 40 letras e números.';
  if (mac && !MAC_OK.test(mac)) erros.mac = 'MAC inválido (ex.: AA:BB:CC:DD:EE:FF).';
  if (!serial && !mac) erros.serial = 'Serial ou MAC: é o que identifica o equipamento na volta.';
  if (comValor && limpo(f.valor) && reaisParaCentavos(f.valor) === null) erros.valor = 'Valor inválido (ex.: 250,00).';
  if (limpo(f.data) && !DATA_OK.test(limpo(f.data))) erros.data = 'Data inválida.';
  return erros;
}

/** Corpo do POST /comodato (sem a chave). Sem `financeiro.ver` o valor nem vai. */
export function corpoComodato(f, { comValor = false } = {}) {
  const corpo = { tipo: f.tipo };
  const serial = limpo(f.serial).toUpperCase().replace(/\s+/g, '');
  const mac = limpo(f.mac).toUpperCase().replace(/-/g, ':');
  if (limpo(f.modelo)) corpo.modelo = limpo(f.modelo).slice(0, 60);
  if (serial) corpo.serial = serial;
  if (mac) corpo.mac = mac;
  if (comValor && limpo(f.valor)) corpo.valor_reposicao_centavos = reaisParaCentavos(f.valor);
  if (limpo(f.data)) corpo.data_entrega = limpo(f.data);
  if (limpo(f.observacao)) corpo.observacao = limpo(f.observacao).slice(0, 300);
  return corpo;
}

/** "ONU · ZTEG1234 · AA:BB:… · Modelo F660" (identificacao do item em uma linha). */
export function textoItemComodato(item) {
  return [rotuloEquipamento(item?.tipo), item?.modelo, item?.serial, item?.mac].filter(Boolean).join(' · ');
}

/** Linha de apoio: entregue em, valor de reposicao (so com dinheiro), devolvido/perdido em. */
export function metaComodato(item, { comValor = false } = {}) {
  const partes = [];
  if (item?.data_entrega) partes.push(`entregue ${fmtDia(item.data_entrega)}`);
  if (item?.devolvido_em) partes.push(`devolvido ${fmtDia(item.devolvido_em)}`);
  if (item?.perdido_em) partes.push(`perdido ${fmtDia(item.perdido_em)}`);
  if (comValor && Number.isInteger(item?.valor_reposicao_centavos)) partes.push(`reposição ${fmtCentavos(item.valor_reposicao_centavos)}`);
  return partes.join(' · ');
}

export function fmtDia(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : SEM_DADO;
}

// ── troca de titular ──

export const formPessoaNova = () => ({ tipo: 'PF', nome: '', cpfcnpj: '', celular: '', email: '' });

export function validarPessoaNova(f) {
  const erros = {};
  if (limpo(f.nome).length < 3) erros.nome = 'Nome com pelo menos 3 letras.';
  if (!documentoValido(f.cpfcnpj, f.tipo)) erros.cpfcnpj = f.tipo === 'PJ' ? 'CNPJ inválido: confira os 14 números.' : 'CPF inválido: confira os 11 números.';
  const cel = soDigitos(f.celular);
  if (cel.length < 10 || cel.length > 13) erros.celular = 'Celular com DDD (10 a 13 números).';
  if (limpo(f.email) && !isValidEmail(limpo(f.email))) erros.email = 'E-mail inválido.';
  return erros;
}

/** `quem` do passo ① do wizard (o backend usa a mesma normalizacao). */
export function quemDaPessoaNova(f) {
  const doc = documentoValido(f.cpfcnpj, f.tipo);
  return {
    tipo: f.tipo, nome: limpo(f.nome), cpfcnpj: doc ? doc.digitos : limpo(f.cpfcnpj),
    celulares: [soDigitos(f.celular)].filter(Boolean),
    emails: limpo(f.email) ? [limpo(f.email).toLowerCase()] : [],
    avancado: {},
  };
}

/** Corpo do /titular[/simular] (sem chave e versao). */
export function corpoTitular({ destino, motivo, confirmarDebito = false }) {
  const corpo = { motivo: limpo(motivo), novo_titular: destino };
  if (confirmarDebito) corpo.confirmar_debito_atual = true;
  return corpo;
}

/** "12-2026" -> "12/2026". */
export const fmtMesCiclo = (m) => String(m || '').replace('-', '/');

/**
 * Meses em aberto que passam ao novo titular. Vem no 409 `confirmar_debito_titular`
 * (`meses_em_aberto`) ou, na previa, no aviso `confirmar_debito_titular: ...`.
 * Devolve { pede, status, meses: ['12/2026'] }.
 */
export function debitoDoTitular({ simulacao = null, erro = null } = {}) {
  const c = erro?.corpo;
  if (erro?.status === 409 && c?.codigo === 'confirmar_debito_titular') {
    const meses = (Array.isArray(c.meses_em_aberto) ? c.meses_em_aberto : []).map((m) => fmtMesCiclo(m?.mes ?? m)).filter(Boolean);
    return { pede: true, status: c.status ?? null, meses };
  }
  const aviso = (Array.isArray(simulacao?.avisos) ? simulacao.avisos : []).find((a) => String(a).startsWith('confirmar_debito_titular'));
  if (!aviso) return { pede: false, status: null, meses: [] };
  const status = /status ([^;)]+)/.exec(aviso)?.[1]?.trim() || null;
  const meses = (String(aviso).match(/\d{2}-\d{4}/g) || []).map(fmtMesCiclo);
  return { pede: true, status: status === '-' ? null : status, meses };
}

const ROTULO_STATUS_COB = { pendente: 'pendente', promessa: 'com promessa', bloqueado: 'bloqueado', pago: 'pago', isento: 'isento', cancelado: 'cancelado' };

/** Frase do debito: "Mês atual pendente; meses em aberto: 10/2026, 11/2026." */
export function textoDebito(d) {
  if (!d?.pede) return '';
  const partes = [];
  if (d.status && !['pago', 'isento', 'cancelado'].includes(d.status)) partes.push(`mês atual ${ROTULO_STATUS_COB[d.status] || d.status}`);
  if (d.meses.length) partes.push(`meses em aberto: ${d.meses.join(', ')}`);
  const t = partes.join('; ') || 'há dívida em aberto';
  return `${t.charAt(0).toUpperCase()}${t.slice(1)}.`;
}

/**
 * Previa (ou resultado) da troca -> avisos [{ tom: info|alerta, texto, link? }].
 * Nunca verde (DESIGN.md: resultado de escrita nao e dinheiro).
 */
export function avisosTitular(r, { previa = false } = {}) {
  if (!r || typeof r !== 'object') return [];
  const saida = [];
  const vai = previa ? 'Vai' : 'Foi';
  if (r.para?.novo_cadastro) saida.push({ tom: 'info', texto: `${previa ? 'Vai nascer' : 'Nasceu'} um cadastro novo para ${r.para.nome || 'a pessoa'}, com o endereço de instalação do contrato.` });
  const cob = r.cobranca;
  if (cob?.pulado === 'cobranca_de_outro_contrato') saida.push({ tom: 'info', texto: 'O registro da lista de cobrança segue outro contrato: não será mexido.' });
  else if (cob?.pulado === 'registro_nao_existe') saida.push({ tom: 'alerta', texto: 'O contrato aponta para um registro da lista de cobrança que não existe mais: a lista não será mexida.' });
  else if (cob?.cliente_id) saida.push({ tom: 'info', texto: `${vai} o mesmo registro da lista de cobrança (${cob.cliente_id}) para o novo titular: nome, CPF/CNPJ e telefones de cobrança mudam. O histórico do mês fica com o contrato.` });
  else if (cob === null) saida.push({ tom: 'info', texto: 'O contrato não está na lista de cobrança do painel: nada muda na cobrança.' });
  if (r.carne) saida.push({ tom: 'alerta', texto: 'O carnê Efí ativo continua no nome do titular anterior. Se o novo titular vai pagar: cancele as parcelas futuras e gere um carnê novo (nada é automático).' });
  for (const x of Array.isArray(r.aplicar_no_sgp) ? r.aplicar_no_sgp : []) {
    if (x?.estado === 'item_login_atualizado') saida.push({ tom: 'info', texto: 'O contrato ainda espera ser criado no SGP: a tarefa em "Aplicar no SGP" leva o titular novo.' });
    else saida.push({ tom: 'alerta', texto: `${previa ? 'Vai virar' : 'Ficou como'} tarefa em "Aplicar no SGP": trocar o titular lá também.`, link: previa ? null : '/painel/cadastro?aba=aplicar', rotuloLink: 'Abrir Aplicar no SGP' });
  }
  const cmd = Array.isArray(r.comodato_movido) ? r.comodato_movido.length : 0;
  if (cmd) saida.push({ tom: 'info', texto: `${cmd === 1 ? 'O equipamento emprestado' : `Os ${cmd} equipamentos emprestados`} ${previa ? 'passam' : 'passaram'} para o novo titular.` });
  saida.push({ tom: 'info', texto: 'Anotações e documentos ficam com a pessoa: não mudam de titular.' });
  return saida;
}

// ── remover cliente ──

/** A confirmacao digitada bate com o numero do cliente? (o backend confere de novo) */
export const confirmacaoClienteBate = (digitado, clienteId) => {
  const d = limpo(digitado);
  return d.length > 0 && d === limpo(clienteId);
};

const ROTULO_BLOQUEIO = {
  contrato_nao_cancelado: (b) => `Contrato ${b.contrato_id} está ${b.status || 'sem status'}: cancele antes.`,
  efeito_cancelamento_pendente: (b) => `Contrato ${b.contrato_id} tem efeito do cancelamento pendente (Efí, ONU ou recolhimento).`,
  dinheiro_aberto: (b) => `A lista de cobrança do contrato ${b.contrato_id} ainda está ${b.status || 'em aberto'}.`,
  carne_ativo: (b) => `Há carnê Efí ativo no contrato ${b.contrato_id}: cancele as parcelas antes.`,
  comodato_com_cliente: (b) => `Há ${Array.isArray(b.itens) && b.itens.length > 1 ? `${b.itens.length} equipamentos emprestados` : 'equipamento emprestado'} com o cliente: recolha ou marque devolvido/perdido.`,
  muitos_contratos: () => 'O cliente tem 20 contratos ou mais: não dá para conferir todos aqui.',
  ja_removido: () => 'Este cliente já foi removido.',
  registro_do_sgp: () => 'Cadastro de POP que ainda trabalha no SGP: remova lá.',
};

/** Bloqueio do remover em frase (codigo conhecido > mensagem do servidor). */
export function textoBloqueio(b) {
  const f = ROTULO_BLOQUEIO[b?.codigo];
  return f ? f(b) : (b?.mensagem || 'Há algo em aberto.');
}

/** Bloqueio que aponta para um contrato da ficha (link). */
export const contratoDoBloqueio = (b) => (b?.contrato_id ? String(b.contrato_id) : null);

// ── vencimentos e fidelidades ofertados ──

/** Lista de dias -> texto "10, 20 e 30". */
export function textoDias(dias) {
  const l = (Array.isArray(dias) ? dias : []).map(Number).filter(Number.isInteger);
  if (!l.length) return SEM_DADO;
  if (l.length === 1) return String(l[0]);
  return `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`;
}

export function validarDias(dias) {
  const l = Array.isArray(dias) ? dias : [];
  if (!l.length) return 'Marque pelo menos um dia.';
  if (l.length > 10) return 'Até 10 dias.';
  return null;
}

/** Dias do GET /vencimentos (resposta `dias`), ou null se nao veio nada que preste. */
export function diasOfertados(r) {
  const l = (Array.isArray(r?.dias) ? r.dias : []).map(Number).filter((d) => Number.isInteger(d) && d >= 1 && d <= 31);
  return l.length ? [...new Set(l)].sort((a, b) => a - b) : null;
}

/** Modelos de fidelidade ativos com meses inteiros (o que o wizard oferece). */
export function fidelidadesOfertadas(itens) {
  return (Array.isArray(itens) ? itens : []).filter((f) => f && f.ativo !== false && Number.isInteger(f.meses))
    .sort((a, b) => a.meses - b.meses);
}

/** "12 meses · multa R$ 300,00" (multa so quando o backend mandou: sem financeiro.ver nao vem). */
export function textoFidelidade(f) {
  const meses = `${f?.meses} ${f?.meses === 1 ? 'mês' : 'meses'}`;
  return Number.isInteger(f?.multa_centavos) && f.multa_centavos > 0 ? `${meses} · multa ${fmtCentavos(f.multa_centavos)}` : meses;
}

export const formFidelidade = (f = null) => ({
  nome: f?.nome || '', meses: f?.meses ? String(f.meses) : '', multa: centavosParaCampo(f?.multa_centavos), ativo: f ? f.ativo !== false : true,
});

export function validarFidelidade(f) {
  const erros = {};
  const nome = limpo(f.nome);
  if (nome.length < 3 || nome.length > 60) erros.nome = 'Nome de 3 a 60 letras.';
  const meses = Number(limpo(f.meses));
  if (!Number.isInteger(meses) || meses < 1 || meses > 36) erros.meses = 'De 1 a 36 meses.';
  if (limpo(f.multa) && reaisParaCentavos(f.multa) === null) erros.multa = 'Valor inválido (ex.: 300,00). Vazio = sem multa.';
  return erros;
}

/** Corpo do POST (criar) ou do PUT (so o que mudou + versao). */
export function corpoFidelidade(f, base = null) {
  const novo = {
    nome: limpo(f.nome), meses: Number(limpo(f.meses)),
    multa_centavos: limpo(f.multa) ? reaisParaCentavos(f.multa) : null, ativo: Boolean(f.ativo),
  };
  if (!base) return novo;
  const corpo = {};
  for (const k of Object.keys(novo)) if ((base[k] ?? null) !== novo[k]) corpo[k] = novo[k];
  if (Object.keys(corpo).length) corpo.versao = Number(base.versao) || 0;
  return corpo;
}
