// src/utils/novoCliente.js — regras puras do wizard "Novo cliente" (fatia A2).
//
// Backend: jme-back routes/cadastro.js + services/cadastro/novoCliente.js.
// O painel so valida o que ajuda a pessoa a achar o erro no passo certo; quem
// decide e o servidor (o /simular do passo 4 confere tudo de novo).
//
// Senha NUNCA entra aqui: o backend recusa (400) qualquer chave do corpo que
// case com /senha|pass|secret|token/. Nenhum campo do formulario tem esse nome.
import { isValidCPF, isValidCNPJ, isValidEmail, normalizarCNPJ } from './validadores';
import { corpoGerarAtalhoOs, errosGerarAtalhoOs, hojeBrt, linhasSobreposicao, linkOs, rotuloStatusOs } from './os';

export const PASSOS = [
  { id: 'quem', rotulo: 'Quem' },
  { id: 'onde', rotulo: 'Onde' },
  { id: 'plano', rotulo: 'Plano e rede' },
  { id: 'conferir', rotulo: 'Conferir' },
];

// Mesma lista do backend (services/cadastro/modelo.js FORMAS_COBRANCA).
export const FORMAS_COBRANCA = [
  { valor: 'boleto_pix', rotulo: 'Boleto + PIX' },
  { valor: 'pix', rotulo: 'PIX' },
  { valor: 'boleto', rotulo: 'Boleto' },
  { valor: 'dinheiro', rotulo: 'Dinheiro' },
];
export const VENCIMENTOS_PADRAO = [10, 20, 30];

// Lista negra (fatia A5): a frase que o cadastro mostra. O motivo e so do dono.
export const FRASE_BLOQUEADO = 'Este CPF/CNPJ está bloqueado para cadastro novo (lista negra). Fale com o dono.';

const LOGIN_OK = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const SERIAL_OK = /^[A-Z0-9]{8,16}$/;
const MAC_OK = /^([0-9A-F]{2}[:-]){5}[0-9A-F]{2}$/;
const IPV4_OK = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const DATA_OK = /^\d{4}-\d{2}-\d{2}$/;

export const soDigitos = (v) => String(v ?? '').replace(/\D/g, '');
const limpo = (v) => (typeof v === 'string' ? v.trim() : v);
const vazio = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

// ── formulario ──

