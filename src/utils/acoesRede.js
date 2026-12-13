// src/utils/acoesRede.js — a logica das acoes do tecnico pela ficha (fase D).
//
// O botao nasce da previa do backend (GET /api/rede/servico/:contratoId), que
// manda `acoes.<x> = { estado: 'pode'|'pedir'|'nao', motivo, esperaS? }`. Aqui
// so se decide COMO desenhar; quem barra de verdade e o backend.
// Vocabulario visual: .specs/DESIGN.md, "Acoes do tecnico na ficha".

/** As acoes na ordem em que aparecem (da mais leve para a mais pesada). */
export const ACOES = [
  { id: 'derrubar', perm: 'rede.derrubar_sessao', rotulo: 'Derrubar sessão', tom: 'reversivel', peso: 'leve' },
  { id: 'reset', perm: 'rede.reset_onu', rotulo: 'Reiniciar ONU', tom: 'reversivel', peso: 'leve' },
  { id: 'mac', perm: 'rede.trocar_mac', rotulo: 'Trocar ou limpar MAC', tom: 'reversivel', peso: 'pesada' },
  { id: 'senha', perm: 'senha_pppoe.ver', rotulo: 'Ver senha PPPoE', tom: 'neutro', peso: 'leitura' },
  { id: 'autorizar', perm: 'rede.autorizar_onu', rotulo: 'Autorizar ONU', tom: 'neutro', peso: 'pesada' },
  { id: 'desautorizar', perm: 'rede.desautorizar_onu', rotulo: 'Desautorizar ONU', tom: 'definitivo', peso: 'pesada' },
];

// `nao` por trava do sistema: o botao some e o bloco diz o porque UMA vez.
const TRAVAS = {
  rede_desligada: 'Derrubar sessão, MAC e senha estão desligados no servidor.',
  onu_desligada: 'Operação de ONU desligada no servidor.',
  rede_pausada: 'Ações de rede pausadas por 30 min: muitas ações em pouco tempo. O dono foi avisado.',
  so_dono: 'Por enquanto só quem tem acesso total age na rede (primeiro uso em teste).',
  pop_sem_escrita: 'Este POP ainda não tem ações de rede liberadas para você.',
  pessoa_obrigatoria: 'Ação de rede só com login pessoal (não vale a senha de emergência).',
};

/** Segundos em "1 min 20 s" / "45 s". */
export function fmtEspera(s) {
  const n = Math.max(0, Math.ceil(Number(s) || 0));
  if (n < 60) return `${n} s`;
  const m = Math.floor(n / 60);
  const r = n % 60;
  return r ? `${m} min ${r} s` : `${m} min`;
}

/**
 * O que desenhar a partir de `acoes` da previa.
 * `exigeOs`: permissoes do `GET /api/rede/servico/:id` que exigem abrir pela OS
 * (fatia E4, `REDE_EXIGE_OS=true`). Com `osId` preenchido (ja estamos na OS),
 * funcionam normalmente; fora da OS (ficha), o botao fica travado avisando
 * "abra pela OS".
 * Devolve { botoes: [{ id, perm, rotulo, tom, peso, pedir, desabilitado, exigeOs, aviso }], avisos: [texto] }.
 */
export function planoDeBotoes(acoes, { exigeOs = [], osId = null } = {}) {
  const botoes = [];
  const avisos = new Set();
  if (!acoes || typeof acoes !== 'object') return { botoes, avisos: [] };
  const exige = !osId && Array.isArray(exigeOs) ? new Set(exigeOs) : null;
  for (const def of ACOES) {
    const a = acoes[def.id];
    if (!a || typeof a !== 'object') continue;
    if (a.estado === 'pode' || a.estado === 'pedir') {
      if (exige && exige.has(def.perm)) {
        botoes.push({ ...def, pedir: false, desabilitado: true, exigeOs: true, aviso: 'Só dentro de uma OS do cliente: abra pela OS.' });
      } else {
        botoes.push({ ...def, pedir: a.estado === 'pedir', desabilitado: false, exigeOs: false, aviso: null });
      }
    } else if (a.estado === 'nao' && a.motivo === 'cedo_demais') {
      botoes.push({ ...def, pedir: false, desabilitado: true, exigeOs: false, aviso: `Feito agora há pouco. Espere ${fmtEspera(a.esperaS)}.` });
    } else if (a.estado === 'nao' && TRAVAS[a.motivo]) {
      avisos.add(TRAVAS[a.motivo]);
    }
  }
  return { botoes, avisos: [...avisos] };
}

