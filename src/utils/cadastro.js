// src/utils/cadastro.js — logica pura do cadastro proprio (fatia A1).
//
// Contrato do backend: jme-back `routes/cadastro.js` + `services/cadastro/*`
// (plano `.specs/planos/cliente-e-contrato.md`). O painel so desenha: quem
// decide transicao, motivo, trava de versao e permissao e o backend. Aqui fica
// o que a tela precisa para nao mentir: qual botao aparece, o que cada aviso
// da resposta quer dizer, e quando o bloco inteiro some (backend antigo, ou
// `CADASTRO_PROPRIO_ENABLED` desligado = 503).
//
// Nada daqui inventa regra: a lista de status, as transicoes e os motivos vem
// do backend (`/estado`, `transicoes_possiveis`, `/motivos`). Os rotulos com
// acento sao so traducao do id para gente ler.
import { classeStatus } from './clientes';
import { fmtQuando } from './acesso';
import { fmtCentavos, fmtCompetencia } from './efi';

export const SEM_DADO = '—';

// ── disponibilidade ──

/**
 * O erro diz que o cadastro proprio nao esta ao alcance desta pessoa?
 * 503 = flag desligada; 404 = backend antigo (rota nao existe) ou contrato
 * fora do nosso cadastro; 403 em LEITURA = fora do acesso. Nesses casos o
 * pedaco da tela some, sem aviso de erro.
 */
export function cadastroIndisponivel(err) {
  const s = err?.status;
  return s === 503 || s === 404 || s === 403;
}

// ── status ──

const ROTULO_STATUS = {
  ativo: 'Ativo',
  suspenso: 'Suspenso',
  cancelado: 'Cancelado',
  reduzido: 'Reduzido',
  inativo: 'Inativo',
  inviavel: 'Inviável',
  novo: 'Novo',
};

export function rotuloStatus(status) {
  if (status === null || status === undefined || status === '') return 'Sem status';
  return ROTULO_STATUS[status] || String(status);
}

/** Badge do status do NOSSO contrato: mesma escala de cor da lista de clientes. */
export function badgeCadastro(status) {
  return { classe: classeStatus(status), rotulo: rotuloStatus(status) };
}

/** Classe da faixa de 3px (historico): a cor do status de destino. */
export function faixaCadastro(status) {
  return classeStatus(status).replace('badge-st-', 'cli-st--');
}

// ── autoridades (decisao 1 do dono) ──

export function textoRegistro(autoridade) {
  return autoridade === 'nosso' ? 'registro nosso' : 'registro no SGP';
}

/**
 * Frase da autoridade de rede: o que acontece com a CONEXAO quando o status muda.
 * `ponte` = PONTE_SGP_STATUS ligada (do /estado); null = nao sabemos.
 */
export function notaRede(autoridadeRede, ponte) {
  if (autoridadeRede === 'nosso') {
    return 'A conexão deste contrato é nossa, mas o RADIUS próprio ainda não existe: mudar o status aqui não mexe na conexão.';
  }
  if (ponte === true) return 'A conexão ainda é do SGP: suspender, reativar e cancelar vão ao SGP pela ponte, que confere depois.';
  if (ponte === false) return 'A conexão ainda é do SGP e a ponte está desligada: a mudança vira tarefa em "Aplicar no SGP".';
  return 'A conexão ainda é do SGP.';
}

// ── acoes do contrato ──

const MODO_TEXTO = { manual: 'pelo painel', divergencia: 'aceito do SGP', importacao: 'da cópia do SGP', sgp: 'da cópia do SGP' };
export const textoModo = (modo) => (modo ? (MODO_TEXTO[modo] || String(modo)) : '');

export const PERM_STATUS = 'cliente.status';
export const PERM_CANCELAR = 'contrato.cancelar';
export const PERM_DESAUTORIZAR_ONU = 'rede.desautorizar_onu';

/** Efeitos do cancelamento que ainda faltam: { efi, onu, recolhimento, algum }. */
export function pendentesDoContrato(contrato) {
  const e = contrato?.efeitos_cancelamento;
  const p = {
    efi: e?.efi_pendente === true,
    onu: e?.onu_pendente === true,
    recolhimento: e?.recolhimento_pendente === true,
  };
  return { ...p, algum: p.efi || p.onu || p.recolhimento };
}

