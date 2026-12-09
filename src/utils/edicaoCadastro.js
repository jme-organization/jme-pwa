// src/utils/edicaoCadastro.js — logica pura da edicao por bloco da ficha (fatia A3).
//
// Contrato do backend: jme-back `services/cadastro/edicao.js` + `routes/cadastro.js`
// (plano `.specs/planos/cliente-e-contrato.md`, secao A3 e as decisoes da revisao
// do PR #79). Cada bloco (Dados, Contatos, Endereco, Contrato, Financeiro,
// Servico) tem tres pecas aqui:
//   - `form<Bloco>(registro)`: o registro vira o formulario (texto para os inputs);
//   - `corpo<Bloco>(form, registro)`: SO os campos que mudaram, no formato do
//     backend (o mesmo normalizador roda dos dois lados, entao "nao mexi" nunca
//     vira campo no corpo);
//   - `linhas<Bloco>(registro)`: o bloco em leitura, linha a linha — serve a
//     leitura e a comparacao do 409 `versao` (o que mudou desde que a pessoa abriu).
// Quem decide e o backend: aqui so o que ajuda a pessoa a achar o erro antes.
import {
  soDigitos, formatarDocumento, formatarCelular, formatarCep, normalizarDocumento, documentoValido, FORMAS_COBRANCA,
} from './novoCliente';
import { isValidEmail, normalizarCNPJ } from './validadores';
import { fmtCentavos } from './efi';
import { fmtQuando } from './acesso';
import {
  formDinheiro, corpoDinheiro, validarDinheiro, linhasDinheiro, valorMudancaDinheiro, textoMeses,
} from './valoresContrato';

export const SEM_DADO = '—';

// ── permissoes (as mesmas da porta do backend, config/permissoesRotas.js) ──
export const PERM_EDITAR = 'cliente.editar';
export const PERM_FINANCEIRO = 'contrato.financeiro';
export const PERM_REDE = 'servico.rede_editar';
export const PERM_CARNE = 'carne.emitir';

export const LINK_APLICAR = '/painel/cadastro?aba=aplicar';
export const LINK_PENDENCIAS = '/painel/cadastro';

const txt = (v) => (v === null || v === undefined ? '' : String(v));
const limpo = (v) => txt(v).trim();
const ouNull = (v) => (limpo(v) === '' ? null : limpo(v));
const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const ou = (v) => (v === null || v === undefined || String(v).trim() === '' ? SEM_DADO : String(v));

/** Numero do campo de texto ("150,50" -> 150.5); vazio = null; invalido = NaN. */
export function numeroDoCampo(v) {
  const t = limpo(v).replace(/\s/g, '');
  if (!t) return null;
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(n) ? n : NaN;
}

