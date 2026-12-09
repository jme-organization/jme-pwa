// src/utils/efi.js — logica pura das telas do carne Efi (sem React, testavel).
//
// Dinheiro viaja em CENTAVOS (inteiro) entre painel e backend. Valor ausente e
// "—", nunca R$ 0,00: zero e um valor valido e diria o contrario do que houve.

export const SEM_DADO = '—';

const ehNumero = (v) => typeof v === 'number' && Number.isFinite(v);

// ── Dinheiro ─────────────────────────────────────────────────────────

export function fmtCentavos(centavos) {
  if (!ehNumero(centavos)) return SEM_DADO;
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(centavos / 100);
}

// "59,90" | "59.90" | "1.234,56" | "R$ 60" -> 5990 | 5990 | 123456 | 6000. Invalido -> null.
export function reaisParaCentavos(texto) {
  if (texto === null || texto === undefined) return null;
  let s = String(texto).replace(/R\$/gi, '').replace(/\s/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const centavos = Math.round(Number(s) * 100);
  return centavos > 0 ? centavos : null;
}

// 5990 -> "59,90" (para preencher o campo de valor).
export function centavosParaCampo(centavos) {
  if (!ehNumero(centavos)) return '';
  return (centavos / 100).toFixed(2).replace('.', ',');
}

// ── Datas ────────────────────────────────────────────────────────────

// '2026-12-10' -> '10/12/2026'
export function fmtDataISO(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : SEM_DADO;
}

// '2026-12-10' -> '10/12' (curto, para a frase da baixa)
export function fmtDiaMes(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${m[3]}/${m[2]}` : SEM_DADO;
}

// 'AAAA-MM' -> 'MM/AAAA'
export function fmtCompetencia(comp) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(comp || ''));
  return m ? `${m[2]}/${m[1]}` : SEM_DADO;
}

// Historico do painel usa 'MM/AAAA'; a Efi usa ciclo 'MM-AAAA'.
export function cicloDeRef(ref) {
  const m = /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(String(ref || ''));
  return m ? `${m[1]}-${m[2]}` : null;
}

// ── Simulacao do carne ───────────────────────────────────────────────

export function linhasParcelas(simulacao) {
  const lista = Array.isArray(simulacao?.parcelas) ? simulacao.parcelas : [];
  return lista.map((p, i) => ({
    chave: p?.ciclo_id || `${p?.parcela ?? i + 1}`,
    numero: p?.parcela ?? i + 1,
    competencia: fmtCompetencia(p?.competencia),
    vencimento: fmtDataISO(p?.vencimento),
    valor: fmtCentavos(simulacao?.valor_centavos),
  }));
}

// O que o dono precisa fazer para cada pendencia que bloqueia.
const COMO_RESOLVER = {
  cpf: 'Corrija o CPF na aba Dados da ficha do cliente.',
  nome: 'Complete o nome com sobrenome na aba Dados da ficha.',
  telefone: 'Cadastre um telefone na aba Contato da ficha.',
  valor: 'Escolha um plano ou digite o valor da mensalidade.',
  primeiro_vencimento: 'Ajuste a data do primeiro vencimento.',
  sgp_contrato: 'Sem vínculo com o SGP não dá para saber se já existe carnê lá.',
};

export function comoResolver(campo) {
  return COMO_RESOLVER[campo] || '';
}

export const CAMPO_SGP = 'sgp_contrato';

// Separa o que trava do que so avisa. A pendencia do SGP vai a parte: ela some
// sozinha quando o dono marca a confirmacao, entao a tela a trata com checkbox.
export function separarPendencias(pendencias) {
  const lista = Array.isArray(pendencias) ? pendencias : [];
  const item = (p) => ({ campo: p.campo, mensagem: p.mensagem || '', comoResolver: comoResolver(p.campo) });
  return {
    bloqueantes: lista.filter(p => p?.bloqueia && p.campo !== CAMPO_SGP).map(item),
    avisos: lista.filter(p => p && !p.bloqueia).map(item),
    pedeConfirmacaoSgp: lista.some(p => p?.campo === CAMPO_SGP),
  };
}

// Pode gerar? Simulacao carregada, sem bloqueio do servidor e (se pediu) confirmado.
export function podeGerarCarne({ simulacao, simulando, gerando, resultado, erroSimulacao }) {
  if (!simulacao || simulando || gerando || resultado || erroSimulacao) return false;
  return simulacao.bloqueado !== true;
}

export function corpoSimulacao({ clienteId, planoId, valorTexto, parcelas, primeiroVencimento, semCarneSgp }) {
  const corpo = { cliente_id: clienteId, parcelas: Number(parcelas) };
  if (planoId) corpo.plano_id = planoId;
  const valor = reaisParaCentavos(valorTexto);
  if (valor) corpo.valor_centavos = valor;
  if (primeiroVencimento) corpo.primeiro_vencimento = primeiroVencimento;
  if (semCarneSgp) corpo.sem_carne_sgp_confirmado = true;
  return corpo;
}

// Uuid da tentativa de gerar: criado UMA vez por abertura do modal e reusado no
// retry — e a idempotencia que impede carne em dobro.
export function novaChave() {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const h = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${h()}${h()}-${h()}-4${h().slice(1)}-a${h().slice(1)}-${h()}${h()}${h()}`;
}

// ── Erros do backend -> frase do painel ──────────────────────────────

export function codigoDoErro(e) {
  const c = e?.corpo?.codigo || e?.corpo?.erro;
  return typeof c === 'string' ? c : null;
}

const MENSAGEM_ERRO = {
  efi_desligada: 'Efí desligada no servidor.',
  efi_sem_configuracao: 'Efí sem configuração no servidor.',
  em_andamento: 'Já há uma tentativa em andamento. Aguarde alguns segundos.',
  ja_criada: 'Esta tentativa já gerou o carnê. Atualize a ficha para vê-lo.',
  chave_usada: 'Esta tentativa já foi usada e falhou. Feche e abra de novo para gerar com uma nova.',
  recusado: 'A Efí recusou o pedido.',
  nao_incerta: 'Esta tentativa não está em dúvida. Nada para conferir.',
  carne_nao_ativo: 'Este carnê não está mais ativo.',
  nada_a_substituir: 'Não há parcela em aberto para trocar.',
  pagamento_intercalado: 'Há parcela paga depois de uma em aberto. Resolva à mão antes de trocar.',
  parcela_nao_confere: 'A parcela escolhida não confere com o mês pago.',
  liquidada_na_efi: 'Este pagamento já foi baixado na Efí e não pode ser revertido por aqui.',
  gravacao_falhou: 'O carnê foi criado na Efí mas não foi gravado aqui. Use "Conferir".',
  documento_alfanumerico_efi_nao_confirmado: 'CNPJ com letras: a Efí ainda não confirmou que aceita. O carnê deste cliente fica para depois.',
};

// 502 'incerto' nao e erro comum: o carne PODE ter sido criado. A tela mostra o
// botao de conferir em vez de deixar o dono apertar "gerar" de novo.
export function ehResultadoIncerto(e) {
  if (!e) return false;
  return e.status === 502 && (codigoDoErro(e) === 'incerto' || e.corpo?.codigo === 'incerto');
}

export function mensagemErroEfi(e) {
  if (!e) return '';
  const codigo = codigoDoErro(e);
  if (codigo && MENSAGEM_ERRO[codigo]) return MENSAGEM_ERRO[codigo];
  if (e.status === 503) return MENSAGEM_ERRO.efi_desligada;
  if (ehResultadoIncerto(e)) return 'Resultado incerto. Confira antes de tentar de novo.';
  return e.message || 'Não consegui concluir. Tente de novo.';
}

// ── Boas-vindas ──────────────────────────────────────────────────────

const ROTULO_MENSAGEM = {
  texto: 'Mensagem',
  pdf: 'PDF do carnê',
  link: 'Link do carnê',
  instalacao: 'Boleto da instalação',
};
const ROTULO_BLOQUEIO = {
  sem_telefone: 'O cliente não tem telefone cadastrado.',
  sem_carne: 'O cliente ainda não tem carnê Efí ativo.',
};

export function mensagensBoasVindas(previa) {
  const lista = Array.isArray(previa?.mensagens) ? previa.mensagens : [];
  return lista.map((m, i) => ({
    chave: `${m.tipo}-${i}`,
    rotulo: ROTULO_MENSAGEM[m.tipo] || m.tipo,
    texto: m.tipo === 'pdf' ? `Arquivo ${m.nome_arquivo || 'carnê.pdf'}` : (m.conteudo || ''),
  }));
}

export function bloqueiosBoasVindas(previa) {
  const lista = Array.isArray(previa?.bloqueios) ? previa.bloqueios : [];
  return lista.map(b => ROTULO_BLOQUEIO[b] || String(b));
}

// Resultado do envio: o texto sempre sai; PDF/link/instalacao podem falhar sozinhos.
export function resumoEnvioBoasVindas(r) {
  if (!r) return [];
  const itens = [];
  const parte = (rotulo, v) => {
    if (v === null || v === undefined) return;
    itens.push({ rotulo, ok: v === true || v.ok === true, erro: v?.erro || null });
  };
  parte('Mensagem', r.texto);
  parte('PDF do carnê', r.pdf);
  parte('Link do carnê', r.link);
  parte('Boleto da instalação', r.instalacao);
  return itens;
}

// ── Carnes do cliente (aba financeiro) ───────────────────────────────

const STATUS_PARCELA = {
  paid: { rotulo: 'Paga', classe: 'badge-pago' },
  settled: { rotulo: 'Baixada', classe: 'badge-pago' },
  waiting: { rotulo: 'A vencer', classe: 'badge-pendente' },
  new: { rotulo: 'A vencer', classe: 'badge-pendente' },
  unpaid: { rotulo: 'Vencida', classe: 'badge-vencida' },
  canceled: { rotulo: 'Cancelada', classe: 'badge-cancelado' },
  refunded: { rotulo: 'Devolvida', classe: 'badge-cancelado' },
  cancelado_substituicao: { rotulo: 'Trocada', classe: 'badge-cancelado' },
  cancelado_cliente: { rotulo: 'Cancelada', classe: 'badge-cancelado' },
};

export function badgeParcela(status) {
  return STATUS_PARCELA[status] || { rotulo: status ? String(status) : SEM_DADO, classe: 'badge-neutro' };
}

const STATUS_CARNE = {
  ativo: { rotulo: 'Ativo', classe: 'badge-info' },
  substituido: { rotulo: 'Substituído', classe: 'badge-neutro' },
  cancelado: { rotulo: 'Cancelado', classe: 'badge-cancelado' },
};

export function badgeCarne(status) {
  return STATUS_CARNE[status || 'ativo'] || { rotulo: String(status), classe: 'badge-neutro' };
}

export function linhasCarne(carne) {
  const lista = Array.isArray(carne?.parcelas) ? carne.parcelas : [];
  return lista.map((p, i) => ({
    chave: `${carne?.id || 'c'}-${p?.parcela ?? i + 1}`,
    numero: p?.parcela ?? i + 1,
    competencia: fmtCompetencia(p?.competencia),
    vencimento: fmtDataISO(p?.vencimento),
    valor: fmtCentavos(p?.valor_centavos),
    badge: badgeParcela(p?.status),
    link: p?.link || null,
  }));
}

// ── Troca de plano/vencimento e cancelamento ─────────────────────────

export const MOTIVOS_TROCA = [
  { id: 'troca_plano', rotulo: 'Trocar plano' },
  { id: 'troca_preco', rotulo: 'Trocar valor' },
  { id: 'troca_vencimento', rotulo: 'Trocar vencimento' },
];

export function corpoSubstituicao({ motivo, planoId, valorTexto, diaVencimento, parcelas, chave, clienteId, comDia = false }) {
  const corpo = { motivo, parcelas: Number(parcelas), cliente_id: clienteId };
  if (chave) corpo.chave = chave;
  if (motivo === 'troca_plano') corpo.plano_id = planoId;
  // Fatia A4 (revisao do PR #50): o valor do contrato vai junto em QUALQUER motivo quando
  // o campo esta preenchido (troca de plano/dia de contrato com diferenciado, ajuste ou isencao).
  if (motivo === 'troca_preco' || String(valorTexto ?? '').trim() !== '') corpo.valor_centavos = reaisParaCentavos(valorTexto);
  // Troca de plano que tambem muda o dia (decidida na edicao do contrato, A3): o dia vai junto.
  const temDia = String(diaVencimento ?? '').trim() !== '';
  if (motivo === 'troca_vencimento' || (motivo === 'troca_plano' && (temDia || comDia))) corpo.dia_vencimento = Number(diaVencimento);
  return corpo;
}

// Falta algo para simular a troca?
/** Dia de vencimento valido: inteiro de 1 a 31. */
export const diaValido = (v) => { const d = Number(String(v ?? '').trim() || NaN); return Number.isInteger(d) && d >= 1 && d <= 31; };

// `comDia`: a troca de plano veio da ficha junto com o dia (o campo aparece): o dia e obrigatorio e valido.
export function trocaIncompleta({ motivo, planoId, valorTexto, diaVencimento, parcelas, comDia = false }) {
  const n = Number(parcelas);
  if (!Number.isInteger(n) || n < 2 || n > 12) return true;
  // Valor preenchido (qualquer motivo) precisa ser valido.
  if (String(valorTexto ?? '').trim() !== '' && reaisParaCentavos(valorTexto) === null) return true;
  if (motivo === 'troca_plano') return !planoId || (comDia && !diaValido(diaVencimento));
  if (motivo === 'troca_preco') return reaisParaCentavos(valorTexto) === null;
  if (motivo === 'troca_vencimento') {
    const d = Number(diaVencimento);
    return !Number.isInteger(d) || d < 1 || d > 31;
  }
  return true;
}

const rotuloParcela = (p) => `${p.parcela ?? '?'} (${fmtCompetencia(p.competencia)} · ${fmtCentavos(p.valor_centavos)})`;

// Resumo do que a troca faz: o dono le isto ANTES de confirmar.
export function resumoSubstituicao(sim) {
  if (!sim) return null;
  const cancelar = Array.isArray(sim.cancelar) ? sim.cancelar : [];
  const manter = Array.isArray(sim.manter) ? sim.manter : [];
  return {
    aviso: sim.aviso || '',
    cancelar: cancelar.map(rotuloParcela),
    manter: manter.map(rotuloParcela),
    gerar: linhasParcelas(sim.gerar),
    bloqueado: sim.bloqueado === true || sim.gerar?.bloqueado === true,
    pendencias: separarPendencias(sim.gerar?.pendencias),
  };
}

export function resumoCancelamento(sim) {
  if (!sim) return null;
  const carnes = Array.isArray(sim.carnes) ? sim.carnes : [];
  return {
    aviso: sim.aviso || '',
    total: ehNumero(sim.total_a_cancelar) ? sim.total_a_cancelar : null,
    carnes: carnes.map(c => ({
      id: c.carne_id,
      cancelar: (c.cancelar || []).map(rotuloParcela),
      manterVencidas: (c.manter_vencidas || []).map(rotuloParcela),
    })),
  };
}

// Resultado do cancelamento: carne que nao foi tocado ou parcela que falhou
// ficam visiveis (o cliente pode continuar com boleto vivo na Efi).
export function resumoResultadoCancelamento(r) {
  const carnes = Array.isArray(r?.carnes) ? r.carnes : [];
  return carnes.map(c => ({
    id: c.carne_id,
    cancelados: Array.isArray(c.cancelados) ? c.cancelados.length : 0,
    falhas: Array.isArray(c.falhas) ? c.falhas.length : 0,
    erro: c.erro || null,
  }));
}

// ── Baixa manual ─────────────────────────────────────────────────────

// Frase do checkbox: "Dar baixa também na Efí: parcela 3/12, R$ 60,00, vence 10/12".
export function textoBaixaEfi(p) {
  if (!p) return '';
  const total = p.total_parcelas ? `/${p.total_parcelas}` : '';
  return `Dar baixa também na Efí: parcela ${p.parcela}${total}, ${fmtCentavos(p.valor_centavos)}, vence ${fmtDiaMes(p.vencimento)}`;
}

// Escolhe a parcela do ciclo: so de carne ativo. Mais de uma = nao adivinha, devolve null.
export function escolherParcelaDoCiclo(resposta) {
  const lista = (Array.isArray(resposta?.parcelas) ? resposta.parcelas : [])
    .filter(p => (p.carne_status || 'ativo') === 'ativo');
  return lista.length === 1 ? lista[0] : null;
}

// So a marcacao do dono vira `efi_parcela`; sem ela, a baixa nao toca a Efi.
export function corpoBaixa({ forma, parcela, marcado }) {
  const corpo = { forma_pagamento: forma || null };
  if (marcado && parcela) corpo.efi_parcela = { carne_id: parcela.carne_id, parcela: parcela.parcela };
  return corpo;
}

// Resposta da baixa -> aviso para o dono. `efi` ausente = a baixa nao pediu a Efi.
export function avisoBaixaEfi(resposta) {
  const efi = resposta?.efi;
  if (!efi) return null;
  if (efi.liquidada === true) {
    return { tom: 'ok', texto: efi.ja_liquidada ? 'Parcela já estava baixada na Efí.' : 'Baixa feita também na Efí.' };
  }
  if (efi.motivo === 'ja_pago') {
    return { tom: 'erro', texto: 'Atenção: a Efí diz que esta parcela já foi paga. Possível pagamento em dobro, o alerta foi aberto.' };
  }
  return {
    tom: 'alerta',
    texto: 'A baixa do painel foi feita, mas a Efí NÃO foi baixada. O boleto continua em aberto lá. Dar baixa de novo tenta a Efí outra vez.',
  };
}

// 'aplicado' e o caminho normal (sem aviso). 'ja_aplicado' e neutro. 'dobro' e
// alerta: o ciclo ja estava pago por outra origem e NADA foi alterado.
// So para cliente Efi: cliente sem carne Efi segue a baixa de producao, sem
// esses avisos (jme-back#55).
export function avisoResultadoBaixa(resposta, { clienteEfi = false } = {}) {
  if (!clienteEfi) return null;
  if (resposta?.resultado === 'dobro') {
    return { tom: 'alerta', texto: 'Este mês já estava pago por outra origem — conferir pagamento em dobro. Nada foi alterado.' };
  }
  if (resposta?.resultado === 'ja_aplicado') {
    return { tom: 'info', texto: 'Já estava pago. Nada foi alterado.' };
  }
  return null;
}

// So 'aplicado' (ou resposta antiga sem `resultado`) conta como baixa nova.
export function baixaFoiAplicada(resposta) {
  return !resposta?.resultado || resposta.resultado === 'aplicado';
}

// Todos os avisos da resposta da baixa, na ordem em que o dono precisa ler.
export function avisosDaBaixa(resposta, opcoes = {}) {
  return [avisoResultadoBaixa(resposta, opcoes), avisoBaixaEfi(resposta)].filter(Boolean);
}