const ROTULO_PENDENTE = {
  efi: 'cancelar as parcelas futuras na Efí',
  onu: 'remover a ONU da OLT',
  recolhimento: 'abrir o recolhimento do equipamento',
};

/** "cancelar as parcelas…, remover a ONU…" (o que ainda falta, em frase). */
export function textoPendentes(p) {
  const itens = ['efi', 'onu', 'recolhimento'].filter((k) => p?.[k]).map((k) => ROTULO_PENDENTE[k]);
  return itens.join(', ');
}

/**
 * Botoes do contrato. `pode(perm)` e a funcao do AuthContext (fora dele, tudo).
 * `estado` = resposta do /api/cadastro/estado (ou null, se nao chegou).
 *
 * Regras (espelham `aplicarStatus` do backend, so para nao desenhar botao que
 * vai dar 409 certo):
 *   - o destino tem que estar em `transicoes_possiveis` (o backend manda);
 *   - contrato de POP do socio (registro no SGP) so muda pelo painel com a
 *     ponte ligada e destino na lista da ponte; senao, a frase diz para mudar
 *     no SGP;
 *   - cancelado com efeito pendente ganha "Concluir efeitos pendentes".
 *
 * Devolve { botoes: [{ id, para, rotulo, tom }], nota }.
 */
export function acoesDoContrato(contrato, { pode = () => true, estado = null } = {}) {
  if (!contrato || typeof contrato !== 'object') return { botoes: [], nota: null };
  const botoes = [];
  const status = contrato.status ?? null;

  if (status === 'cancelado') {
    if (pendentesDoContrato(contrato).algum && pode(PERM_CANCELAR)) {
      botoes.push({ id: 'pendentes', para: 'cancelado', rotulo: 'Concluir efeitos pendentes', tom: 'definitivo' });
    }
    return { botoes, nota: null };
  }

  let possiveis = Array.isArray(contrato.transicoes_possiveis) ? contrato.transicoes_possiveis : null;
  if (!possiveis) possiveis = Array.isArray(estado?.transicoes?.[status]) ? estado.transicoes[status] : [];

  let nota = null;
  let permitido = (para) => possiveis.includes(para);
  if (contrato.autoridade_registro !== 'nosso') {
    const ponte = estado?.ponte_sgp_status === true;
    const daPonte = Array.isArray(estado?.ponte_status) ? estado.ponte_status : [];
    if (!ponte) {
      permitido = () => false;
      nota = 'Este contrato é de um POP que ainda trabalha no SGP: mude o status lá; o painel atualiza pela cópia.';
    } else {
      const antes = permitido;
      permitido = (para) => antes(para) && daPonte.includes(para);
    }
  }

  if (permitido('suspenso') && pode(PERM_STATUS)) {
    botoes.push({ id: 'suspender', para: 'suspenso', rotulo: 'Suspender', tom: 'reversivel' });
  }
  if (permitido('ativo') && pode(PERM_STATUS)) {
    botoes.push({ id: 'reativar', para: 'ativo', rotulo: status === 'novo' ? 'Ativar' : 'Reativar', tom: 'reversivel' });
  }
  if (permitido('cancelado') && pode(PERM_CANCELAR)) {
    botoes.push({ id: 'cancelar', para: 'cancelado', rotulo: 'Cancelar contrato', tom: 'definitivo' });
  }
  if (status === null && contrato.status_desconhecido) {
    nota = `O SGP mandou o status "${contrato.status_sgp_texto || '?'}", que o painel não reconhece: nenhuma mudança sai daqui.`;
  }
  return { botoes, nota };
}

// ── motivos ──

/** Motivos que servem para `para`: ativos, e com `para` vazio (qualquer) ou contendo o destino. */
export function motivosPara(motivos, para) {
  const lista = Array.isArray(motivos) ? motivos : [];
  return lista.filter((m) => m && m.id && m.ativo !== false
    && (!Array.isArray(m.para) || m.para.length === 0 || m.para.includes(para)));
}

// ── cancelamento ──

/** A confirmacao digitada bate com o numero do contrato? (o backend confere de novo) */
export function confirmacaoBate(digitado, contratoId) {
  const d = String(digitado ?? '').trim();
  return d.length > 0 && d === String(contratoId ?? '').trim();
}

