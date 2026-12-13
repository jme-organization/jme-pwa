// src/components/os/RedeDaOs.jsx — acoes de rede da fase D dentro da gaveta da
// OS (fatia E4), levando `os_id` em cada escrita.
//
// O backend (`GET /api/atendimento/os/:id`, PR #37) devolve `os.sgp_contrato_id`
// ja resolvido (nunca o id interno cru). Usamos esse campo primeiro — assim o
// tecnico sem `clientes.ver` ve o bloco de rede direto.
// Fallback so quando `os.sgp_contrato_id` vier ausente (`undefined`, backend
// antigo): tenta `os.contrato_id` e, se der 404 com `clientes.ver`, consulta
// `GET /api/cadastro/contratos/:id` uma vez, descartando a resposta se a OS
// mudar ou desmontar antes dela voltar. Sem SGP ou sem rota de rede: o bloco some.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { ConexaoAgora } from '../acoes/ConexaoAgora';

export function RedeDaOs({ os, podeClientesVer = false, onAcaoEnviada }) {
  const sgpDaOs = os?.sgp_contrato_id !== undefined && os?.sgp_contrato_id !== null
    ? String(os.sgp_contrato_id).trim()
    : '';
  const sgpAusente = os?.sgp_contrato_id === undefined;
  const inicial = sgpDaOs || (os?.contrato_id ? String(os.contrato_id).trim() : '');

  // Fallback resolvido (so backend antigo sem `os.sgp_contrato_id`), preso ao os.id.
  const [fallback, setFallback] = useState({ osId: null, contratoId: '' });
  const osIdAtual = useRef(os?.id ?? null);
  osIdAtual.current = os?.id ?? null;
  const estadoEfeito = useRef({ osId: os?.id ?? null, vivo: true, buscou: false });

  useEffect(() => {
    const alvo = { osId: os?.id ?? null, vivo: true, buscou: false };
    estadoEfeito.current = alvo;
    return () => { alvo.vivo = false; };
  }, [os?.id, os?.contrato_id, sgpDaOs]);

  const resolverSgp = useCallback(() => {
    if (!sgpAusente || !podeClientesVer || !os?.contrato_id) return;
    const alvo = estadoEfeito.current;
    if (!alvo.vivo || alvo.buscou || alvo.osId !== os.id) return;
    alvo.buscou = true;
    const idPedido = os.id;
    const contratoPedido = String(os.contrato_id).trim();
    api.get(`/api/cadastro/contratos/${encodeURIComponent(contratoPedido)}`)
      .then((r) => {
        if (!alvo.vivo || osIdAtual.current !== idPedido) return;
        const sgpId = r?.contrato?.sgp_contrato_id;
        const limpo = sgpId !== undefined && sgpId !== null ? String(sgpId).trim() : '';
        if (limpo && limpo !== contratoPedido) {
          setFallback({ osId: idPedido, contratoId: limpo });
        }
      })
      .catch(() => { /* contrato sem SGP ou sem acesso: o bloco segue oculto */ });
  }, [sgpAusente, podeClientesVer, os?.id, os?.contrato_id]);

  const contratoRedeId = sgpDaOs || (fallback.osId === os?.id && fallback.contratoId ? fallback.contratoId : inicial);

  if (!os?.em_aberto || !contratoRedeId) return null;
  return (
    <ConexaoAgora
      key={`${os.id}:${contratoRedeId}`}
      contratoId={contratoRedeId}
      osId={os.id}
      onAcaoEnviada={onAcaoEnviada}
      onNaoEncontrado={sgpAusente ? resolverSgp : null}
    />
  );
}