// ── validacao do que o tecnico digita ──

export const MOTIVO_MIN = 3;
export const MOTIVO_MAX = 200;

export function motivoValido(texto) {
  const t = String(texto || '').trim();
  return t.length >= MOTIVO_MIN && t.length <= MOTIVO_MAX;
}

/** "aa-bb-cc-dd-ee-ff", "aabb.ccdd.eeff" -> "AA:BB:CC:DD:EE:FF"; invalido -> null. */
export function normalizarMac(texto) {
  const hex = String(texto || '').replace(/[^0-9a-f]/gi, '').toUpperCase();
  if (hex.length !== 12) return null;
  return hex.match(/.{2}/g).join(':');
}

const ultimos4 = (v) => String(v || '').replace(/[^0-9A-Z]/gi, '').toUpperCase().slice(-4);
const soAlfaNum = (v) => String(v || '').trim().toUpperCase().replace(/[^0-9A-Z]/g, '');

/**
 * O que precisa ser digitado para liberar a acao pesada (o backend confere de novo).
 *   mac:          4 ultimos do MAC novo, ou LIMPAR
 *   desautorizar: 4 ultimos do serial
 */
export function confirmacaoEsperada(tipo, { macNovo, limpar, serial } = {}) {
  if (tipo === 'mac') {
    if (limpar) return 'LIMPAR';
    const mac = normalizarMac(macNovo);
    return mac ? ultimos4(mac) : null;
  }
  if (tipo === 'desautorizar') {
    const fim = ultimos4(serial);
    return fim.length === 4 ? fim : null;
  }
  return null;
}

export function confirmacaoBate(tipo, digitado, dados) {
  const esperado = confirmacaoEsperada(tipo, dados);
  return Boolean(esperado) && soAlfaNum(digitado) === esperado;
}

// ── jobs ──

const EM_ANDAMENTO = ['aceito', 'enviado'];
export const ehFinal = (estado) => Boolean(estado) && !EM_ANDAMENTO.includes(estado);

/** Tom da linha de estado: andamento | ok | alerta | erro. */
export function tomDoJob(estado) {
  if (!ehFinal(estado)) return 'andamento';
  if (estado === 'confirmado' || estado === 'ja_ausente') return 'ok';
  if (estado === 'erro' || estado === 'sem_resposta') return 'erro';
  return 'alerta';
}

const FRASE_FINAL = {
  confirmado: 'Feito.',
  ja_ausente: 'Já não estava lá.',
  nao_confirmado: 'O SGP aceitou, mas não deu para confirmar. Nada foi reenviado.',
  indeterminado: 'Não deu para saber se saiu. Nada foi reenviado — confira antes de repetir.',
  erro: 'Falhou.',
  sem_resposta: 'Parei de acompanhar: o servidor não respondeu. Confira no Histórico.',
};

/** A frase da linha de estado. `segundos` = desde o envio (so no andamento). */
export function textoDoJob(job, segundos) {
  if (!job) return '';
  if (!ehFinal(job.estado)) {
    const base = job.estado === 'enviado' ? 'Enviado, conferindo' : 'Na fila';
    return `${base}…${Number.isFinite(segundos) && segundos > 0 ? ` (${segundos} s)` : ''}`;
  }
  // A mensagem do backend e a mais especifica ("Reconectou as 14:32, IP ...").
  if (job.mensagem) return job.mensagem;
  return FRASE_FINAL[job.estado] || `Terminou: ${job.estado}.`;
}

// ── erros da escrita ──