/** Corpo do POST /cancelar. Ja cancelado (concluir pendentes) manda so a confirmacao. */
export function corpoCancelar({ contratoId, motivoId, observacao, versao, opcoes = {}, soPendentes = false }) {
  const corpo = { confirmacao: String(contratoId ?? '').trim() };
  if (soPendentes) return corpo;
  corpo.motivo_id = motivoId;
  corpo.versao = versao;
  const obs = String(observacao || '').trim();
  if (obs) corpo.observacao = obs.slice(0, 500);
  corpo.cancelar_parcelas_efi = Boolean(opcoes.efi);
  corpo.remover_onu = Boolean(opcoes.onu);
  corpo.abrir_recolhimento = Boolean(opcoes.recolhimento);
  return corpo;
}

/** Corpo do POST /status. */
export function corpoStatus({ para, motivoId, observacao, versao }) {
  const corpo = { para, motivo_id: motivoId, versao };
  const obs = String(observacao || '').trim();
  if (obs) corpo.observacao = obs.slice(0, 500);
  return corpo;
}

// ── erros ──

const ERROS = {
  versao: 'Alguém mudou este contrato agora. Recarreguei: confira e tente de novo.',
  sem_mudanca: 'Nada mudou: o contrato já está assim.',
  transicao_invalida: 'Essa mudança de status não é possível a partir do status atual.',
  registro_do_sgp: 'Este contrato é de um POP que ainda trabalha no SGP: mude o status lá.',
  motivo_invalido: 'Escolha um motivo que sirva para esta mudança.',
  confirmacao: 'Digite o número do contrato para confirmar.',
  use_cancelar: 'Cancelar tem o fluxo próprio (com prévia).',
  ligacao_cobranca_em_revisao: 'A ligação deste contrato com a lista de cobrança está em revisão: não dá para cancelar parcelas Efí agora. Desmarque as parcelas ou resolva a ligação em "Pendências do cadastro".',
  efi_pendente: 'Há cancelamento de parcelas Efí pendente neste contrato: conclua os efeitos pendentes antes.',
  fora_da_copia: 'O contrato não está na cópia do SGP.',
  status_desconhecido: 'O status que o SGP mostra não é reconhecido: não dá para aceitar.',
  ja_concluida: 'Este item já foi concluído.',
  ja_concluido: 'Este recolhimento já foi concluído.',
  recolhimento_com_os: 'Este recolhimento tem OS de retirada em aberto: conclua pela OS (ou cancele a OS antes).',
  cadastro_desligado: 'O cadastro próprio está desligado no servidor.',
  usar_cancelamento: 'O SGP mostra este contrato cancelado: cancelar aqui é pelo fluxo de cancelamento (com prévia e número digitado), não aceitando a divergência.',
  valor_mudou: 'O valor do SGP mudou desde que a lista foi lida. Recarreguei: confira o valor novo antes de aceitar.',
};

export function textoErroCadastro(err) {
  const c = err?.corpo?.codigo;
  if (c && ERROS[c]) return ERROS[c];
  if (err?.status === 404) return 'O servidor não encontrou este contrato ou item.';
  return err?.message || 'Não consegui enviar.';
}

/** 409 que pede para reler o contrato antes de tentar de novo. */
export function pedeRecarregar(err) {
  return err?.status === 409 && ['versao', 'sem_mudanca', 'transicao_invalida'].includes(err?.corpo?.codigo);
}

// ── o que a resposta da escrita quer dizer ──

const LINK_APLICAR = '/painel/cadastro?aba=aplicar';
const LINK_RECOLHER = '/painel/cadastro?aba=recolhimentos';

// Frase do backend termina sem ponto ("... (ponte desligada)"): fecha antes de emendar.
const comPonto = (t) => (/[.!?…]$/.test(t) ? t : `${t}.`);