/** Chave de idempotencia da edicao: uma por "Editar" aberto. */
export function novaChaveEdicao(gerar = () => globalThis.crypto?.randomUUID?.()) {
  const uuid = gerar();
  if (uuid) return `ed-${uuid}`;
  return `ed-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

// ── Dados (cliente) ──

const TEXTOS_DADOS = ['nome_social', 'nascimento', 'rg', 'rg_emissor', 'sexo', 'estado_civil', 'mae', 'pai', 'profissao',
  'nacionalidade', 'naturalidade', 'observacao', 'midia'];
const CAMPOS_PJ = ['nome_fantasia', 'responsavel_nome', 'responsavel_cpf', 'inscricao_estadual', 'inscricao_municipal'];

export const ROTULOS_DADOS = {
  nome: 'Nome', tipo: 'Tipo', cpfcnpj: 'CPF/CNPJ', nome_social: 'Nome social', nascimento: 'Nascimento', rg: 'RG',
  rg_emissor: 'Órgão emissor', sexo: 'Sexo', estado_civil: 'Estado civil', mae: 'Mãe', pai: 'Pai', profissao: 'Profissão',
  nacionalidade: 'Nacionalidade', naturalidade: 'Naturalidade', observacao: 'Observação', midia: 'Como conheceu (mídia)',
  nome_fantasia: 'Nome fantasia', responsavel_nome: 'Responsável', responsavel_cpf: 'CPF do responsável',
  inscricao_estadual: 'Inscrição estadual', inscricao_municipal: 'Inscrição municipal',
};

/** Campos atras do "Avancado" do bloco Dados (PF mostra os de pessoa; PJ, os da empresa). */
export const AVANCADO_PF = ['nome_social', 'nascimento', 'rg', 'rg_emissor', 'sexo', 'estado_civil', 'mae', 'pai', 'profissao', 'nacionalidade', 'naturalidade', 'observacao', 'midia'];
export const AVANCADO_PJ = ['pj.nome_fantasia', 'pj.responsavel_nome', 'pj.responsavel_cpf', 'pj.inscricao_estadual', 'pj.inscricao_municipal', 'observacao', 'midia'];

export function formDados(c = {}) {
  const pj = c?.pj || {};
  return {
    nome: txt(c?.nome),
    tipo: c?.tipo === 'PJ' ? 'PJ' : 'PF',
    cpfcnpj: c?.cpfcnpj ? formatarDocumento(c.cpfcnpj) : '',
    ...Object.fromEntries(TEXTOS_DADOS.map((k) => [k, txt(c?.[k])])),
    pj: Object.fromEntries(CAMPOS_PJ.map((k) => [k, txt(pj[k])])),
  };
}

const docComparavel = (v) => normalizarCNPJ(v);

/** O documento do formulario e outro? (com ou sem mascara, maiuscula). */
export const documentoMudou = (form, original) => docComparavel(form?.cpfcnpj) !== docComparavel(original?.cpfcnpj);

function pjDoForm(f) {
  return {
    ...Object.fromEntries(CAMPOS_PJ.filter((k) => k !== 'responsavel_cpf').map((k) => [k, ouNull(f.pj?.[k])])),
    responsavel_cpf: soDigitos(f.pj?.responsavel_cpf) || null,
  };
}

/** Corpo do PATCH /clientes/:id do bloco Dados: so o que mudou. */
export function corpoDados(form, original = {}, { acessoTotal = false } = {}) {
  const antes = formDados(original);
  const corpo = {};
  if (limpo(form.nome) !== limpo(antes.nome)) corpo.nome = limpo(form.nome);
  if (form.tipo !== antes.tipo) corpo.tipo = form.tipo;
  for (const k of TEXTOS_DADOS) if (limpo(form[k]) !== limpo(antes[k])) corpo[k] = ouNull(form[k]);
  if (acessoTotal && documentoMudou(form, original)) corpo.cpfcnpj = normalizarDocumento(form.cpfcnpj, form.tipo);
  if (form.tipo === 'PJ' && !igual(pjDoForm(form), pjDoForm(antes))) corpo.pj = pjDoForm(form);
  return corpo;
}

/** Erros que a pessoa consegue corrigir antes de salvar: { campo: frase }. */
export function validarDados(form, original = {}) {
  const erros = {};
  const antes = formDados(original);
  // So o que mudou: cadastro antigo com valor torto segue editavel no resto.
  const mudou = (k) => limpo(form[k]) !== limpo(antes[k]);
  if (mudou('nome') && limpo(form.nome).length < 3) erros.nome = 'Nome com pelo menos 3 letras.';
  if (mudou('nascimento') && limpo(form.nascimento) && !/^\d{4}-\d{2}-\d{2}$/.test(limpo(form.nascimento))) erros.nascimento = 'Data inválida.';
  if (documentoMudou(form, original)) {
    if (!documentoValido(form.cpfcnpj, form.tipo)) erros.cpfcnpj = form.tipo === 'PJ' ? 'CNPJ inválido (confira os dígitos).' : 'CPF inválido (confira os dígitos).';
  } else if (form.tipo !== antes.tipo && documentoValido(form.cpfcnpj, antes.tipo)) {
    erros.cpfcnpj = form.tipo === 'PJ' ? 'Pessoa jurídica pede CNPJ: mude o documento junto.' : 'Pessoa física pede CPF: mude o documento junto.';
  }
  const cpfResp = soDigitos(form.pj?.responsavel_cpf);
  if (form.tipo === 'PJ' && cpfResp && cpfResp !== soDigitos(antes.pj?.responsavel_cpf) && !documentoValido(cpfResp, 'PF')) erros['pj.responsavel_cpf'] = 'CPF do responsável inválido.';
  return erros;
}

/** Linhas do bloco Dados: [{ chave, rotulo, valor, avancado }]. */
export function linhasDados(c = {}) {
  const pj = c?.pj || {};
  const pjLinhas = c?.tipo === 'PJ' ? CAMPOS_PJ.map((k) => ({
    chave: `pj.${k}`, rotulo: ROTULOS_DADOS[k], avancado: true,
    valor: ou(k === 'responsavel_cpf' && pj[k] ? formatarDocumento(pj[k]) : pj[k]),
  })) : [];
  return [
    { chave: 'nome', rotulo: 'Nome', valor: ou(c?.nome) },
    { chave: 'tipo', rotulo: 'Tipo', valor: c?.tipo === 'PJ' ? 'Pessoa jurídica' : 'Pessoa física' },
    { chave: 'cpfcnpj', rotulo: 'CPF/CNPJ', valor: c?.cpfcnpj ? formatarDocumento(c.cpfcnpj) : SEM_DADO },
    ...TEXTOS_DADOS.map((k) => ({ chave: k, rotulo: ROTULOS_DADOS[k], valor: ou(k === 'nascimento' && c?.[k] ? fmtDia(c[k]) : c?.[k]), avancado: true })),
    ...pjLinhas,
  ];
}

/** "2026-12-06" -> "06/12/2026" (data sem hora, sem fuso). */
export function fmtDia(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
}

// ── Contatos ──

// Mesma lista do backend (services/cadastro/modelo.js TIPOS_CONTATO / AVISOS_CONTATO).
export const TIPOS_CONTATO = [
  { valor: 'celular', rotulo: 'Celular' },
  { valor: 'whatsapp', rotulo: 'WhatsApp' },
  { valor: 'fixo', rotulo: 'Fixo' },
  { valor: 'comercial', rotulo: 'Comercial' },
  { valor: 'recado', rotulo: 'Recado' },
  { valor: 'email', rotulo: 'E-mail' },
  { valor: 'outro', rotulo: 'Outro' },
];
export const AVISOS_CONTATO = [
  { valor: 'cobranca', rotulo: 'Cobrança', dica: 'o bot cobra neste número' },
  { valor: 'os', rotulo: 'Ordem de serviço', dica: 'aviso de visita e de chamado' },
  { valor: 'pagamento', rotulo: 'Pagamento', dica: 'confirmação de pagamento' },
  { valor: 'fidelidade', rotulo: 'Fidelidade', dica: 'aviso do fim da fidelidade' },
];
export const MAX_CONTATOS = 20;
const ORDEM_AVISOS = AVISOS_CONTATO.map((a) => a.valor);

export const rotuloTipoContato = (t) => TIPOS_CONTATO.find((o) => o.valor === t)?.rotulo || String(t || 'Outro');
export const ehEmail = (c) => c?.tipo === 'email';

/** Valor do contato para mostrar: telefone com mascara, e-mail como veio. */
export const fmtContato = (c) => (ehEmail(c) ? txt(c?.valor) : formatarCelular(c?.valor));

export function formContatos(cliente = {}) {
  const lista = Array.isArray(cliente?.contatos_lista) ? cliente.contatos_lista : [];
  return lista.map((c) => ({
    tipo: TIPOS_CONTATO.some((o) => o.valor === c?.tipo) ? c.tipo : 'outro',
    valor: fmtContato(c),
    nome: txt(c?.nome),
    avisos: Array.isArray(c?.avisos) ? ORDEM_AVISOS.filter((a) => c.avisos.includes(a)) : [],
  }));
}

export const contatoNovo = () => ({ tipo: 'celular', valor: '', nome: '', avisos: [] });

function listaContatos(form) {
  return (Array.isArray(form) ? form : []).map((c) => ({
    tipo: c.tipo,
    valor: ehEmail(c) ? limpo(c.valor).toLowerCase() : soDigitos(c.valor),
    nome: ouNull(c.nome),
    avisos: ORDEM_AVISOS.filter((a) => (c.avisos || []).includes(a)),
  }));
}

/** Corpo do bloco Contatos: a lista inteira (o backend troca a lista), so se mudou. */
export function corpoContatos(form, original = {}) {
  const nova = listaContatos(form);
  return igual(nova, listaContatos(formContatos(original))) ? {} : { contatos: nova };
}

export function validarContatos(form) {
  const erros = {};
  const lista = Array.isArray(form) ? form : [];
  if (lista.length > MAX_CONTATOS) erros.contatos = `Até ${MAX_CONTATOS} contatos.`;
  const vistos = new Set();
  lista.forEach((c, i) => {
    const campo = `contatos.${i}.valor`;
    if (ehEmail(c)) {
      const v = limpo(c.valor).toLowerCase();
      if (!v || !isValidEmail(v)) { erros[campo] = 'E-mail inválido.'; return; }
    } else {
      const d = soDigitos(c.valor);
      if (d.length < 10 || d.length > 13) { erros[campo] = 'Telefone com DDD (10 ou 11 dígitos).'; return; }
    }
    const k = `${ehEmail(c) ? 'e' : 'f'}|${ehEmail(c) ? limpo(c.valor).toLowerCase() : soDigitos(c.valor)}`;
    if (vistos.has(k)) erros[campo] = 'Contato repetido.';
    vistos.add(k);
  });
  return erros;
}

/** Linhas do bloco Contatos (leitura). */
export function linhasContatos(cliente = {}) {
  return formContatos(cliente).map((c, i) => ({
    chave: `contato-${i}`,
    rotulo: `${rotuloTipoContato(c.tipo)}${c.nome ? ` · ${c.nome}` : ''}`,
    valor: c.valor || SEM_DADO,
    avisos: c.avisos.map((a) => AVISOS_CONTATO.find((o) => o.valor === a)?.rotulo || a),
  }));
}

// ── Endereco ──

const CAMPOS_END = ['cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf'];
export const AVANCADO_END = ['referencia', 'condominio', 'latitude', 'longitude'];
export const ROTULOS_END = {
  cep: 'CEP', logradouro: 'Rua', numero: 'Número', complemento: 'Complemento', bairro: 'Bairro', cidade: 'Cidade', uf: 'UF',
  referencia: 'Ponto de referência', condominio: 'Condomínio', latitude: 'Latitude', longitude: 'Longitude',
};

export function formEndereco(e) {
  const o = e && typeof e === 'object' ? e : {};
  return {
    ...Object.fromEntries(CAMPOS_END.map((k) => [k, k === 'cep' ? formatarCep(o.cep) : txt(o[k])])),
    ...Object.fromEntries(AVANCADO_END.map((k) => [k, txt(o[k])])),
  };
}

/** Endereco como o backend le (services/cadastro/novoCliente.js lerEndereco). */
export function enderecoDoForm(f) {
  const num = (v) => { const n = numeroDoCampo(v); return Number.isNaN(n) ? limpo(v) : n; };
  return {
    cep: soDigitos(f.cep) || null,
    logradouro: ouNull(f.logradouro), numero: ouNull(f.numero) || 'S/N', complemento: ouNull(f.complemento),
    bairro: ouNull(f.bairro), cidade: ouNull(f.cidade), uf: ouNull(f.uf)?.toUpperCase() || null,
    referencia: ouNull(f.referencia), condominio: ouNull(f.condominio),
    latitude: num(f.latitude), longitude: num(f.longitude),
  };
}

export const enderecoMudou = (form, original) => !igual(enderecoDoForm(form), enderecoDoForm(formEndereco(original)));

/** Erros do endereco, com o prefixo do campo do backend ("endereco.cep"). */
export function validarEndereco(f, prefixo) {
  const erros = {};
  if (soDigitos(f.cep).length !== 8) erros[`${prefixo}.cep`] = 'CEP com 8 dígitos.';
  if (!limpo(f.logradouro)) erros[`${prefixo}.logradouro`] = 'Informe a rua.';
  if (!limpo(f.bairro)) erros[`${prefixo}.bairro`] = 'Informe o bairro.';
  if (!limpo(f.cidade)) erros[`${prefixo}.cidade`] = 'Informe a cidade.';
  if (limpo(f.uf) && !/^[A-Za-z]{2}$/.test(limpo(f.uf))) erros[`${prefixo}.uf`] = 'UF com 2 letras.';
  const lat = numeroDoCampo(f.latitude);
  const lon = numeroDoCampo(f.longitude);
  if (Number.isNaN(lat) || (lat !== null && (lat < -90 || lat > 90))) erros[`${prefixo}.latitude`] = 'Latitude entre -90 e 90.';
  if (Number.isNaN(lon) || (lon !== null && (lon < -180 || lon > 180))) erros[`${prefixo}.longitude`] = 'Longitude entre -180 e 180.';
  return erros;
}

/** Endereco em uma linha ("Rua A, 12 ap 3 - Centro, Recife/PE"). */
export function enderecoEmLinha(e) {
  if (!e || typeof e !== 'object' || !(e.logradouro || e.cep)) return SEM_DADO;
  const rua = [e.logradouro, e.numero || 'S/N'].filter(Boolean).join(', ');
  const cidade = [e.cidade, e.uf].filter(Boolean).join('/');
  return [`${rua}${e.complemento ? ` ${e.complemento}` : ''}`, e.bairro, cidade, e.cep ? `CEP ${formatarCep(e.cep)}` : null].filter(Boolean).join(' - ');
}

/**
 * Cada subcampo do endereco como linha: `oculta` (CEP, rua...) nao aparece na
 * leitura (a linha unica ja diz), mas entra na comparacao do 409 — nenhum
 * subcampo muda sem a tela dizer. `campo` = caminho no formulario do bloco.
 */
function linhasSubEndereco(e, { chave = '', campo = '', rotulo = '' } = {}) {
  const f = formEndereco(e);
  const pre = (p, k) => (p ? `${p}.${k}` : k);
  return [...CAMPOS_END, ...AVANCADO_END].map((k) => ({
    chave: pre(chave, k), campo: pre(campo, k), rotulo: `${rotulo}${ROTULOS_END[k]}`, valor: ou(f[k]),
    ...(AVANCADO_END.includes(k) && !chave ? { avancado: true } : { oculta: true }),
  }));
}

export function linhasEndereco(e) {
  return [
    { chave: 'linha', rotulo: 'Endereço', valor: enderecoEmLinha(e), soLeitura: true },
    ...linhasSubEndereco(e),
  ];
}

// ── Contrato (cadastro: enderecos, observacao, fidelidade, tags, SMS, vendedor, midia) ──

export function formContrato(k = {}) {
  const fid = k?.fidelidade || {};
  const vend = k?.vendedor || {};
  return {
    instalacao: formEndereco(k?.endereco_instalacao),
    cobranca_diferente: Boolean(k?.endereco_cobranca),
    cobranca: formEndereco(k?.endereco_cobranca),
    observacao: txt(k?.observacao),
    midia: txt(k?.midia),
    sms_desativado: k?.sms_desativado === true,
    tags: Array.isArray(k?.tags) ? k.tags.join(', ') : '',
    fidelidade: { inicio: txt(fid.inicio), fim: txt(fid.fim), meses: txt(fid.meses), multa: txt(fid.multa) },
    vendedor: { nome: txt(vend.nome), comissao_pct: txt(vend.comissao_pct) },
  };
}

export const tagsDoTexto = (t) => [...new Set(txt(t).split(',').map((x) => x.trim()).filter(Boolean))];

function fidelidadeDoForm(f) {
  const n = (v) => { const x = numeroDoCampo(v); return Number.isNaN(x) ? limpo(v) : x; };
  const s = { inicio: ouNull(f.inicio), fim: ouNull(f.fim), meses: n(f.meses), multa: n(f.multa) };
  return Object.values(s).some((x) => x !== null) ? s : null;
}

function vendedorDoForm(f) {
  if (!limpo(f.nome)) return null;
  const c = numeroDoCampo(f.comissao_pct);
  return { nome: limpo(f.nome), comissao_pct: Number.isNaN(c) ? limpo(f.comissao_pct) : c };
}

/** Corpo do PATCH /contratos/:id: so o que mudou. */
export function corpoContrato(form, original = {}) {
  const antes = formContrato(original);
  const corpo = {};
  if (enderecoMudou(form.instalacao, original?.endereco_instalacao)) corpo.endereco_instalacao = enderecoDoForm(form.instalacao);
  if (!form.cobranca_diferente) {
    if (original?.endereco_cobranca) corpo.endereco_cobranca = null;
  } else if (!antes.cobranca_diferente || enderecoMudou(form.cobranca, original?.endereco_cobranca)) {
    corpo.endereco_cobranca = enderecoDoForm(form.cobranca);
  }
  for (const k of ['observacao', 'midia']) if (limpo(form[k]) !== limpo(antes[k])) corpo[k] = ouNull(form[k]);
  if (form.sms_desativado !== antes.sms_desativado) corpo.sms_desativado = form.sms_desativado;
  if (!igual(tagsDoTexto(form.tags), tagsDoTexto(antes.tags))) corpo.tags = tagsDoTexto(form.tags);
  if (!igual(fidelidadeDoForm(form.fidelidade), fidelidadeDoForm(antes.fidelidade))) corpo.fidelidade = fidelidadeDoForm(form.fidelidade);
  if (!igual(vendedorDoForm(form.vendedor), vendedorDoForm(antes.vendedor))) corpo.vendedor = vendedorDoForm(form.vendedor);
  return corpo;
}

export function validarContrato(form, original = {}) {
  let erros = {};
  if (enderecoMudou(form.instalacao, original?.endereco_instalacao)) erros = { ...erros, ...validarEndereco(form.instalacao, 'endereco_instalacao') };
  // Cobranca so e conferida quando vai no corpo (ligou agora ou mudou).
  if (form.cobranca_diferente && (!original?.endereco_cobranca || enderecoMudou(form.cobranca, original.endereco_cobranca))) {
    erros = { ...erros, ...validarEndereco(form.cobranca, 'endereco_cobranca') };
  }
  // So o que vai no corpo (mudou) e conferido: valor antigo torto nao trava o resto.
  const antes = formContrato(original);
  const tags = tagsDoTexto(form.tags);
  if (!igual(tags, tagsDoTexto(antes.tags)) && (tags.length > 10 || tags.some((t) => t.length > 30))) erros.tags = 'Até 10 etiquetas, cada uma com até 30 letras.';
  if (!igual(fidelidadeDoForm(form.fidelidade), fidelidadeDoForm(antes.fidelidade))) {
    const meses = numeroDoCampo(form.fidelidade.meses);
    if (meses !== null && !(Number.isInteger(meses) && meses >= 0 && meses <= 36)) erros['fidelidade.meses'] = 'Meses de 0 a 36.';
    const multa = numeroDoCampo(form.fidelidade.multa);
    if (multa !== null && !(multa >= 0 && multa <= 100000)) erros['fidelidade.multa'] = 'Multa em reais (0 ou mais).';
    const { inicio, fim } = form.fidelidade;
    if (limpo(inicio) && limpo(fim) && limpo(fim) < limpo(inicio)) erros['fidelidade.fim'] = 'O fim vem depois do início.';
  }
  if (!igual(vendedorDoForm(form.vendedor), vendedorDoForm(antes.vendedor))) {
    const com = numeroDoCampo(form.vendedor.comissao_pct);
    if (com !== null && !(com >= 0 && com <= 100)) erros['vendedor.comissao_pct'] = 'Comissão de 0 a 100%.';
    if (com !== null && !limpo(form.vendedor.nome)) erros['vendedor.nome'] = 'Informe o vendedor da comissão.';
  }
  return erros;
}

export function linhasContrato(k = {}) {
  const fid = k?.fidelidade;
  const vend = k?.vendedor;
  const textoFid = fid ? [fid.meses !== null && fid.meses !== undefined ? `${fid.meses} meses` : null,
    fid.inicio ? `de ${fmtDia(fid.inicio)}` : null, fid.fim ? `até ${fmtDia(fid.fim)}` : null,
    fid.multa !== null && fid.multa !== undefined ? `multa ${fmtCentavos(Math.round(Number(fid.multa) * 100))}` : null].filter(Boolean).join(' · ') : '';
  return [
    { chave: 'endereco_instalacao', rotulo: 'Instalação', valor: enderecoEmLinha(k?.endereco_instalacao), soLeitura: true },
    { chave: 'endereco_cobranca', rotulo: 'Cobrança', valor: k?.endereco_cobranca ? enderecoEmLinha(k.endereco_cobranca) : 'O mesmo da instalação', soLeitura: true },
    ...linhasSubEndereco(k?.endereco_instalacao, { chave: 'endereco_instalacao', campo: 'instalacao', rotulo: 'Instalação · ' }),
    { chave: 'cobranca_diferente', campo: 'cobranca_diferente', rotulo: 'Cobrança em outro endereço', valor: k?.endereco_cobranca ? 'Sim' : 'Não', oculta: true },
    ...linhasSubEndereco(k?.endereco_cobranca, { chave: 'endereco_cobranca', campo: 'cobranca', rotulo: 'Cobrança · ' }),
    { chave: 'fidelidade', rotulo: 'Fidelidade', valor: ou(textoFid), avancado: true, soLeitura: true },
    { chave: 'vendedor', rotulo: 'Vendedor', valor: vend?.nome ? `${vend.nome}${vend.comissao_pct !== null && vend.comissao_pct !== undefined ? ` · ${vend.comissao_pct}%` : ''}` : SEM_DADO, avancado: true, soLeitura: true },
    // Cada pedaco da fidelidade e do vendedor e uma linha no 409 (o resumo acima e so leitura).
    { chave: 'fidelidade.meses', campo: 'fidelidade.meses', rotulo: 'Fidelidade · meses', valor: ou(fid?.meses), oculta: true },
    { chave: 'fidelidade.inicio', campo: 'fidelidade.inicio', rotulo: 'Fidelidade · início', valor: fid?.inicio ? fmtDia(fid.inicio) : SEM_DADO, oculta: true },
    { chave: 'fidelidade.fim', campo: 'fidelidade.fim', rotulo: 'Fidelidade · fim', valor: fid?.fim ? fmtDia(fid.fim) : SEM_DADO, oculta: true },
    { chave: 'fidelidade.multa', campo: 'fidelidade.multa', rotulo: 'Fidelidade · multa', valor: ou(fid?.multa), oculta: true },
    { chave: 'vendedor.nome', campo: 'vendedor.nome', rotulo: 'Vendedor · nome', valor: ou(vend?.nome), oculta: true },
    { chave: 'vendedor.comissao_pct', campo: 'vendedor.comissao_pct', rotulo: 'Vendedor · comissão (%)', valor: ou(vend?.comissao_pct), oculta: true },
    { chave: 'tags', rotulo: 'Etiquetas', valor: Array.isArray(k?.tags) && k.tags.length ? k.tags.join(', ') : SEM_DADO, avancado: true },
    { chave: 'midia', rotulo: 'Como conheceu (mídia)', valor: ou(k?.midia), avancado: true },
    { chave: 'sms_desativado', rotulo: 'SMS', valor: k?.sms_desativado ? 'Desligado' : 'Ligado', avancado: true },
    { chave: 'observacao', rotulo: 'Observação', valor: ou(k?.observacao), avancado: true },
  ];
}

// ── Financeiro (plano, vencimento, forma: `contrato.financeiro`) ──

export const rotuloForma = (f) => FORMAS_COBRANCA.find((o) => o.valor === f)?.rotulo || (f ? String(f) : SEM_DADO);

export function formFinanceiro(k = {}) {
  return {
    vencimento_dia: k?.vencimento_dia ?? '',
    forma_cobranca: k?.forma_cobranca || '',
    plano_id: k?.plano_id !== undefined && k?.plano_id !== null ? String(k.plano_id) : '',
    // Fatia A4: o dinheiro do contrato (utils/valoresContrato.js).
    ...formDinheiro(k),
  };
}

/** O plano do formulario e outro? (plano e valor nao vao no mesmo pedido). */
export const planoMudou = (form, original = {}) => Boolean(form?.plano_id) && form.plano_id !== formFinanceiro(original).plano_id;

/** Corpo do /financeiro (simular e salvar): so o que mudou. */
export function corpoFinanceiro(form, original = {}) {
  const antes = formFinanceiro(original);
  const corpo = {};
  if (String(form.vencimento_dia) !== String(antes.vencimento_dia) && form.vencimento_dia !== '') corpo.vencimento_dia = Number(form.vencimento_dia);
  if (form.forma_cobranca !== antes.forma_cobranca && form.forma_cobranca) corpo.forma_cobranca = form.forma_cobranca;
  if (planoMudou(form, original)) corpo.plano_id = form.plano_id;
  return { ...corpo, ...corpoDinheiro(form, original) };
}

/** Erros do bloco antes de simular/salvar (o backend confere de novo). */
export const validarFinanceiro = (form, original = {}) => validarDinheiro(form, original, { planoMudou: planoMudou(form, original) });

/** Dias oferecidos: os padrao + o de hoje do contrato (o servidor confere a lista dele). */
export function opcoesVencimento(atual, padrao = [10, 20, 30]) {
  const dias = new Set(padrao);
  if (Number.isInteger(Number(atual)) && Number(atual) > 0) dias.add(Number(atual));
  return [...dias].sort((a, b) => a - b);
}

/**
 * Leitura do bloco. O valor do contrato agora tem linhas proprias (A4); sem
 * `financeiro.ver` nenhuma linha de dinheiro aparece (o backend ja manda sem valor).
 */
export function linhasFinanceiro(k = {}, { verDinheiro = true } = {}) {
  return [
    { chave: 'plano', campo: 'plano_id', rotulo: 'Plano', valor: k?.plano_nome ? String(k.plano_nome) : SEM_DADO },
    { chave: 'vencimento_dia', rotulo: 'Vencimento', valor: k?.vencimento_dia ? `dia ${k.vencimento_dia}` : SEM_DADO },
    { chave: 'forma_cobranca', rotulo: 'Forma de cobrança', valor: rotuloForma(k?.forma_cobranca) },
    ...linhasDinheiro(k, { verDinheiro }),
  ];
}

const ROTULO_MUDANCA = {
  vencimento_dia: 'Vencimento', forma_cobranca: 'Forma de cobrança', plano_nome: 'Plano', valor_centavos: 'Valor de tabela',
  valor_diferenciado_centavos: 'Valor diferenciado', ajustes: 'Descontos e acréscimos', isencao: 'Isenção',
  nao_suspende_auto: 'Não suspende automático', nao_cancela_auto: 'Não cancela automático',
};

function valorMudanca(campo, v) {
  const din = valorMudancaDinheiro(campo, v);
  if (din !== undefined) return din;
  if (v === null || v === undefined || v === '') return 'vazio';
  if (campo === 'vencimento_dia') return `dia ${v}`;
  if (campo === 'forma_cobranca') return rotuloForma(v);
  if (campo === 'valor_centavos') return fmtCentavos(v);
  return String(v);
}

/** `mudaria`/`mudou` do backend em frase: [{ rotulo, antes, depois }] (ids internos ficam de fora). */
export function linhasMudanca(lista) {
  return (Array.isArray(lista) ? lista : [])
    .filter((m) => m && ROTULO_MUDANCA[m.campo])
    .map((m) => ({ rotulo: ROTULO_MUDANCA[m.campo], antes: valorMudanca(m.campo, m.antes), depois: valorMudanca(m.campo, m.depois) }));
}

// ── Servico / Rede ──

export const CAMPOS_REDE = ['login', 'mac', 'ip_fixo', 'onu_serial'];
export const CAMPOS_CTO = ['cto', 'cto_porta'];
export const ROTULOS_SERVICO = { login: 'Login PPPoE', mac: 'MAC', ip_fixo: 'IP fixo', onu_serial: 'Serial da ONU', cto: 'CTO', cto_porta: 'Porta da CTO' };

export function formServico(s = {}) {
  return {
    login: s?.login_min || (s?.login ? String(s.login).toLowerCase() : ''),
    mac: txt(s?.mac),
    ip_fixo: txt(s?.ip_fixo),
    onu_serial: txt(s?.onu?.serial),
    cto: txt(s?.cto),
    cto_porta: txt(s?.cto_porta),
  };
}

function servicoDoForm(f) {
  const porta = numeroDoCampo(f.cto_porta);
  return {
    login: limpo(f.login).toLowerCase(),
    mac: limpo(f.mac) ? limpo(f.mac).toUpperCase().replace(/-/g, ':') : null,
    ip_fixo: ouNull(f.ip_fixo),
    onu_serial: limpo(f.onu_serial) ? limpo(f.onu_serial).toUpperCase() : null,
    cto: ouNull(f.cto),
    cto_porta: Number.isNaN(porta) ? limpo(f.cto_porta) : porta,
  };
}

/**
 * Corpo do PATCH /servicos/:id: so o que mudou e so o que a pessoa pode mudar
 * (rede = `servico.rede_editar`; CTO/porta = `cliente.editar`).
 */
export function corpoServico(form, original = {}, { podeRede = false, podeCto = false } = {}) {
  const novo = servicoDoForm(form);
  const antes = servicoDoForm(formServico(original));
  const corpo = {};
  const campos = [...(podeRede ? CAMPOS_REDE : []), ...(podeCto ? CAMPOS_CTO : [])];
  for (const k of campos) if (!igual(novo[k], antes[k])) corpo[k] = novo[k];
  if (corpo.login === '') delete corpo.login; // login nao se apaga (o backend recusa)
  return corpo;
}

/** Erros so dos campos que mudaram: cadastro antigo com valor torto segue editavel no resto. */
export function validarServico(form, { podeRede = false, podeCto = false } = {}, original = {}) {
  const erros = {};
  const v = servicoDoForm(form);
  const antes = servicoDoForm(formServico(original));
  const mudou = (k) => !igual(v[k], antes[k]);
  if (podeRede) {
    if (mudou('login') && !/^[a-z0-9][a-z0-9._-]{2,63}$/.test(v.login)) erros.login = 'Login: 3 a 64 letras minúsculas, números e . _ -';
    if (mudou('mac') && v.mac && !/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(v.mac)) erros.mac = 'MAC no formato AA:BB:CC:DD:EE:FF.';
    if (mudou('ip_fixo') && v.ip_fixo && !/^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(v.ip_fixo)) erros.ip_fixo = 'IPv4 inválido.';
    if (mudou('onu_serial') && v.onu_serial && !/^[A-Z0-9]{8,16}$/.test(v.onu_serial)) erros.onu_serial = 'Serial: 8 a 16 letras e números.';
  }
  if (podeCto && mudou('cto_porta') && v.cto_porta !== null && !(Number.isInteger(v.cto_porta) && v.cto_porta >= 1 && v.cto_porta <= 256)) erros.cto_porta = 'Porta de 1 a 256.';
  return erros;
}

export function linhasServico(s = {}) {
  const f = formServico(s);
  return [...CAMPOS_REDE, ...CAMPOS_CTO].map((k) => ({ chave: k, rotulo: ROTULOS_SERVICO[k], valor: ou(f[k]), mono: k !== 'cto' && k !== 'cto_porta' }));
}

// ── leitura x edicao (conforto: quem barra e o backend) ──

export const NOTA_SGP = 'Registro no SGP (POP do sócio): mude lá; o painel atualiza pela cópia. Anotação pode ser feita aqui.';

/**
 * O bloco abre "Editar"? { editavel, nota }. `nota` explica a leitura quando o
 * motivo e do registro (SGP, cancelado); sem permissao o botao so nao aparece.
 */
export function regraBloco(bloco, { cliente, contrato, servico, pode = () => true } = {}) {
  if (bloco === 'dados' || bloco === 'contatos' || bloco === 'endereco') {
    if (cliente && cliente.registro_editavel === false) return { editavel: false, nota: NOTA_SGP };
    // Fatia A5: cliente removido (soft delete) nao recebe edicao (o backend responde 409 cliente_removido).
    if (cliente?.removido) return { editavel: false, nota: 'Cliente removido do cadastro: só leitura.' };
    return { editavel: pode(PERM_EDITAR), nota: null };
  }
  if (contrato && contrato.autoridade_registro !== 'nosso') return { editavel: false, nota: NOTA_SGP };
  if (bloco === 'contrato') return { editavel: pode(PERM_EDITAR), nota: null };
  if (bloco === 'financeiro') {
    if (contrato?.status === 'cancelado') return { editavel: false, nota: 'Contrato cancelado: plano, vencimento e forma de cobrança não mudam mais.' };
    return { editavel: pode(PERM_FINANCEIRO), nota: null };
  }
  if (bloco === 'servico') {
    if (contrato?.status === 'cancelado' || servico?.ativo === false) return { editavel: false, nota: 'Serviço inativo (contrato cancelado ou inviável): nada a mudar.' };
    return { editavel: pode(PERM_REDE) || pode(PERM_EDITAR), nota: null };
  }
  return { editavel: false, nota: null };
}

// ── conflito de versao: o que mudou desde que a pessoa abriu ──

/** Linhas de `depois` que diferem de `antes` (mesma chave): [{ rotulo, antes, agora }]. */
export function diferencasLinhas(antes = [], depois = []) {
  const mapa = new Map(antes.filter((l) => !l.soLeitura).map((l) => [l.chave, l]));
  return depois
    .filter((l) => !l.soLeitura && mapa.has(l.chave) && mapa.get(l.chave).valor !== l.valor)
    .map((l) => ({ rotulo: l.rotulo, antes: mapa.get(l.chave).valor, agora: l.valor, campo: l.campo || l.chave }));
}

// ── 409 versao: juntar o que eu mudei com o que o outro mudou (three-way) ──

const pega = (o, caminho) => String(caminho || '').split('.').reduce((x, k) => (x === null || x === undefined ? undefined : x[k]), o);
const objSimples = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const ehEndereco = (v) => objSimples(v) && ('cep' in v || 'logradouro' in v);
const NUMERICOS = new Set(['meses', 'multa', 'comissao_pct', 'latitude', 'longitude', 'cto_porta', 'vencimento_dia']);

/**
 * Valor de uma folha do formulario como o corpo do backend o veria (os mesmos
 * normalizadores do corpo): " Ana " = "Ana", "50000-000" = "50000000", tags com
 * espaco = tags sem. Endereco inteiro vira o `enderecoDoForm`.
 */
export function normFolha(caminho, v) {
  if (ehEndereco(v)) return enderecoDoForm(v);
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean' || typeof v === 'number') return v;
  if (Array.isArray(v) || objSimples(v)) return JSON.stringify(v);
  const k = String(caminho || '').split('.').pop();
  const t = limpo(v);
  if (['cep', 'cpfcnpj', 'responsavel_cpf'].includes(k)) return normalizarCNPJ(t);
  if (k === 'uf' || k === 'onu_serial') return t.toUpperCase();
  if (k === 'mac') return t.toUpperCase().replace(/-/g, ':');
  if (k === 'login') return t.toLowerCase();
  if (k === 'tags') return tagsDoTexto(t).join(',');
  if (k === 'numero') return t || 'S/N';
  if (NUMERICOS.has(k)) { const n = numeroDoCampo(t); return Number.isNaN(n) ? t : n; }
  return t;
}
const folhaIgual = (caminho, a, b) => igual(normFolha(caminho, a), normFolha(caminho, b));

/**
 * Formulario juntado (409 versao, three-way), folha a folha: o que EU mudei
 * (meu != visto, comparado normalizado) fica o meu; o resto vem do registro de
 * agora. Lista e valor solto sao uma folha so. Caminho em `atomicos` (cada
 * endereco) tambem: os dois mudaram = fica o MEU inteiro, nunca um endereco
 * misturado. Assim o Salvar seguinte manda so o que eu mudei.
 */
export function mesclarForm(meu, visto, atual, { atomicos = [] } = {}, caminho = '') {
  const atomico = atomicos.includes(caminho);
  if (atomico || !objSimples(meu) || !objSimples(visto) || !objSimples(atual)) return folhaIgual(caminho, meu, visto) ? atual : meu;
  const saida = {};
  for (const k of new Set([...Object.keys(atual), ...Object.keys(meu)])) {
    saida[k] = mesclarForm(meu[k], visto[k], atual[k], { atomicos }, caminho ? `${caminho}.${k}` : k);
  }
  return saida;
}

/** A mudanca do outro (linha com `campo`) ficou no formulario juntado? */
export const mudancaMantida = (formJuntado, formAtual, campo) => folhaIgual(campo, pega(formJuntado, campo), pega(formAtual, campo));

/** Marca padrao de cada mudanca do outro: 'mantido' | 'seu'. */
export const marcarDiferenca = (d, form, formAtual) => (mudancaMantida(form, formAtual, d.campo) ? 'mantido' : 'seu');

/** Juncao padrao: { form, aviso }. */
export const mesclarPadrao = (meu, visto, atual) => ({ form: mesclarForm(meu, visto, atual), aviso: null });

/** Endereco do cliente: o endereco inteiro e uma folha so. */
export const mesclarEndereco = (meu, visto, atual) => ({ form: mesclarForm(meu, visto, atual, { atomicos: [''] }), aviso: null });

/**
 * Contrato: cada endereco e uma folha so, e o interruptor da cobranca tem dois casos:
 *   A) o outro DESLIGOU a cobranca enquanto eu editava o endereco dela: o meu
 *      volta ligado e a tela avisa (desligar e decisao, nao efeito colateral);
 *   B) EU desliguei enquanto o outro mudava o endereco dela: fica desligado e as
 *      mudancas dele aparecem como "sera removido".
 */
export function mesclarContrato(meu, visto, atual) {
  const form = mesclarForm(meu, visto, atual, { atomicos: ['instalacao', 'cobranca'] });
  const editeiCobranca = !folhaIgual('cobranca', meu.cobranca, visto.cobranca);
  if (visto.cobranca_diferente && !atual.cobranca_diferente && meu.cobranca_diferente && editeiCobranca) {
    return {
      form: { ...form, cobranca_diferente: true, cobranca: meu.cobranca },
      aviso: 'A outra pessoa tirou o endereço de cobrança, mas você estava editando ele: deixei ligado com o seu. Confira antes de salvar; desligue se for para tirar.',
    };
  }
  if (visto.cobranca_diferente && !meu.cobranca_diferente && atual.cobranca_diferente && !folhaIgual('cobranca', atual.cobranca, visto.cobranca)) {
    return { form, aviso: 'Você desligou o endereço de cobrança e a outra pessoa tinha mudado ele: ao salvar, ele será removido.' };
  }
  return { form, aviso: null };
}

/** No contrato, linha da cobranca com o interruptor desligado = "sera removido". */
export const marcarContrato = (d, form, formAtual) => (
  String(d.campo).startsWith('cobranca.') && !form.cobranca_diferente ? 'removido' : marcarDiferenca(d, form, formAtual)
);

// ── erros da escrita ──

const ERROS = {
  sem_mudanca: 'Nada mudou: os valores já são estes.',
  registro_do_sgp: 'Este registro é de um POP que ainda trabalha no SGP: mude lá. Anotação pode ser feita aqui.',
  contrato_cancelado: 'Contrato cancelado: plano, vencimento e forma de cobrança não mudam mais.',
  servico_inativo: 'Serviço inativo (contrato cancelado ou inviável): nada a mudar.',
  documento_requer_acesso_total: 'Trocar CPF/CNPJ é só para dono ou administrador.',
  tipo_documento: 'O tipo (física/jurídica) e o documento não combinam: mude os dois juntos.',
  sem_contato_cobranca: 'Este cliente está na lista de cobrança: marque ao menos um telefone com o aviso "Cobrança".',
  documento_alfanumerico_efi_nao_confirmado: 'CNPJ com letras: a Efí ainda não confirmou que aceita. O carnê deste cliente fica para depois.',
  cadastro_desligado: 'O cadastro próprio está desligado no servidor.',
  contrato_de_outro_cliente: 'O contrato escolhido não é deste cliente.',
  // Fatia A4: dinheiro do contrato.
  cobranca_em_revisao: 'A ligação deste contrato com a lista de cobrança está em revisão (ou o registro segue outro contrato): resolva em "Pendências do cadastro" antes de dar isenção total.',
  plano_e_valor: 'Troque o plano e o valor em pedidos separados: o plano novo já traz o preço dele.',
};

const fmtTelefone = (t) => formatarCelular(t);

/**
 * Erro do PATCH/POST -> o que a tela faz:
 *   versao     409: alguem mudou; `atual` = o registro de agora
 *   telefones  409: confirmar a saida desses telefones da lista de cobranca
 *   ciclo      409: confirmar a troca do ciclo da cobranca
 *   chave      409: a chave ja salvou OUTROS dados (a resposta se perdeu)
 *   duplicado  409: CPF/CNPJ de outro cadastro
 *   campos     400: erro por campo { campo: frase }
 *   rede       sem resposta: tocar de novo manda o MESMO pedido
 *   erro       o resto, com frase
 */
export function lerErroEdicao(err) {
  const c = err?.corpo && typeof err.corpo === 'object' ? err.corpo : {};
  const codigo = c.codigo;
  const s = err?.status;
  if (!s) return { tipo: 'rede', texto: 'Sem resposta do servidor. Tocar em Salvar de novo manda o mesmo pedido: nada sai em dobro.' };
  if (s === 409 && codigo === 'versao') return { tipo: 'versao', atual: c.atual && typeof c.atual === 'object' ? c.atual : null };
  if (s === 409 && codigo === 'confirmar_remocao_telefones') {
    const telefones = Array.isArray(c.telefones) ? c.telefones.map(String) : [];
    return { tipo: 'telefones', telefones, texto: `Vão sair da lista de cobrança: ${telefones.map(fmtTelefone).join(', ')}.` };
  }
  if (s === 409 && codigo === 'confirmar_mudanca_ciclo') return { tipo: 'ciclo', ciclo: c.ciclo || null, statusAtual: c.status_atual || null, statusNovo: c.status_novo || null };
  // Fatia A4: isencao que cobre mes ja vencido pede `confirmar_retroativo: true`.
  if (s === 409 && codigo === 'confirmar_isencao_mes_vencido') {
    const meses = Array.isArray(c.meses) ? c.meses.map(String) : [];
    return { tipo: 'retroativo', meses, texto: `A isenção cobre mês já vencido: ${textoMeses(meses) || 'mês anterior'}.` };
  }
  if (s === 409 && codigo === 'cobranca_em_revisao') return { tipo: 'erro', codigo, texto: ERROS.cobranca_em_revisao, link: LINK_PENDENCIAS };
  if (s === 409 && codigo === 'chave_reusada') {
    return { tipo: 'chave', texto: 'Este salvamento já tinha chegado ao servidor com outros dados (a resposta se perdeu). Recarreguei o registro: confira e salve de novo se faltar algo.' };
  }
  if (codigo === 'documento_duplicado') {
    const existentes = Array.isArray(c.existentes) ? c.existentes : [];
    const nomes = existentes.map((e) => e?.nome).filter(Boolean);
    const ocultos = Number(c.ocultos) || 0;
    return {
      tipo: 'duplicado', existentes,
      texto: `Já existe cadastro com este CPF/CNPJ${nomes.length ? `: ${nomes.join(', ')}` : ''}${ocultos ? ` (${ocultos} em POP fora do seu acesso)` : ''}.`,
    };
  }
  if (s === 409 && codigo === 'login_em_uso') {
    return { tipo: 'campos', erros: { login: c.login ? `O login ${c.login} já está em uso.` : 'Este login já está em uso.' }, texto: 'Login já em uso.' };
  }
  if (s === 400 && Array.isArray(c.erros) && c.erros.length) {
    const erros = {};
    for (const e of c.erros) if (e?.campo && !erros[e.campo]) erros[e.campo] = String(e.mensagem || 'inválido');
    return { tipo: 'campos', erros, texto: `Falta corrigir ${c.erros.length === 1 ? '1 campo' : `${c.erros.length} campos`}.` };
  }
  if (codigo && ERROS[codigo]) return { tipo: 'erro', codigo, texto: ERROS[codigo] };
  if (s === 403) return { tipo: 'erro', texto: c.erro || 'Esta mudança não está no seu acesso.' };
  if (s === 404) return { tipo: 'erro', texto: 'O servidor não achou este registro.' };
  return { tipo: 'erro', texto: c.erro || err?.message || 'Não consegui salvar.' };
}

// ── o que a escrita fez (ou faria, na previa) ──

const comPonto = (t) => (/[.!?…]$/.test(t) ? t : `${t}.`);
/** "Mude no SGP: No contrato 9 do SGP: dia 10." -> "No contrato 9 do SGP: dia 10." */
const semPrefixo = (t) => String(t || '').replace(/^Mude no SGP:\s*/i, '').trim();

const ROTULO_CAMPO_COB = {
  nome: 'nome', nome_normalizado: null, cpf: 'CPF/CNPJ', telefones: 'telefones', endereco: 'endereço', numero: null,
  plano: 'plano', plano_id: null, valor_centavos: 'valor', forma_pagamento: 'forma de cobrança', dia_vencimento: 'dia de vencimento',
  status: 'status do ciclo', senha: 'login',
};
const camposCob = (lista) => [...new Set((Array.isArray(lista) ? lista : []).map((k) => (k in ROTULO_CAMPO_COB ? ROTULO_CAMPO_COB[k] : k)).filter(Boolean))];

const PULADO = {
  ligacao_cobranca_em_revisao: { tom: 'alerta', texto: 'A ligação com a lista de cobrança está em revisão: a lista não foi mexida. Resolva em "Pendências do cadastro".', link: LINK_PENDENCIAS, rotuloLink: 'Abrir Pendências' },
  cobranca_de_outro_contrato: { tom: 'info', texto: 'O registro da lista de cobrança segue outro contrato: não mexi nele.' },
  registro_nao_existe: { tom: 'alerta', texto: 'O contrato aponta para um registro da lista de cobrança que não existe mais: a lista não foi mexida.' },
};

function avisosCobranca(cob, previa) {
  if (!cob || typeof cob !== 'object') return [];
  const saida = [];
  const pulados = Array.isArray(cob.pulados) ? cob.pulados.map((p) => p?.pulado) : (cob.pulado ? [cob.pulado] : []);
  for (const p of [...new Set(pulados)]) saida.push(PULADO[p] || { tom: 'alerta', texto: `A lista de cobrança não foi mexida (${p}).` });
  const campos = camposCob(cob.campos);
  if (campos.length) saida.push({ tom: 'info', texto: `Lista de cobrança ${previa ? 'vai receber' : 'atualizada'}: ${campos.join(', ')}.` });
  if (cob.telefones && typeof cob.telefones === 'object') {
    const removidos = [...new Set(Object.values(cob.telefones).flatMap((t) => (Array.isArray(t?.removidos) ? t.removidos : [])))];
    const mantidos = [...new Set(Object.values(cob.telefones).flatMap((t) => (Array.isArray(t?.mantidos) ? t.mantidos : [])))];
    if (removidos.length) saida.push({ tom: 'info', texto: `Saíram da lista de cobrança: ${removidos.map(fmtTelefone).join(', ')}.` });
    if (mantidos.length) saida.push({ tom: 'info', texto: `Ficaram na lista de cobrança (não vieram deste cadastro): ${mantidos.map(fmtTelefone).join(', ')}.` });
  }
  if (Array.isArray(cob.ao_concluir_item) && cob.ao_concluir_item.length) {
    saida.push({ tom: 'info', texto: 'A lista de cobrança recebe o login novo quando a tarefa do SGP for concluída (antes disso o SGP não conhece esse login).' });
  }
  return saida;
}

function avisosSgp(lista, previa) {
  return (Array.isArray(lista) ? lista : []).map((x) => {
    if (x?.estado === 'item_login_atualizado') {
      return { tom: 'info', texto: 'O contrato ainda espera ser criado no SGP: a tarefa em "Aplicar no SGP" foi atualizada com a mudança.', link: LINK_APLICAR, rotuloLink: 'Abrir Aplicar no SGP' };
    }
    if (x?.estado === 'sgp_nao_conhece') return { tom: 'info', texto: 'O SGP não conhece este contrato: nada a aplicar lá.' };
    const desc = semPrefixo(x?.mensagem);
    return {
      tom: 'alerta',
      texto: `${previa ? 'Vai virar tarefa' : 'Ficou como tarefa'} em "Aplicar no SGP"${desc ? `: ${comPonto(desc)}` : '.'}`,
      link: previa ? null : LINK_APLICAR, rotuloLink: 'Abrir Aplicar no SGP',
    };
  });
}

function avisoRede(rede) {
  if (!rede || typeof rede !== 'object') return null;
  if (rede.estado === 'aplicar_no_sgp') return { tom: 'alerta', texto: 'A rede deste serviço ainda é do SGP: a conexão só muda quando aplicarem lá.' };
  if (rede.estado === 'radius_pendente') return { tom: 'info', texto: 'A rede deste contrato é nossa, mas o RADIUS próprio ainda não existe: a conexão não mudou.' };
  if (rede.estado === 'sgp') return { tom: 'info', texto: 'A velocidade segue a do SGP até o plano ser trocado lá.' };
  return rede.mensagem ? { tom: 'info', texto: String(rede.mensagem) } : null;
}

const COMPETENCIAS = /\d{4}-(0[1-9]|1[0-2])/g;

const AVISO_CODIGO = {
  plano_aguarda_carne: () => ({ tom: 'alerta', texto: 'Plano e valor na lista de cobrança continuam os antigos até o carnê Efí ser substituído.' }),
  dia_aguarda_carne: () => ({ tom: 'alerta', texto: 'O dia na lista de cobrança continua o antigo até o carnê Efí ser substituído.' }),
  ciclo_mudou: (resto) => ({ tom: 'info', texto: `Ciclo da cobrança: ${resto.replace(/->/g, '→')}` }),
  // Fatia A4: dinheiro do contrato.
  valor_aguarda_carne: () => ({ tom: 'alerta', texto: 'O valor na lista de cobrança continua o antigo até o carnê Efí ser substituído.' }),
  carne_valor_unico: () => ({ tom: 'alerta', texto: 'O carnê Efí tem valor único e continua com o valor antigo, e a lista de cobrança também. Veja o valor de cada mês e decida à mão.' }),
  isencao_total_marcada: (resto, previa) => ({
    tom: 'info',
    texto: `${previa ? 'Vão ficar' : 'Ficaram'} isentos na lista de cobrança (o bot não cobra): ${textoMeses(resto.match(COMPETENCIAS) || [])}.`,
  }),
  isencao_sem_lista: (resto) => (/nao existe/.test(resto)
    ? { tom: 'alerta', texto: 'O registro da lista de cobrança ligado a este contrato não existe mais: nenhum mês foi marcado como isento. Confira a ligação.' }
    : { tom: 'info', texto: 'O contrato não é cobrado pela lista do painel: não há mês a marcar como isento.' }),
  isencao_pelo_dia_da_lista: () => ({ tom: 'info', texto: 'Os meses isentos seguem o dia de vencimento da lista de cobrança (o dia novo ainda espera a substituição do carnê).' }),
  excecoes_so_dado: () => ({ tom: 'info', texto: 'As exceções ficam guardadas para o bloqueio automático nosso; hoje quem suspende sozinho é o SGP.' }),
  valor_diferenciado_mantido: () => ({ tom: 'info', texto: 'O contrato tem valor diferenciado: ele continua valendo no plano novo (mude-o em outro pedido, se for o caso).' }),
};

/**
 * Resposta do PATCH (ou do /financeiro/simular, com `previa`) -> avisos
 * [{ tom: info|alerta|erro, texto, link?, rotuloLink? }]. Nunca verde: verde e
 * dinheiro que entrou (DESIGN.md). A oferta do carne vira botao na tela, aqui so a frase.
 */
export function avisosDaEdicao(r, { previa = false } = {}) {
  if (!r || typeof r !== 'object') return [];
  const avisos = [];
  if (r.repetido) avisos.push({ tom: 'info', texto: 'Este salvamento já tinha chegado ao servidor: nada foi feito em dobro.' });
  avisos.push(...avisosCobranca(r.cobranca, previa));
  avisos.push(...avisosSgp(r.aplicar_no_sgp, previa));
  const rede = avisoRede(r.rede);
  if (rede) avisos.push(rede);
  for (const a of Array.isArray(r.avisos) ? r.avisos : []) {
    const [codigo, ...resto] = String(a).split(':');
    const f = AVISO_CODIGO[codigo.trim()];
    avisos.push(f ? f(resto.join(':').trim(), previa) : { tom: 'info', texto: String(a) });
  }
  if (r.carne?.oferta === 'substituir_carne') {
    avisos.push({ tom: 'alerta', texto: 'Este cliente tem carnê Efí ativo: substitua o carnê (o novo é gerado primeiro, as parcelas futuras do antigo são canceladas depois).' });
  }
  if (r.carne?.oferta === 'revisar_carne_manual') {
    avisos.push({ tom: 'alerta', texto: 'O valor deste contrato muda de um mês para outro e o carnê Efí tem valor único: nada foi substituído. Decida à mão (substituir com um valor, ou conceder na baixa).' });
  }
  const isentos = r.isencao_total;
  if (isentos && typeof isentos === 'object') {
    const puladas = Array.isArray(isentos.puladas) ? isentos.puladas.map((p) => p?.competencia).filter(Boolean) : [];
    if (puladas.length) avisos.push({ tom: 'info', texto: `Meses já pagos (ou isentos por outro motivo) ficam como estão: ${textoMeses(puladas)}.` });
    if (Array.isArray(isentos.removidas) && isentos.removidas.length) avisos.push({ tom: 'info', texto: `Deixam de ser isentos na lista de cobrança: ${textoMeses(isentos.removidas)}.` });
    if (isentos.carne?.oferta === 'cancelar_parcelas_isentas') {
      avisos.push({ tom: 'alerta', texto: 'O cliente tem carnê Efí ativo: os boletos dos meses isentos continuam valendo até alguém cancelar. Nada foi cancelado.' });
    }
  }
  if (r.cancelar_parcelas?.oferta === 'cancelar_parcelas_futuras') {
    avisos.push({ tom: 'alerta', texto: 'O cliente ainda tem carnê Efí ativo: os boletos futuros continuam valendo até alguém cancelar. Nada foi cancelado.' });
  }
  return avisos;
}

const daOferta = (corpo, o, carneId) => ({
  carneId: String(carneId), clienteId: corpo.cliente_id ? String(corpo.cliente_id) : null,
  motivo: corpo.motivo || o.motivo || 'troca_plano', planoId: corpo.plano_id ? String(corpo.plano_id) : '',
  dia: corpo.dia_vencimento !== undefined ? String(corpo.dia_vencimento) : '', parcelas: Number(corpo.parcelas) || 12,
  valorCentavos: Number.isInteger(corpo.valor_centavos) ? corpo.valor_centavos : null,
});

/**
 * Carnes da oferta de substituicao: [{ carneId, parcelas, motivo, planoId, dia, valorCentavos, manual }].
 * `manual` (A4, `revisar_carne_manual`): o valor varia mes a mes; a pessoa escolhe o valor no modal.
 */
export function carnesDaOferta(r) {
  const o = r?.carne;
  if (!o || !Array.isArray(o.carnes)) return [];
  if (o.oferta === 'substituir_carne') {
    return o.carnes.filter((k) => k?.carne_id).map((k) => ({ ...daOferta(k.simular?.corpo || {}, o, k.carne_id), manual: false }));
  }
  if (o.oferta === 'revisar_carne_manual') {
    const sims = Array.isArray(o.simular) ? o.simular : [];
    return o.carnes.filter(Boolean).map((id) => {
      const corpo = sims.find((s) => String(s?.carne_id) === String(id))?.corpo || {};
      return { ...daOferta(corpo, o, id), manual: true };
    });
  }
  return [];
}

/**
 * Cliente da lista de cobranca da oferta "cancelar parcelas futuras" (id), ou null.
 * A4: com valor que varia e o valor novo ZERO, a oferta manual tambem traz o cancelar.
 */
export function clienteCancelarParcelas(r) {
  const manualZero = r?.carne?.oferta === 'revisar_carne_manual' && r?.valores?.depois?.efetivo_centavos === 0;
  const o = r?.cancelar_parcelas?.oferta === 'cancelar_parcelas_futuras' ? r.cancelar_parcelas : (manualZero ? r.carne.cancelar_parcelas : null);
  if (!o) return null;
  const m = /\/api\/efi\/cliente\/([^/]+)\/cancelar-parcelas/.exec(String(o.cancelar?.rota || o.simular?.rota || ''));
  return m ? decodeURIComponent(m[1]) : (r?.cobranca?.cliente_id ? String(r.cobranca.cliente_id) : null);
}

// ── anotacoes ──

export const TIPOS_ANOTACAO = [
  { valor: 'geral', rotulo: 'Geral' },
  { valor: 'cadastro', rotulo: 'Cadastro' },
  { valor: 'contrato', rotulo: 'Contrato' },
  { valor: 'financeiro', rotulo: 'Financeiro' },
  { valor: 'ocorrencia', rotulo: 'Ocorrência' },
];
export const rotuloTipoAnotacao = (t) => TIPOS_ANOTACAO.find((o) => o.valor === t)?.rotulo || 'Geral';

export const formAnotacao = () => ({ texto: '', tipo: 'geral', doContrato: false, alerta: false, alertaFim: '' });

export function validarAnotacao(f) {
  const t = limpo(f?.texto);
  if (t.length < 3) return { texto: 'Escreva pelo menos 3 letras.' };
  if (t.length > 1000) return { texto: 'Até 1000 letras.' };
  return {};
}

/** Corpo do POST /anotacoes (sem a chave). */
export function corpoAnotacao(f, { contratoId = null } = {}) {
  const corpo = { texto: limpo(f.texto), tipo: f.tipo || 'geral' };
  if (f.doContrato && contratoId) corpo.contrato_id = String(contratoId);
  if (f.alerta) corpo.alerta = limpo(f.alertaFim) ? { fim: limpo(f.alertaFim) } : true;
  return corpo;
}

/** Quando o alerta vale, em frase ("Alerta até 12/12/2026" / "Alerta sem data para acabar"). */
export function textoAlerta(alerta) {
  if (!alerta) return '';
  if (alerta.fim) return `Alerta até ${fmtDia(alerta.fim)}`;
  return 'Alerta sem data para acabar';
}

export const autoriaAnotacao = (a) => [a?.usuario_nome, a?.criado_em ? fmtQuando(a.criado_em) : null].filter(Boolean).join(' · ');