const ERROS = {
  ja_offline: 'O login já está offline — nada foi enviado.',
  cedo_demais: 'Feito agora há pouco.',
  limite_pessoa: 'Você fez muitas ações destas em pouco tempo.',
  ja_em_andamento: 'Já tem uma ação em andamento para este login. Espere ela terminar.',
  sgp_indisponivel: 'O SGP não respondeu — nada foi enviado. Tente em alguns minutos.',
  sgp_desligado: 'A integração com o SGP está desligada no servidor.',
  mac_igual: 'O MAC já é esse — nada foi enviado.',
  mac_invalido: 'MAC inválido. Use o formato AA:BB:CC:DD:EE:FF.',
  confirmacao_invalida: 'A confirmação digitada não bate.',
  motivo_invalido: 'Escreva o motivo (3 a 200 letras).',
  servico_nao_encontrado: 'O SGP não devolveu este serviço neste contrato.',
  senha_indisponivel: 'O SGP não devolveu a senha deste serviço.',
  chave_reutilizada: 'O pedido mudou desde o último toque, então o painel gerou uma confirmação nova. Confira os dados e toque de novo.',
  // fatia E4: vinculo com OS
  exige_os: 'Esta ação só funciona de dentro de uma OS do cliente: abra pela OS.',
  os_nao_encontrada: 'Esta OS não foi encontrada ou está fora do seu acesso.',
  os_fechada: 'OS concluída ou cancelada não dispara ação de rede.',
  contrato_sem_sgp: 'O contrato desta OS ainda não tem cadastro no SGP.',
  os_de_outro_contrato: 'Esta OS é de outro contrato: a ação tem que ser no cliente da OS.',
  login_de_outro_contrato: 'Este login PPPoE não pertence ao contrato desta OS.',
  ...TRAVAS,
};

/** 403 de permissao: quem fala e o dialogo "Pedir permissao" (aberto pelo client.js). */
export function ehRecusaDePermissao(err) {
  const c = err?.corpo?.codigo;
  return err?.status === 403 && (c === 'precisa_permissao' || c === 'sem_permissao');
}

/** Frase em portugues para o erro da escrita (codigo conhecido > mensagem do servidor). */
export function textoDoErro(err) {
  const corpo = err?.corpo || {};
  const base = ERROS[corpo.codigo];
  if (base) return typeof corpo.esperaS === 'number' ? `${base} Espere ${fmtEspera(corpo.esperaS)}.` : base;
  if (err?.status === 404) return 'O servidor não encontrou este cliente ou esta ação.';
  return err?.message || 'Não consegui enviar.';
}

/** O backend respondeu que a chave ja serviu a outro pedido: quem chama gera outra. */
export const ehChaveReutilizada = (err) => err?.corpo?.codigo === 'chave_reutilizada' || err?.codigo === 'chave_reutilizada';

// Campos que o backend usa na "impressao digital" do pedido (redeJobs/fttxJobs
// hashDoPedido): mudou um deles, e outro pedido — chave nova. Motivo e
// confirmacao nao entram (corrigir o motivo e tentar de novo e o MESMO pedido).
const CAMPOS_IMPRESSAO = {
  '/api/rede/sessao/derrubar': ['contratoId', 'login'],
  '/api/rede/servico/mac': ['contratoId', 'login', 'mac', 'limpar', 'derrubarDepois'],
  '/api/fttx/operacao': ['comando', 'onuId', 'phyAddr'],
  '/api/fttx/autorizar': ['serial', 'slot', 'pon', 'contratoId', 'pppoeLogin'],
};

export function impressaoDoPedido(url, corpo = {}) {
  const campos = CAMPOS_IMPRESSAO[url] || Object.keys(corpo).sort();
  return JSON.stringify([url, ...campos.map((k) => {
    const v = corpo?.[k];
    return v === undefined || v === null ? '' : String(v).trim().toUpperCase();
  })]);
}

/**
 * Guarda da chave de UMA confirmacao (uma folha/form aberta). Mesmo pedido ->
 * mesma chave (toque repetido, retry depois de erro de rede); pedido diferente
 * (MAC ou serial trocado dentro da folha) -> chave nova. `renovar()` depois de
 * um 409 chave_reutilizada.
 */
export function criarGuardaChave(gerar = novaChave) {
  let atual = null;
  return {
    para(impressao) {
      if (!atual || atual.impressao !== impressao) atual = { impressao, chave: gerar() };
      return atual.chave;
    },
    renovar() { atual = null; },
  };
}

/** Chave de idempotencia: uma por intencao (abrir a folha), reusada em toque repetido. */
export function novaChave() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch { /* sem crypto: cai no fallback */ }
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * A previa e utilizavel? 404 (backend antigo / contrato fora da copia) e
 * resposta vazia fazem o bloco sumir sem aviso.
 */
export function previaUtil(previa) {
  return Boolean(previa && typeof previa === 'object' && previa.ok !== false && previa.acoes && typeof previa.acoes === 'object');
}
