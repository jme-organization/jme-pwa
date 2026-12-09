// src/components/cadastro/CamposMotivo.jsx — motivo (lista do backend) + observacao.
//
// A lista e nossa (o SGP nao tem motivo cadastrado): GET /api/cadastro/motivos,
// filtrada pelos que servem para o status de destino. Sem a lista, nao da para
// mudar status (o backend exige motivo): a folha mostra o erro e "Tentar de novo".
import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { motivosPara } from '../../utils/cadastro';

export function useMotivos() {
  const [leitura, setLeitura] = useState({ motivos: null, erro: '' });
  const [rodada, setRodada] = useState(0);
  useEffect(() => {
    let vivo = true;
    api.get('/api/cadastro/motivos')
      .then((r) => { if (vivo) setLeitura({ motivos: Array.isArray(r?.motivos) ? r.motivos : [], erro: '' }); })
      .catch((e) => { if (vivo) setLeitura({ motivos: null, erro: e?.message || 'Não consegui ler os motivos.' }); });
    return () => { vivo = false; };
  }, [rodada]);
  const tentar = useCallback(() => { setLeitura({ motivos: null, erro: '' }); setRodada((r) => r + 1); }, []);
  return { ...leitura, tentar };
}

export function CamposMotivo({ para, motivos, erro, tentar, motivoId, onMotivo, observacao, onObservacao }) {
  const lista = motivosPara(motivos, para);
  return (
    <>
      <div className="campo">
        <label className="rotulo" htmlFor="cad-motivo">Motivo (obrigatório)</label>
        {erro ? (
          <div className="aviso aviso-erro" role="alert">
            <span className="aviso-corpo">{erro}</span>
            <button type="button" className="btn btn-fantasma acao-atualizar" onClick={tentar}>Tentar de novo</button>
          </div>
        ) : (
          <select
            id="cad-motivo" className="entrada" value={motivoId}
            disabled={!motivos} onChange={(e) => onMotivo(e.target.value)}
          >
            <option value="">{motivos ? 'Escolha o motivo…' : 'Carregando motivos…'}</option>
            {lista.map((m) => <option key={m.id} value={m.id}>{m.descricao || m.id}</option>)}
          </select>
        )}
      </div>
      <div className="campo">
        <label className="rotulo" htmlFor="cad-obs">Observação (opcional)</label>
        <textarea
          id="cad-obs" className="entrada acao-motivo" rows={2} maxLength={500}
          value={observacao} onChange={(e) => onObservacao(e.target.value)}
          placeholder="Fica no histórico do contrato."
        />
      </div>
    </>
  );
}