function avisoRede(rede) {
  if (!rede || typeof rede !== 'object') return null;
  const msg = typeof rede.mensagem === 'string' ? rede.mensagem.trim() : '';
  switch (rede.estado) {
    case 'ponte':
      return { tom: 'info', texto: rede.reaproveitado ? 'O SGP já estava recebendo esta mudança pela ponte; o painel acompanha a mesma.' : 'Enviado ao SGP pela ponte. Ela confere sozinha; se não pegar, vira tarefa em "Aplicar no SGP".' };
    case 'aplicar_no_sgp':
      return { tom: 'alerta', texto: `${comPonto(msg || 'Mude no SGP')} Ficou em "Aplicar no SGP".`, link: LINK_APLICAR, rotuloLink: 'Abrir Aplicar no SGP' };
    case 'ponte_recusada':
      return { tom: 'alerta', texto: msg || 'A ponte não aceitou o pedido. Ficou em "Aplicar no SGP".', link: LINK_APLICAR, rotuloLink: 'Abrir Aplicar no SGP' };
    case 'pausado': {
      const ate = rede.pausado_ate ? fmtQuando(rede.pausado_ate) : null;
      return { tom: 'alerta', texto: `A escrita de rede está pausada${ate && ate !== SEM_DADO ? ` até ${ate}` : ''}. Ficou em "Aplicar no SGP".`, link: LINK_APLICAR, rotuloLink: 'Abrir Aplicar no SGP' };
    }
    case 'falhou_abrir_item':
      return { tom: 'erro', texto: `O cadastro mudou, mas não consegui abrir a tarefa em "Aplicar no SGP". ${comPonto(msg || 'Mude no SGP à mão')} O dono foi avisado.` };
    case 'sem_efeito':
    case 'sgp_decide':
      return msg ? { tom: 'info', texto: msg } : null;
    default:
      return msg ? { tom: 'info', texto: msg } : null;
  }
}

const contar = (v) => (Array.isArray(v) ? v.length : (typeof v === 'number' && Number.isFinite(v) ? v : 0));

function avisoEfi(efi) {
  if (!efi || typeof efi !== 'object') return null;
  if (efi.pulado) return { tom: 'info', texto: 'Este contrato não tem cobrança no painel: nenhuma parcela Efí para cancelar.' };
  if (efi.erro) return { tom: 'erro', texto: `Efí: ${efi.erro}. O cancelamento das parcelas ficou pendente.` };
  const carnes = Array.isArray(efi.carnes) ? efi.carnes : [];
  const cancelados = carnes.reduce((n, k) => n + contar(k?.cancelados), 0);
  const falhas = carnes.reduce((n, k) => n + contar(k?.falhas) + (k?.erro ? 1 : 0), 0);
  if (falhas) return { tom: 'alerta', texto: `Efí: ${cancelados} parcela(s) cancelada(s), ${falhas} falharam. Fica pendente para tentar de novo.` };
  return { tom: 'info', texto: `Efí: ${cancelados} parcela(s) futura(s) cancelada(s). Parcela vencida fica: é dívida.` };
}

/**
 * Resposta de POST /status ou /cancelar -> lista de avisos { tom: info|alerta|erro, texto, link? }.
 * Tom nunca e verde: verde e dinheiro que entrou (DESIGN.md).
 */
export function avisosDaResposta(r) {
  if (!r || typeof r !== 'object') return [];
  const avisos = [];
  const cob = r.cobranca;
  if (cob && typeof cob === 'object') {
    if (cob.mudou && cob.depois) avisos.push({ tom: 'info', texto: `Lista de cobrança: ${cob.antes || SEM_DADO} → ${cob.depois}.` });
    if (cob.aviso) avisos.push({ tom: 'alerta', texto: String(cob.aviso) });
  }
  const rede = avisoRede(r.rede);
  if (rede) avisos.push(rede);
  const efi = avisoEfi(r.efi);
  if (efi) avisos.push(efi);
  if (r.onu && typeof r.onu === 'object' && r.onu.sem_onu_na_copia) {
    avisos.push({ tom: 'info', texto: 'Nenhuma ONU na cópia do SGP para os logins deste contrato.' });
  }
  const semSerial = onusSemSerial(r);
  if (semSerial) {
    avisos.push({
      tom: 'alerta',
      texto: `${semSerial === 1 ? 'Uma ONU' : `${semSerial} ONUs`} deste contrato não ${semSerial === 1 ? 'tem' : 'têm'} serial na cópia do SGP: o painel não consegue desautorizar sozinho. Remova pela tela de ONUs ou na OLT.`,
      link: '/painel/rede?aba=olt', rotuloLink: 'Abrir ONUs',
    });
  }
  if (r.recolhimento && typeof r.recolhimento === 'object' && r.recolhimento.id) {
    avisos.push({
      tom: 'info',
      texto: r.recolhimento.ja_existia ? 'O recolhimento do equipamento já estava aberto.' : 'Recolhimento do equipamento aberto.',
      link: LINK_RECOLHER, rotuloLink: 'Ver recolhimentos',
    });
  }
  if (r.erro_gravando_pendencias) {
    avisos.push({ tom: 'erro', texto: `Não consegui gravar o que ficou pendente (${r.erro_gravando_pendencias}). Confira o contrato.` });
  }
  const p = r.pendentes;
  if (p && (p.efi || p.onu || p.recolhimento)) {
    avisos.push({ tom: 'alerta', texto: `Ainda falta: ${textoPendentes(p)}. Use "Concluir efeitos pendentes" quando der.` });
  }
  return avisos;
}