export function formVazio() {
  return {
    quem: {
      tipo: 'PF', nome: '', cpfcnpj: '', celular: '', celular2: '', email: '',
      avancado: {
        nome_social: '', nascimento: '', rg: '', rg_emissor: '', sexo: '', estado_civil: '', mae: '', pai: '',
        profissao: '', nacionalidade: '', naturalidade: '', observacao: '',
        nome_fantasia: '', responsavel_nome: '', responsavel_cpf: '', inscricao_estadual: '', inscricao_municipal: '',
      },
    },
    onde: {
      cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '', pop_id: '',
      avancado: {
        referencia: '', condominio: '', latitude: '', longitude: '',
        cobranca_diferente: false,
        cobranca: { cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' },
      },
    },
    plano: {
      plano_id: '', vencimento_dia: '', forma_cobranca: 'boleto_pix', cobrar_pelo_painel: false, base_id: '',
      login: '', onu_serial: '', instalado: false,
      avancado: {
        ip_fixo: '', pool: '', mac: '', cto: '', cto_porta: '', wifi_ssid: '', fidelidade_meses: '',
        vendedor: '', vendedor_comissao_pct: '', midia: '', isento_pct: '', autocobranca: false, tags: '', observacao: '',
      },
    },
  };
}

/** Le um caminho "quem.avancado.rg" do formulario. */
export function ler(form, caminho) {
  return caminho.split('.').reduce((o, k) => (o == null ? undefined : o[k]), form);
}

/** Copia do formulario com `caminho` = valor (imutavel). */
export function escrever(form, caminho, valor) {
  const [k, ...resto] = caminho.split('.');
  if (!resto.length) return { ...form, [k]: valor };
  return { ...form, [k]: escrever(form?.[k] ?? {}, resto.join('.'), valor) };
}

// Campos atras do "Avancado" de cada passo. PJ mostra os dela; PF os de pessoa.
const AV_QUEM_PF = ['nome_social', 'nascimento', 'rg', 'rg_emissor', 'sexo', 'estado_civil', 'mae', 'pai', 'profissao', 'nacionalidade', 'naturalidade', 'observacao'];
const AV_QUEM_PJ = ['nome_fantasia', 'responsavel_nome', 'responsavel_cpf', 'inscricao_estadual', 'inscricao_municipal', 'observacao'];
const AV_ONDE = ['referencia', 'condominio', 'latitude', 'longitude', 'cobranca_diferente'];
const AV_PLANO = ['onu_serial', 'ip_fixo', 'pool', 'mac', 'cto', 'cto_porta', 'wifi_ssid', 'fidelidade_meses', 'vendedor', 'vendedor_comissao_pct', 'midia', 'isento_pct', 'autocobranca', 'tags', 'observacao'];

export function camposAvancados(passo, form) {
  if (passo === 'quem') return (form.quem.tipo === 'PJ' ? AV_QUEM_PJ : AV_QUEM_PF).map((c) => `quem.avancado.${c}`);
  if (passo === 'onde') return AV_ONDE.map((c) => `onde.avancado.${c}`);
  // O serial da ONU mora no corpo em plano.onu_serial, mas e campo raro: vai no Avancado.
  return AV_PLANO.map((c) => (c === 'onu_serial' ? 'plano.onu_serial' : `plano.avancado.${c}`));
}

const preenchido = (v) => (typeof v === 'boolean' ? v : !vazio(v));

/** { total, preenchidos } do "Avancado" de um passo. */
export function contarAvancado(passo, form) {
  const campos = camposAvancados(passo, form);
  return { total: campos.length, preenchidos: campos.filter((c) => preenchido(ler(form, c))).length };
}

export function rotuloAvancado({ total, preenchidos }) {
  return `Avançado · ${total} campos${preenchidos ? ` · ${preenchidos} preenchido${preenchidos > 1 ? 's' : ''}` : ''}`;
}

// ── documento ──

/**
 * Documento como vai no corpo: CPF so numeros; CNPJ em maiusculo sem mascara,
 * MANTENDO as letras (CNPJ alfanumerico da Receita, desde 07/2026).
 */
export const normalizarDocumento = (valor, tipo) => (tipo === 'PJ' ? normalizarCNPJ(valor) : soDigitos(valor));

/** { tipo:'PF'|'PJ', digitos } se o documento bate com o tipo escolhido; senao null. */
export function documentoValido(valor, tipo) {
  const d = normalizarDocumento(valor, tipo);
  if (tipo === 'PJ') return d.length === 14 && isValidCNPJ(d) ? { tipo: 'PJ', digitos: d } : null;
  return d.length === 11 && isValidCPF(d) ? { tipo: 'PF', digitos: d } : null;
}

export function formatarDocumento(valor) {
  const bruto = normalizarCNPJ(valor);
  const d = /^\d{11}$/.test(bruto) ? bruto : bruto.length === 14 ? bruto : soDigitos(valor);
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  if (d.length === 14) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  return String(valor ?? '');
}

export function formatarCelular(valor) {
  const d = soDigitos(valor);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

export function formatarCep(valor) {
  const d = soDigitos(valor).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

// ── validacao por passo ──
// Devolve { 'quem.nome': 'mensagem', ... }. Vazio = passo ok.

function validarEndereco(e, prefixo, erros) {
  if (soDigitos(e.cep).length !== 8) erros[`${prefixo}.cep`] = 'CEP com 8 números.';
  if (vazio(e.logradouro)) erros[`${prefixo}.logradouro`] = 'Diga a rua.';
  if (vazio(e.bairro)) erros[`${prefixo}.bairro`] = 'Diga o bairro.';
  if (vazio(e.cidade)) erros[`${prefixo}.cidade`] = 'Diga a cidade.';
  if (!vazio(e.uf) && !/^[A-Za-z]{2}$/.test(limpo(e.uf))) erros[`${prefixo}.uf`] = 'UF com 2 letras.';
}

function numeroFora(v, min, max) {
  if (vazio(v)) return false;
  const n = Number(String(v).replace(',', '.'));
  return !Number.isFinite(n) || n < min || n > max;
}

/**
 * ctx: { existente (contrato novo para cliente que ja existe), verificacao
 * ({ estado, existentes, bloqueado }), loginLivre (true|false|null) }.
 */
export function validarPasso(passo, form, ctx = {}) {
  const erros = {};
  if (passo === 'quem') {
    if (ctx.existente) return erros;
    const q = form.quem;
    if (vazio(q.nome) || limpo(q.nome).length < 3) erros['quem.nome'] = 'Nome com pelo menos 3 letras.';
    if (!documentoValido(q.cpfcnpj, q.tipo)) {
      erros['quem.cpfcnpj'] = q.tipo === 'PJ' ? 'CNPJ inválido: confira os 14 números.' : 'CPF inválido: confira os 11 números.';
    } else if (ctx.verificacao?.bloqueado) {
      erros['quem.cpfcnpj'] = FRASE_BLOQUEADO;
    } else if (ctx.verificacao?.estado === 'existe') {
      erros['quem.cpfcnpj'] = 'Já existe cadastro com este documento: use "Novo contrato para este cliente".';
    }
    const cel = soDigitos(q.celular);
    if (cel.length < 10 || cel.length > 13) erros['quem.celular'] = 'Celular com DDD (10 a 13 números).';
    const cel2 = soDigitos(q.celular2);
    if (cel2 && (cel2.length < 10 || cel2.length > 13)) erros['quem.celular2'] = 'Celular com DDD (10 a 13 números).';
    if (!vazio(q.email) && !isValidEmail(limpo(q.email))) erros['quem.email'] = 'E-mail inválido.';
    if (!vazio(q.avancado.nascimento) && !DATA_OK.test(q.avancado.nascimento)) erros['quem.avancado.nascimento'] = 'Data inválida.';
    if (q.tipo === 'PJ' && !vazio(q.avancado.responsavel_cpf) && !isValidCPF(soDigitos(q.avancado.responsavel_cpf))) {
      erros['quem.avancado.responsavel_cpf'] = 'CPF do responsável inválido.';
    }
  }
  if (passo === 'onde') {
    const o = form.onde;
    validarEndereco(o, 'onde', erros);
    if (vazio(o.pop_id)) erros['onde.pop_id'] = 'Escolha o POP.';
    if (numeroFora(o.avancado.latitude, -90, 90)) erros['onde.avancado.latitude'] = 'Latitude entre -90 e 90.';
    if (numeroFora(o.avancado.longitude, -180, 180)) erros['onde.avancado.longitude'] = 'Longitude entre -180 e 180.';
    if (o.avancado.cobranca_diferente) validarEndereco(o.avancado.cobranca, 'onde.avancado.cobranca', erros);
  }
  if (passo === 'plano') {
    const p = form.plano;
    const av = p.avancado;
    if (vazio(p.plano_id)) erros['plano.plano_id'] = 'Escolha o plano.';
    if (vazio(p.vencimento_dia)) erros['plano.vencimento_dia'] = 'Escolha o dia de vencimento.';
    if (p.cobrar_pelo_painel && vazio(p.base_id)) erros['plano.base_id'] = 'Escolha a lista de cobrança.';
    const login = limpo(p.login || '').toLowerCase();
    if (login && !LOGIN_OK.test(login)) erros['plano.login'] = 'Login: 3 a 64, letras minúsculas, números e . _ -';
    else if (login && ctx.loginLivre === false) erros['plano.login'] = 'Este login já está em uso.';
    if (!vazio(p.onu_serial) && !SERIAL_OK.test(limpo(p.onu_serial).toUpperCase())) erros['plano.onu_serial'] = 'Serial: 8 a 16 letras e números.';
    if (!vazio(av.ip_fixo) && !IPV4_OK.test(limpo(av.ip_fixo))) erros['plano.avancado.ip_fixo'] = 'IP inválido (ex.: 100.64.0.10).';
    if (!vazio(av.mac) && !MAC_OK.test(limpo(av.mac).toUpperCase())) erros['plano.avancado.mac'] = 'MAC inválido (ex.: AA:BB:CC:DD:EE:FF).';
    if (numeroFora(av.cto_porta, 1, 256)) erros['plano.avancado.cto_porta'] = 'Porta de 1 a 256.';
    if (numeroFora(av.fidelidade_meses, 0, 36)) erros['plano.avancado.fidelidade_meses'] = 'Fidelidade de 0 a 36 meses.';
    if (numeroFora(av.vendedor_comissao_pct, 0, 100)) erros['plano.avancado.vendedor_comissao_pct'] = 'Comissão de 0 a 100%.';
    if (numeroFora(av.isento_pct, 0, 100)) erros['plano.avancado.isento_pct'] = 'Isenção de 0 a 100%.';
    if (lerTags(av.tags).length > 10) erros['plano.avancado.tags'] = 'Até 10 etiquetas.';
  }
  return erros;
}

/** Primeiro passo (indice) com erro de validacao local, ou -1. */
export function primeiroPassoInvalido(form, ctx = {}) {
  return ['quem', 'onde', 'plano'].findIndex((p) => Object.keys(validarPasso(p, form, ctx)).length > 0);
}

// ── corpo do pedido ──

const lerTags = (t) => String(t || '').split(',').map((x) => x.trim()).filter(Boolean);

/** Objeto sem as chaves vazias (string vazia, null, undefined, false). */
function semVazios(o) {
  const saida = {};
  for (const [k, v] of Object.entries(o)) {
    if (v === false || vazio(v)) continue;
    if (Array.isArray(v) && !v.length) continue;
    saida[k] = typeof v === 'string' ? v.trim() : v;
  }
  return saida;
}

const numero = (v) => (vazio(v) ? undefined : Number(String(v).replace(',', '.')));

function endereco(e) {
  return {
    cep: soDigitos(e.cep), logradouro: limpo(e.logradouro), numero: limpo(e.numero) || 'S/N',
    complemento: limpo(e.complemento) || undefined, bairro: limpo(e.bairro), cidade: limpo(e.cidade),
    uf: limpo(e.uf) ? limpo(e.uf).toUpperCase() : undefined,
  };
}

/**
 * Corpo do POST (sem a chave). `existente` = contrato novo para cliente que ja
 * existe: o passo 1 nao vai.
 */
export function montarCorpo(form, { existente = false, podeInstalado = false } = {}) {
  const corpo = {};
  if (!existente) {
    const q = form.quem;
    const avPermitidos = q.tipo === 'PJ' ? AV_QUEM_PJ : AV_QUEM_PF;
    const av = Object.fromEntries(avPermitidos.map((k) => [k, k === 'responsavel_cpf' ? soDigitos(q.avancado[k]) : q.avancado[k]]));
    corpo.quem = {
      tipo: q.tipo, nome: limpo(q.nome), cpfcnpj: normalizarDocumento(q.cpfcnpj, q.tipo),
      celulares: [soDigitos(q.celular), soDigitos(q.celular2)].filter(Boolean),
      emails: vazio(q.email) ? [] : [limpo(q.email).toLowerCase()],
      avancado: semVazios(av),
    };
  }
  const o = form.onde;
  const oav = o.avancado;
  corpo.onde = {
    ...semVazios(endereco(o)),
    numero: limpo(o.numero) || 'S/N',
    pop_id: String(o.pop_id),
    avancado: semVazios({
      referencia: oav.referencia, condominio: oav.condominio,
      latitude: numero(oav.latitude), longitude: numero(oav.longitude),
      endereco_cobranca: oav.cobranca_diferente ? semVazios(endereco(oav.cobranca)) : undefined,
    }),
  };
  const p = form.plano;
  const pav = p.avancado;
  corpo.plano = {
    plano_id: String(p.plano_id),
    vencimento_dia: Number(p.vencimento_dia),
    forma_cobranca: p.forma_cobranca || 'boleto_pix',
    cobrar_pelo_painel: Boolean(p.cobrar_pelo_painel),
    ...(p.cobrar_pelo_painel && !vazio(p.base_id) ? { base_id: Number(p.base_id) } : {}),
    ...(vazio(p.login) ? {} : { login: limpo(p.login).toLowerCase() }),
    ...(vazio(p.onu_serial) ? {} : { onu_serial: limpo(p.onu_serial).toUpperCase() }),
    // "Ja instalado" so existe para acesso total (o backend devolve 403 aos outros).
    ...(podeInstalado && p.instalado ? { instalado: true } : {}),
    avancado: semVazios({
      ip_fixo: pav.ip_fixo, pool: pav.pool, mac: vazio(pav.mac) ? undefined : limpo(pav.mac).toUpperCase(),
      cto: pav.cto, cto_porta: numero(pav.cto_porta), wifi_ssid: pav.wifi_ssid,
      fidelidade_meses: numero(pav.fidelidade_meses), vendedor: pav.vendedor,
      vendedor_comissao_pct: numero(pav.vendedor_comissao_pct), midia: pav.midia, isento_pct: numero(pav.isento_pct),
      autocobranca: pav.autocobranca === true, tags: lerTags(pav.tags), observacao: pav.observacao,
    }),
  };
  return corpo;
}

/** Identidade estavel do corpo (para saber se mudou depois de um 409 chave_reusada). */
export const assinaturaDoCorpo = (corpo) => JSON.stringify(corpo);

// ── chave de idempotencia ──
// Uma por sessao do wizard. Reusada no retry do MESMO pedido (rede caiu na
// resposta: o backend devolve o mesmo cadastro, `repetido`). Depois de um 409
// `chave_reusada` (a chave ja criou um cadastro com OUTROS dados) a chave NAO
// troca sozinha: so o botao "Criar como pedido novo", com confirmacao, gera
// outra — senao um corpo editado viraria um segundo cadastro sem ninguem pedir.

export function novaChave(gerar = () => globalThis.crypto?.randomUUID?.()) {
  const uuid = gerar();
  if (uuid) return `nc-${uuid}`;
  return `nc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Qual chave mandar agora: a da sessao (sempre a mesma, inclusive depois de um
 * 409 chave_reusada e com o corpo mudado). So nasce uma se ainda nao existe.
 * Devolve { chave, trocou }.
 */
export function chaveParaEnvio(estado, gerar) {
  if (!estado?.chave) return { chave: novaChave(gerar), trocou: true };
  return { chave: estado.chave, trocou: false };
}

// ── erros do servidor ──

// Campo do backend -> campo do formulario (o corpo usa listas, a tela um campo).
const APELIDOS = {
  'quem.celulares': 'quem.celular',
  'quem.telefones': 'quem.celular',
  'quem.emails': 'quem.email',
  'onde.avancado': 'onde.avancado.latitude',
  'onde.avancado.endereco_cobranca': 'onde.avancado.cobranca.cep',
};

export function campoDoForm(campo) {
  const c = String(campo || '');
  if (APELIDOS[c]) return APELIDOS[c];
  if (c.startsWith('onde.avancado.endereco_cobranca.')) return c.replace('endereco_cobranca', 'cobranca');
  return c;
}

/** Indice do passo onde o campo mora (0 quem, 1 onde, 2 plano, 3 conferir). */
export function passoDoCampo(campo) {
  const c = String(campo || '');
  if (c.startsWith('quem') || c === 'cliente') return 0;
  if (c.startsWith('onde')) return 1;
  if (c.startsWith('plano') || c.startsWith('carne')) return 2;
  return 3;
}

// Frases da casa para o que o backend manda sem acento.
const FRASE_CODIGO = {
  documento_duplicado: 'Já existe cadastro com este CPF/CNPJ: use "Novo contrato para este cliente".',
  login_em_uso: 'Este login já está em uso.',
  instalado_requer_acesso_total: 'Cadastrar já instalado é só para dono ou administrador.',
  carne_antes_instalacao: 'O carnê só sai depois da instalação: gere pela ficha.',
  bloqueado_cadastro: FRASE_BLOQUEADO,
};

/** [{ campo (do form), passo, mensagem }] a partir de erros[{campo,mensagem,codigo}]. */
export function mapearErros(erros) {
  return (Array.isArray(erros) ? erros : []).map((e) => {
    const campo = campoDoForm(e?.campo);
    return { campo, passo: passoDoCampo(campo), mensagem: FRASE_CODIGO[e?.codigo] || e?.mensagem || 'Valor inválido.' };
  });
}

/** { 'campo': 'mensagem' } (o primeiro erro de cada campo). */
export function errosPorCampo(lista) {
  const saida = {};
  for (const e of lista) if (e.campo && !saida[e.campo]) saida[e.campo] = e.mensagem;
  return saida;
}

/**
 * O que um erro do POST /clientes (ou do /simular) quer dizer para a tela.
 * Devolve { tipo, erros[], mensagem, existentes?, contratoId? }:
 *   'campos'       400 dados_invalidos / carne_antes_instalacao (erros por campo)
 *   'duplicado'    409 documento_duplicado (volta ao passo 1 com os cadastros)
 *   'login'        409 login_em_uso
 *   'bloqueado'    409 bloqueado_cadastro
 *   'chave'        409 chave_reusada (a chave ja criou outro cadastro)
 *   'permissao'    403 (instalado_requer_acesso_total, pop_negado, sem permissao)
 *   'sumiu'        404 (cliente existente nao encontrado / fora do POP)
 *   'desligado'    503 (cadastro desligado)
 *   'rede'         sem status (rede/timeout) — tentar de novo com a MESMA chave
 *   'servidor'     5xx
 */
export function interpretarErro(err) {
  const s = err?.status;
  const c = err?.corpo || {};
  const codigo = c.codigo;
  if (s === 400) {
    if (codigo === 'instalacao_invalida') {
      return { tipo: 'campos', erros: [{ campo: 'instalacao', passo: 3, mensagem: c.erro || 'Confira os dados do agendamento da instalação.' }], mensagem: c.erro || 'Confira os dados da instalação.' };
    }
    const erros = mapearErros(c.erros?.length ? c.erros : [{ campo: c.campo || 'chave', mensagem: c.erro, codigo }]);
    return { tipo: 'campos', erros, mensagem: 'Há dados para corrigir.' };
  }
  if (s === 409 && codigo === 'documento_duplicado') {
    return {
      tipo: 'duplicado', existentes: Array.isArray(c.existentes) ? c.existentes : [], ocultos: c.ocultos || 0,
      erros: [{ campo: 'quem.cpfcnpj', passo: 0, mensagem: FRASE_CODIGO.documento_duplicado }],
      mensagem: FRASE_CODIGO.documento_duplicado,
    };
  }
  if (s === 409 && codigo === 'login_em_uso') {
    return { tipo: 'login', erros: [{ campo: 'plano.login', passo: 2, mensagem: FRASE_CODIGO.login_em_uso }], mensagem: `O login ${c.login || ''} já está em uso.`.replace('  ', ' ') };
  }
  if (s === 409 && codigo === 'bloqueado_cadastro') {
    // Fatia A5: a lista negra. Cliente novo = o CPF/CNPJ do passo 1; contrato novo = o cliente escolhido.
    const doCpf = /lista negra/i.test(c.erro || '');
    return {
      tipo: 'bloqueado',
      erros: [{ campo: doCpf ? 'quem.cpfcnpj' : 'cliente', passo: 0, mensagem: FRASE_BLOQUEADO }],
      mensagem: doCpf ? FRASE_BLOQUEADO : 'Este cliente está bloqueado para cadastro novo (lista negra). Fale com o dono.',
    };
  }
  if (s === 409 && codigo === 'chave_reusada') {
    return { tipo: 'chave', erros: [], contratoId: c.contrato_id || null, mensagem: 'Este pedido já criou um cadastro com outros dados.' };
  }
  if (s === 403) {
    if (codigo === 'instalacao_sem_permissao') {
      return { tipo: 'permissao', erros: [], mensagem: 'Gerar OS de instalação pede permissão de despacho: desmarque "Agendar instalação" ou peça a quem despacha.' };
    }
    if (codigo === 'instalado_requer_acesso_total') {
      return { tipo: 'permissao', erros: [{ campo: 'plano.instalado', passo: 2, mensagem: FRASE_CODIGO.instalado_requer_acesso_total }], mensagem: FRASE_CODIGO.instalado_requer_acesso_total };
    }
    if (codigo === 'pop_negado') {
      const daCobranca = /cobran/i.test(c.erro || '');
      const campo = daCobranca ? 'plano.cobrar_pelo_painel' : 'onde.pop_id';
      const mensagem = daCobranca ? 'A lista de cobrança do painel é de um POP fora do seu acesso.' : 'Este POP está fora do seu acesso.';
      return { tipo: 'permissao', erros: [{ campo, passo: passoDoCampo(campo), mensagem }], mensagem };
    }
    return { tipo: 'permissao', erros: [], mensagem: c.erro || 'Sem permissão para cadastrar cliente.' };
  }
  if (s === 404) return { tipo: 'sumiu', erros: [], mensagem: 'Cliente não encontrado (ou fora do seu acesso).' };
  if (s === 503) {
    if (codigo === 'atendimento_desligado') {
      return { tipo: 'desligado', erros: [], mensagem: 'O atendimento novo está desligado no servidor: desmarque "Agendar instalação" para cadastrar sem a OS.' };
    }
    return { tipo: 'desligado', erros: [], mensagem: 'O cadastro próprio foi desligado no servidor.' };
  }
  if (!s) return { tipo: 'rede', erros: [], mensagem: err?.message || 'Não consegui falar com o servidor.' };
  return { tipo: 'servidor', erros: [], mensagem: c.erro || err?.message || 'O servidor falhou.' };
}

// ── listas ──

/** Planos que se vendem neste POP: ativos e (sem lista de POPs ou com o POP nela). */
export function planosDoPop(planos, popId) {
  return (Array.isArray(planos) ? planos : [])
    .filter((p) => p && p.ativo !== false)
    .filter((p) => !Array.isArray(p.pops) || !p.pops.length || p.pops.map(String).includes(String(popId)))
    .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
}

export function rotuloPlano(p) {
  const valor = Number.isInteger(p?.valor_centavos)
    ? (p.valor_centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
    : null;
  return [p?.nome || p?.id, valor].filter(Boolean).join(' — ');
}

// Nome do POP como o seletor do topo conhece ("JME-PE" -> "JME").
const chavePop = (nome) => String(nome || '').trim().toUpperCase().split('-')[0].trim();

/** POP padrao: o do filtro ativo no topo; com "Todos" (ou um so POP), o unico. */
export function popPadrao(pops, selecionado) {
  const lista = Array.isArray(pops) ? pops : [];
  if (lista.length === 1) return String(lista[0].id);
  const alvo = String(selecionado || '').toUpperCase();
  const achado = lista.find((p) => chavePop(p.nome) === alvo);
  return achado ? String(achado.id) : '';
}

/** Dia padrao: o ultimo que esta pessoa usou (se ainda vale), senao o primeiro. */
export function vencimentoPadrao(dias, ultimo) {
  const lista = Array.isArray(dias) && dias.length ? dias : VENCIMENTOS_PADRAO;
  const n = Number(ultimo);
  return lista.includes(n) ? n : lista[0];
}

// ── CEP (ViaCEP) ──

/** Resposta do ViaCEP -> campos do endereco, ou null (CEP inexistente). */
export function enderecoDoViaCep(r) {
  if (!r || r.erro) return null;
  return { logradouro: r.logradouro || '', bairro: r.bairro || '', cidade: r.localidade || '', uf: r.uf || '' };
}

// ── rascunho ──
// Guardado por pessoa (o id do /api/auth/eu). Nao tem segredo nenhum: o
// formulario nao tem campo de senha (o backend recusaria).

export const PREFIXO_RASCUNHO = 'jme_rascunho_novo_cliente:';
const VERSAO_RASCUNHO = 1;
/** Rascunho com mais de 8 h (salvo_em) e descartado: dado pessoal nao fica no aparelho. */
export const VALIDADE_RASCUNHO_MS = 8 * 60 * 60 * 1000;

export const chaveRascunho = (usuarioId) => `${PREFIXO_RASCUNHO}${usuarioId || 'anon'}`;

export function gravarRascunho(armazem, usuarioId, dados, agora = Date.now()) {
  try {
    armazem.setItem(chaveRascunho(usuarioId), JSON.stringify({ v: VERSAO_RASCUNHO, salvo_em: agora, ...dados }));
    return true;
  } catch (_) { return false; }
}

/** Rascunho com algo digitado, ou null. Formato velho/quebrado/vencido e apagado. */
export function lerRascunho(armazem, usuarioId, agora = Date.now()) {
  let bruto;
  try { bruto = armazem.getItem(chaveRascunho(usuarioId)); } catch (_) { return null; }
  if (!bruto) return null;
  try {
    const r = JSON.parse(bruto);
    if (r?.v !== VERSAO_RASCUNHO || !r.form?.quem || !r.form?.onde || !r.form?.plano) throw new Error('formato');
    const idade = agora - Number(r.salvo_em);
    if (!Number.isFinite(idade) || idade > VALIDADE_RASCUNHO_MS) throw new Error('vencido');
    return r;
  } catch (_) {
    limparRascunho(armazem, usuarioId);
    return null;
  }
}

export function limparRascunho(armazem, usuarioId) {
  try { armazem.removeItem(chaveRascunho(usuarioId)); } catch (_) { /* modo anonimo */ }
}

/** Apaga o rascunho de TODO mundo neste aparelho (sair, sessao expirada). */
export function limparTodosRascunhos(armazem = globalThis.localStorage) {
  try {
    const chaves = [];
    for (let i = 0; i < armazem.length; i++) {
      const k = armazem.key(i);
      if (k && k.startsWith(PREFIXO_RASCUNHO)) chaves.push(k);
    }
    chaves.forEach((k) => armazem.removeItem(k));
    return chaves.length;
  } catch (_) { return 0; }
}

/** Tem algo que valha guardar? (formulario intocado nao vira rascunho) */
export function formTemDado(form) {
  const base = formVazio();
  const q = form?.quem || {};
  const o = form?.onde || {};
  return ['nome', 'cpfcnpj', 'celular', 'email'].some((k) => !vazio(q[k]))
    || ['cep', 'logradouro', 'numero'].some((k) => !vazio(o[k]))
    || !vazio(form?.plano?.plano_id)
    || JSON.stringify(q.avancado) !== JSON.stringify(base.quem.avancado);
}

/** Quem e o rascunho, em uma linha ("Maria Souza · salvo 14:32"). */
export function resumoRascunho(r) {
  const nome = r?.existente?.nome || limpo(r?.form?.quem?.nome) || 'sem nome';
  const hora = r?.salvo_em ? new Date(r.salvo_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  const dia = r?.salvo_em ? new Date(r.salvo_em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';
  return `${nome}${hora ? ` · salvo em ${dia} às ${hora}` : ''}`;
}

// ── fatia E4: "agendar instalacao" no wizard ──

export const instalacaoVazia = (hoje = hojeBrt()) => ({
  ativo: false, prioridade: '', descricao: '', tecnico: '', auxiliares: [], agendar: false, data: hoje, janela: 'manha', hora: '',
});

/** Erros locais do bloco "Agendar instalacao" antes de criar. */
export function errosInstalacaoWizard(inst, { hoje = hojeBrt() } = {}) {
  if (!inst?.ativo) return {};
  return errosGerarAtalhoOs(inst, { hoje });
}

/** Valor do campo `instalacao` no POST /clientes (ou undefined se desmarcado). */
export function corpoInstalacaoWizard(inst) {
  if (!inst?.ativo) return undefined;
  const corpo = corpoGerarAtalhoOs(inst);
  return Object.keys(corpo).length ? corpo : true;
}

// ── resposta do criar ──

export const LINK_APLICAR_SGP = '/painel/cadastro?aba=aplicar';

/** Linhas do resumo depois de criar: { tom: info|alerta, texto, link? }. */
export function linhasDoResultado(r) {
  const linhas = [];
  if (!r) return linhas;
  if (r.repetido) linhas.push({ tom: 'info', texto: 'Este cadastro já tinha sido criado (clique repetido): nada foi feito em dobro.' });
  if (r.instalacao?.ok && r.instalacao.os?.id) {
    const os = r.instalacao.os;
    const prot = r.instalacao.ocorrencia?.protocolo;
    linhas.push({
      tom: 'info',
      texto: `OS de instalação ${os.numero || os.id} ${r.instalacao.repetido ? 'já estava aberta' : 'criada'} (${rotuloStatusOs(os.status)})${prot ? ` · protocolo ${prot}` : ''}.`,
      link: { to: linkOs(os.id), rotulo: 'Abrir OS' },
    });
    for (const l of linhasSobreposicao(r.instalacao.sobreposicao)) {
      linhas.push({ tom: 'alerta', texto: `Agenda cheia nesse horário (só aviso): ${l}` });
    }
  } else if (r.instalacao && r.instalacao.ok === false) {
    linhas.push({
      tom: 'alerta',
      texto: `O cadastro foi criado, mas a OS de instalação não saiu: ${r.instalacao.erro || 'tente gerar depois.'}`,
    });
  }
  if (r.rede?.estado === 'aplicar_no_sgp') {
    linhas.push({
      tom: 'alerta',
      texto: 'O login ainda não conecta: falta criá-lo no SGP (à mão, sem boleto). O contrato se liga sozinho quando a cópia do SGP mostrar.',
      link: { to: LINK_APLICAR_SGP, rotulo: 'Abrir "Aplicar no SGP"' },
    });
  } else if (r.rede?.estado === 'radius_pendente') {
    linhas.push({ tom: 'alerta', texto: 'A rede deste POP já é nossa, mas o RADIUS próprio ainda não existe: o login será publicado por ele.' });
  }
  if (r.cobranca?.aviso === 'cobranca_existente_reaproveitada' || (Array.isArray(r.avisos) && r.avisos.some((a) => String(a).startsWith('cobranca_existente_reaproveitada')))) {
    linhas.push({ tom: 'info', texto: 'A pessoa já estava na lista de cobrança: o contrato novo aponta para esse registro (plano e vencimento da lista não mudaram).' });
  } else if (r.cobranca?.cliente_id) {
    linhas.push({
      tom: 'info',
      texto: r.status === 'novo'
        ? 'Entrou na lista de cobrança bloqueado: o bot só começa a cobrar depois da instalação.'
        : 'Entrou na lista de cobrança do painel.',
    });
  }
  if (r.status === 'novo') linhas.push({ tom: 'info', texto: 'Quando instalar, gere o carnê pela ficha (Gerar carnê).' });
  return linhas;
}

/** Avisos do /simular, em frase da casa (os do backend vem sem acento). */
export function avisosDoSimular(avisos) {
  return (Array.isArray(avisos) ? avisos : [])
    .filter((a) => !String(a).startsWith('Mande `chave`'))
    .map((a) => {
      const t = String(a);
      if (t.startsWith('Cobrar pelo painel')) return 'Cobrar pelo painel: o cliente entra na lista de cobrança bloqueado até a instalação.';
      if (t.includes('cobranca_existente_reaproveitada')) return 'A pessoa já está na lista de cobrança: o contrato novo vai apontar para esse registro.';
      return t;
    });
}
