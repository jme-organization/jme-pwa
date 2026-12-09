// src/utils/conexaoWhatsapp.js
//
// O que o painel mostra quando o WhatsApp esta fora. Os campos vem de /api/status
// e sao ADICIONADOS pelo backend (ultimoMotivoDesconexao, foraHaMinutos,
// versaoProtocoloRecusada). Backend antigo nao manda nenhum deles: tudo aqui
// tolera ausencia e devolve null em vez de "undefined" na tela.

export function formatarDuracaoMin(min) {
  if (typeof min !== 'number' || !Number.isFinite(min) || min < 0) return null;
  if (min < 1) return 'menos de 1 minuto';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) {
    const m = min % 60;
    return m ? `${h}h ${m}min` : `${h}h`;
  }
  const d = Math.floor(h / 24);
  return `${d} ${d === 1 ? 'dia' : 'dias'} e ${h % 24}h`;
}

// null = nada a mostrar (conectado, ou backend antigo sem os campos).
export function resumoQueda(status) {
  if (!status || status.online) return null;
  const motivo = typeof status.ultimoMotivoDesconexao === 'string' && status.ultimoMotivoDesconexao.trim()
    ? status.ultimoMotivoDesconexao.trim()
    : null;
  const foraHa = formatarDuracaoMin(status.foraHaMinutos);
  const versaoRecusada = status.versaoProtocoloRecusada === true;
  if (!motivo && !foraHa && !versaoRecusada) return null;
  return { motivo, foraHa, versaoRecusada };
}