/**
 * Quantas ONUs o cancelamento achou SEM serial (o backend avisa com
 * `onu.onu_sem_serial`: lista, numero ou true; ou `onu.codigo === 'onu_sem_serial'`).
 * Item de `executar` sem `phyAddr` conta tambem. 0 = nenhuma.
 */
export function onusSemSerial(r) {
  const onu = r?.onu;
  if (!onu || typeof onu !== 'object') return 0;
  const marca = onu.onu_sem_serial;
  let n = 0;
  if (Array.isArray(marca)) n = marca.length;
  else if (typeof marca === 'number' && Number.isFinite(marca)) n = marca;
  else if (marca === true || onu.codigo === 'onu_sem_serial') n = 1;
  const ex = Array.isArray(onu.executar) ? onu.executar : [];
  const semNoExecutar = ex.filter((x) => x?.corpo && x.corpo.onuId && !x.corpo.phyAddr).length;
  return Math.max(n, semNoExecutar);
}

/** ONUs que o cancelamento pediu para remover: [{ onuId, serial }] (do `onu.executar`). */
export function onusParaRemover(r) {
  const ex = Array.isArray(r?.onu?.executar) ? r.onu.executar : [];
  return ex.map((x) => x?.corpo).filter((c) => c && c.onuId && c.phyAddr).map((c) => ({ onuId: String(c.onuId), serial: String(c.phyAddr) }));
}

// ── pagina "Pendencias do cadastro" ──

export const ABAS_CADASTRO = [
  { valor: 'divergencias', rotulo: 'Divergências', perm: 'clientes.ver' },
  { valor: 'aplicar', rotulo: 'Aplicar no SGP', perm: 'clientes.ver' },
  { valor: 'recolhimentos', rotulo: 'Recolhimentos', perm: 'atendimento.ver' },
];

/** Abas que a pessoa ve (a porta do backend decide; aqui e so conforto). */
export function abasCadastro(pode = () => true) {
  return ABAS_CADASTRO.filter((a) => pode(a.perm)).map(({ valor, rotulo }) => ({ valor, rotulo }));
}

const ROTULO_CAMPO = {
  status: 'Status',
  plano_sgp_id: 'Plano',
  vencimento_dia: 'Dia de vencimento',
  pop_id: 'POP',
  cobranca_cliente_id: 'Ligação com a lista de cobrança',
  // campos das tarefas da edicao por bloco (fatia A3)
  endereco_instalacao: 'Endereço de instalação', forma_cobranca: 'Forma de cobrança', login: 'Login', mac: 'MAC',
  ip_fixo: 'IP fixo', onu_serial: 'Serial da ONU', nome: 'Nome', cpfcnpj: 'CPF/CNPJ', sgp_cliente_id: 'Cliente no SGP',
  // fatia A4: tarefas de dinheiro do contrato
  valor_mensal_centavos: 'Valor mensal', competencia: 'A partir de', nao_suspende_auto: 'Não suspende automático', nao_cancela_auto: 'Não cancela automático',
};
export const rotuloCampo = (campo) => ROTULO_CAMPO[campo] || String(campo || '');

/** Valor de um campo da divergencia, em texto. Vazio = "vazio" (nao "—": e um valor). */
export function valorCampo(campo, valor) {
  if (valor === null || valor === undefined || valor === '') return campo === 'cobranca_cliente_id' ? 'sem ligação' : 'vazio';
  if (campo === 'status') return rotuloStatus(valor);
  if (campo === 'vencimento_dia') return `dia ${valor}`;
  if (campo === 'plano_sgp_id') return `plano ${valor}`;
  if (campo === 'pop_id') return `POP ${valor}`;
  if (campo === 'cobranca_cliente_id') return `cliente ${valor} da lista`;
  return String(valor);
}

