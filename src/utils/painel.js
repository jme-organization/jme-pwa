// src/utils/painel.js — logica pura do Painel Cockpit (sem React, testavel).
//
// Regra de ouro daqui: numero sem dado e `null`/`undefined` e vira "—", nunca
// zero. Zero e um valor valido e diria o contrario do que aconteceu.

export const SEM_DADO = '—';
export const POP_TODOS = 'Todos';
export const POPS_FILTRO = [POP_TODOS, 'JME', 'OURO', 'MANO', 'ERI'];
export const MAX_PENDENCIAS = 6;

const ehNumero = (v) => typeof v === 'number' && Number.isFinite(v);

// Valor guardado/recebido que nao e um POP conhecido volta para "Todos".
export function normalizarPop(valor) {
  return POPS_FILTRO.includes(valor) ? valor : POP_TODOS;
}

// Nome do POP como o seletor conhece: o SGP grava "JME-PE", o seletor diz "JME".
export function chavePop(nome) {
  return String(nome || '').trim().toUpperCase().split('-')[0].trim();
}

// Filtra os POPs do backend pelo seletor. Compara sem diferenciar caixa nem o sufixo "-UF".
export function filtrarPops(pops, selecionado) {
  const lista = Array.isArray(pops) ? pops : [];
  if (normalizarPop(selecionado) === POP_TODOS) return lista;
  const alvo = selecionado.toUpperCase();
  return lista.filter(p => p && chavePop(p.nome) === alvo);
}

// quedas_hoje e onus_criticas so vem com a coleta de rede ligada no backend.
const CAMPOS_METRICA = ['online', 'suspensos', 'inadimplentes', 'valor_vencido', 'recebido_mes', 'pagamentos_mes', 'quedas_hoje', 'onus_criticas'];

// Junta /api/gestao/metricas nos POPs de /api/gestao/pops, pelo nome. POP sem
// metrica fica sem os campos (a tela mostra "—"); metrica invalida e ignorada.
export function juntarMetricas(pops, metricas) {
  const lista = Array.isArray(pops) ? pops : [];
  const porNome = new Map(
    (Array.isArray(metricas?.pops) ? metricas.pops : []).map(m => [chavePop(m?.nome), m]),
  );
  return lista.map((p) => {
    const m = p && porNome.get(chavePop(p.nome));
    if (!m) return p;
    const extra = {};
    CAMPOS_METRICA.forEach((k) => { if (ehNumero(m[k])) extra[k] = m[k]; });
    return { ...p, ...extra };
  });
}

// Soma um campo nos POPs; se nenhum POP tem o numero, null (vira "—", nunca 0).
export function somarCampo(pops, campo) {
  const comValor = (Array.isArray(pops) ? pops : []).filter(p => ehNumero(p?.[campo]));
  return comValor.length ? comValor.reduce((s, p) => s + p[campo], 0) : null;
}

// "03:30" se o instante e de hoje (BRT); "04/12 03:30" se nao. Sem data valida, null.
export function horaDaFoto(iso, agora = new Date()) {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return null;
  const tz = { timeZone: 'America/Sao_Paulo' };
  const hora = d.toLocaleTimeString('pt-BR', { ...tz, hour: '2-digit', minute: '2-digit' });
  const dia = (x) => x.toLocaleDateString('pt-BR', { ...tz, day: '2-digit', month: '2-digit' });
  return dia(d) === dia(agora) ? hora : `${dia(d)} ${hora}`;
}

export function fmtNumero(valor) {
  return ehNumero(valor) ? valor.toLocaleString('pt-BR') : SEM_DADO;
}

