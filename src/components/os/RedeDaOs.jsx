// src/components/os/RedeDaOs.jsx — acoes de rede da fase D dentro da gaveta da
// OS (fatia E4), levando `os_id` em cada escrita.
//
// O backend (`services/redeOs.js`) casa a acao pelo `sgp_contrato_id` do
// contrato da OS (nunca pelo nosso id cru). Quando `os.contrato_id` ja e o id
// do SGP (contratos importados), `GET /api/rede/servico/:id` responde de cara.
// Se devolver 404 (contrato criado no wizard ja ligado ao SGP) e a pessoa tem
// `clientes.ver`, consultamos `GET /api/cadastro/contratos/:id` uma vez para
// achar o `sgp_contrato_id`. Sem SGP ou sem rota de rede: o bloco some.
import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { ConexaoAgora } from '../acoes/ConexaoAgora';

export function RedeDaOs({ os, podeClientesVer = false, onAcaoEnviada }) {
  const inicial = os?.sgp_contrato_id ? String(os.sgp_contrato_id) : (os?.contrato_id ? String(os.contrato_id) : '');
  const [contratoRedeId, setContratoRedeId] = useState(inicial);
  const [buscouSgp, setBuscouSgp] = useState(Boolean(os?.sgp_contrato_id));

  useEffect(() => {
    setContratoRedeId(inicial);
    setBuscouSgp(Boolean(os?.sgp_contrato_id));
  }, [os?.id, inicial, os?.sgp_contrato_id]);

  const resolverSgp = useCallback(() => {
    if (buscouSgp || !podeClientesVer || !os?.contrato_id) return;
    setBuscouSgp(true);
    api.get(`/api/cadastro/contratos/${encodeURIComponent(os.contrato_id)}`)
      .then((r) => {
        const sgpId = r?.contrato?.sgp_contrato_id;
        if (sgpId !== undefined && sgpId !== null && String(sgpId).trim() && String(sgpId).trim() !== String(os.contrato_id)) {
          setContratoRedeId(String(sgpId).trim());
        }
      })
      .catch(() => { /* contrato sem SGP ou sem acesso: o bloco segue oculto */ });
  }, [buscouSgp, podeClientesVer, os?.contrato_id]);

  if (!os?.em_aberto || !contratoRedeId) return null;
  return (
    <ConexaoAgora
      key={`${os.id}:${contratoRedeId}`}
      contratoId={contratoRedeId}
      osId={os.id}
      onAcaoEnviada={onAcaoEnviada}
      onNaoEncontrado={resolverSgp}
    />
  );
}