/**
 * A divergencia se aceita por aqui? Status que o SGP mostra `cancelado` nao:
 * cancelar tem fluxo proprio (previa, opcoes, numero digitado) e o backend
 * recusa com 409 `usar_cancelamento`.
 */
export const pedeFluxoCancelamento = (item) => item?.campo === 'status' && item?.sgp === 'cancelado';

/** Permissao para aceitar (a mesma regra da porta do backend). */
export const permAceitar = (campo) => (campo === 'status' ? 'cliente.status' : 'cliente.editar');
/** So os campos comparados com a copia se ignoram (a ligacao em revisao so se aceita). */
export const podeIgnorar = (campo) => ['status', 'plano_sgp_id', 'vencimento_dia', 'pop_id'].includes(campo);

/** Frase de contexto da divergencia (por que ela existe). */
export function contextoDivergencia(item) {
  if (item?.campo === 'cobranca_cliente_id') {
    return 'A importação achou outra ligação (ou nenhuma) entre este contrato e a lista de cobrança. Aceitar faz valer a ligação nova; enquanto estiver em revisão, o cancelamento não mexe em parcela Efí.';
  }
  if (item?.motivo === 'painel_mais_novo') {
    return 'O painel mudou este status depois do SGP. Aceitar volta ao do SGP; ignorar mantém o do painel.';
  }
  return 'O SGP mostra um valor diferente do nosso. Aceitar traz o do SGP; ignorar mantém o nosso (este valor do SGP para de aparecer).';
}

/** Chave estavel de um item de divergencia (o mesmo contrato pode ter varios campos). */
export const chaveDivergencia = (item) => `${item?.contrato_id}:${item?.campo}`;

/** Aviso de lista cortada: `truncado` do backend, ou a pagina veio cheia. */
export function listaTruncada(resposta, itens, limite) {
  if (resposta?.truncado) return true;
  return Array.isArray(itens) && typeof limite === 'number' && itens.length >= limite;
}

export const ESTADOS_APLICAR = [
  { valor: 'aberta', rotulo: 'Abertas' },
  { valor: 'feita', rotulo: 'Feitas' },
  { valor: 'ignorada', rotulo: 'Ignoradas' },
  { valor: 'fechada_auto', rotulo: 'Fechadas pela cópia' },
];

export const ESTADOS_RECOLHER = [
  { valor: 'aberto', rotulo: 'Abertos' },
  { valor: 'concluido', rotulo: 'Concluídos' },
];

// rede, endereco e forma_cobranca: tarefas novas da edicao por bloco (fatia A3);
// valor e excecoes: dinheiro do contrato (fatia A4).
const ROTULO_TIPO = {
  status: 'Status', plano: 'Plano', vencimento: 'Vencimento', login: 'Login', outro: 'Outro',
  rede: 'Rede', endereco: 'Endereço', forma_cobranca: 'Forma de cobrança', valor: 'Valor', excecoes: 'Exceções',
};
export const rotuloTipo = (tipo) => ROTULO_TIPO[tipo] || String(tipo || 'Outro');

function valorDaTarefa(k, v) {
  if (k === 'status') return rotuloStatus(v);
  if (k === 'valor_mensal_centavos') return fmtCentavos(v);
  if (k === 'competencia') return fmtCompetencia(v);
  if (typeof v === 'boolean') return v ? 'marcado' : 'desmarcado';
  return v ?? 'vazio';
}

/** O que o item de "Aplicar no SGP" pede, em frase ("Status → Suspenso"). */
export function textoCampos(campos) {
  if (!campos || typeof campos !== 'object') return '';
  return Object.entries(campos)
    .map(([k, v]) => `${rotuloCampo(k) || k} → ${valorDaTarefa(k, v)}`)
    .join(' · ');
}

/** Equipamentos do recolhimento em texto ("ZTEG1234 (login ana)"). */
export function textoEquipamentos(equip) {
  const lista = Array.isArray(equip) ? equip : [];
  const partes = lista
    // Comodato (fatia A5) pode vir so com MAC: e o que identifica o equipamento.
    .map((e) => [e?.serial || e?.mac, e?.login ? `login ${e.login}` : null].filter(Boolean))
    .filter((p) => p.length)
    .map(([a, b]) => (b ? `${a} (${b})` : a));
  return partes.length ? partes.join(', ') : 'sem equipamento na cópia (confira no local)';
}