export function fmtPct(pct) {
  if (!ehNumero(pct)) return SEM_DADO;
  return `${pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

// O que a barra do POP mede. Com dado de conexao (`online`) ela mede online
// sobre ativos e pinta de azul; sem ele, mede ativos sobre contratos e o
// rotulo diz isso — nunca finge ser "online".
export function medidorPop(pop) {
  const ativos = pop?.ativos;
  const total = pop?.total;
  const temOnline = ehNumero(pop?.online) && ehNumero(ativos) && ativos > 0;
  const valor = temOnline ? pop.online : ativos;
  const base = temOnline ? ativos : total;
  if (!ehNumero(valor) || !ehNumero(base) || base <= 0) {
    return { modo: temOnline ? 'online' : 'ativos', valor: null, base: null, pct: null };
  }
  const pct = Math.min(100, Math.max(0, (valor / base) * 100));
  return { modo: temOnline ? 'online' : 'ativos', valor, base, pct };
}

// Soma o caixa do dia. `valor_plano` e o campo que a tela de dashboard ja usa.
// Sem nenhuma linha com valor numerico, `total` e null: "—", nao R$ 0,00.
export function somarCaixa(linhas) {
  const rows = Array.isArray(linhas) ? linhas : [];
  let total = 0;
  let comValor = 0;
  rows.forEach((r) => {
    const v = Number(r?.valor_plano);
    if (r?.valor_plano != null && Number.isFinite(v)) { total += v; comValor += 1; }
  });
  return { total: comValor > 0 ? total : null, baixas: rows.length, comValor };
}

const plural = (n, um, varios) => (n === 1 ? um : varios);

// Rodada de conciliacao com a Efi parada: ultima resposta da Efi ha mais de 1h
// (a rodada normal e a cada 15 min). Sem rodada ainda (`null`) nao ha o que dizer.
export const CONCILIACAO_PARADA_MS = 60 * 60 * 1000;

export function conciliacaoParada(conciliacao, agora = Date.now()) {
  const ultima = Date.parse(conciliacao?.ultima_em);
  return Number.isFinite(ultima) && agora - ultima > CONCILIACAO_PARADA_MS;
}

// Pendencias da Efi a partir de /api/efi/conciliacao/status. Efi desligada (503)
// ou sem resposta chega aqui como null: nenhum item, nada inventado.
// O backend so conta os alertas abertos (pago em dobro, resultado incerto, baixa
// pendente, cancelamento pendente) — nao ha rota que liste por tipo.
export function montarPendenciasEfi(efi, agora = Date.now()) {
  if (!efi || typeof efi !== 'object' || Array.isArray(efi)) return [];
  const itens = [];
  if (conciliacaoParada(efi.conciliacao, agora)) {
    itens.push({
      id: 'efi-conciliacao', tom: 'erro', destino: '/carne', botao: 'Ver carnês',
      texto: 'Conciliação com a Efí parada: baixas de carnê podem estar atrasadas',
    });
  }
  const qtd = ehNumero(efi.alertas_abertos) ? efi.alertas_abertos : 0;
  if (qtd > 0) {
    const mais = efi.alertas_abertos_teto ? '+' : '';
    itens.push({
      id: 'efi-alertas', tom: 'erro', destino: '/carne', botao: 'Ver carnês',
      texto: `${qtd}${mais} ${plural(qtd, 'alerta da Efí em aberto', 'alertas da Efí em aberto')}: pago em dobro, resultado incerto, baixa ou cancelamento pendente`,
    });
  }
  return itens;
}

// "Precisa de voce": cada alerta do backend vira uma tarefa com destino.
// Ordem = urgencia. Maximo de 6, como manda a arquitetura visual. Dinheiro em
// risco na Efi vem antes de tudo.
export function montarPendencias(alertas, efi = null, agora = Date.now()) {
  const doEfi = montarPendenciasEfi(efi, agora);
  if (!alertas) return doEfi.slice(0, MAX_PENDENCIAS);
  const n = (k) => (ehNumero(alertas[k]) ? alertas[k] : 0);
  const itens = [];
  const add = (id, tom, qtd, um, varios, destino, botao) => {
    if (qtd > 0) itens.push({ id, tom, texto: `${qtd} ${plural(qtd, um, varios)}`, destino, botao });
  };
  itens.push(...doEfi);
  add('promessas-hoje', 'erro', n('promessasHoje'), 'promessa vence hoje', 'promessas vencem hoje', '/promessas', 'Ver promessas');
  add('inadimplentes', 'erro', n('inadimplentes'), 'inadimplente há mais de 5 dias', 'inadimplentes há mais de 5 dias', '/inadimplentes', 'Ver inadimplentes');
  add('chamados', 'alerta', n('chamadosAbertos'), 'chamado aberto há mais de 24h', 'chamados abertos há mais de 24h', '/chamados', 'Ver chamados');
  add('conversas', 'alerta', n('conversasNaoLidas'), 'conversa sem resposta', 'conversas sem resposta', '/conversas', 'Ver conversas');
  add('promessas-amanha', 'info', n('promessasAmanha'), 'promessa vence amanhã', 'promessas vencem amanhã', '/promessas', 'Ver promessas');
  add('agendamentos', 'info', n('agendamentosHoje'), 'agendamento hoje', 'agendamentos hoje', '/agenda?aba=visitas', 'Ver agenda');
  add('instalacoes', 'info', n('instalacoesHoje'), 'instalação hoje', 'instalações hoje', '/agenda', 'Ver instalações');
  return itens.slice(0, MAX_PENDENCIAS);
}

// Caminho SVG da linha unica "online 24h" (e da area abaixo dela). Precisa de
// ao menos 2 pontos; senao null e a tela mostra o estado vazio.
export function caminhoLinha(serie, largura, altura, margem = 4) {
  const pts = (Array.isArray(serie) ? serie : []).map(p => (ehNumero(p) ? p : p?.v)).filter(ehNumero);
  if (pts.length < 2) return null;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const faixa = max - min || 1;
  const util = altura - margem * 2;
  const passo = largura / (pts.length - 1);
  const xy = pts.map((v, i) => [Number((i * passo).toFixed(1)), Number((margem + util - ((v - min) / faixa) * util).toFixed(1))]);
  const linha = xy.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
  const area = `${linha} L${xy[xy.length - 1][0]} ${altura} L0 ${altura} Z`;
  return { linha, area };
}

const REDE = {
  normal: { texto: 'Rede OK', tom: 'info' },
  instavel: { texto: 'Instável', tom: 'alerta' },
  manutencao: { texto: 'Manutenção', tom: 'alerta' },
  fibra_rompida: { texto: 'Fibra rompida', tom: 'erro' },
};

// Estado da rede que o bot conta ao cliente (situacaoRede do /api/status).
export function resumoRede(status) {
  if (!status || !status.situacaoRede) return { texto: SEM_DADO, tom: 'neutro' };
  return REDE[status.situacaoRede] || { texto: String(status.situacaoRede), tom: 'neutro' };
}

// Pilula do WhatsApp no topo (DESIGN.md, "WhatsApp do bot"). `null` = o
// /api/status ainda nao respondeu: conectando. Texto sempre junto da cor.
// Verde aqui e "o sistema esta de pe" — excecao escrita no DESIGN.md.
export function estadoWhatsapp(status) {
  if (!status) {
    return { tom: 'alerta', texto: 'WhatsApp conectando…', dica: 'Esperando o servidor responder. Clique para abrir a conexão.' };
  }
  return status.online
    ? { tom: 'ok', texto: 'WhatsApp conectado', dica: 'O bot está enviando. Clique para ver a conexão.' }
    : { tom: 'erro', texto: 'WhatsApp desconectado', dica: 'Nenhuma mensagem sai assim. Clique para reconectar pelo QR.' };
}

// Ctrl+K (Windows/Linux) ou Cmd+K (Mac).
export function ehAtalhoBusca(e) {
  return Boolean(e && (e.metaKey || e.ctrlKey) && String(e.key).toLowerCase() === 'k');
}

// Telas que filtram por POP (vieram do Cockpit): o seletor aparece em cima
// delas. /painel so por igualdade: equipe, cadastro e reajuste nao leem o POP.
// A fila de ocorrencias (E1) filtra pelo POP no servidor (`?pop=`); a configuracao dela nao.
const ROTAS_COM_POP = ['/painel/clientes', '/painel/rede'];
// As OS (E2) tambem (`?pop=` no servidor); a Minhas OS nao (sao as do tecnico, de qualquer POP dele).
const ROTAS_COM_POP_EXATAS = ['/painel/atendimento', '/painel/os'];
// A Rede virou tela unica (08/12/2026): o seletor vale nela inteira (a lista da
// OLT avisa quando ainda nao separa por POP).
export const temPop = (pathname) => {
  return pathname === '/painel'
    || ROTAS_COM_POP_EXATAS.includes(pathname)
    || ROTAS_COM_POP.some(r => pathname === r || pathname.startsWith(`${r}/`));
};
