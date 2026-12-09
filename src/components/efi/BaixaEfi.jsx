// src/components/efi/BaixaEfi.jsx — "Dar baixa tambem na Efi" na baixa manual.
//
// So aparece para cliente com carne Efi e so se achar UMA parcela aberta do mes.
// Vem marcado, o dono desmarca. Quem manda `efi_parcela` e o painel, depois da
// confirmacao do dono: o servidor nunca escolhe a parcela sozinho.
import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { cicloDeRef, escolherParcelaDoCiclo, textoBaixaEfi } from '../../utils/efi';

export function BaixaEfi({ clienteId, referencia, onChange }) {
  const [parcela, setParcela] = useState(null);
  const [marcado, setMarcado] = useState(true);
  const [carregando, setCarregando] = useState(true);
  const [multiplas, setMultiplas] = useState(false);

  useEffect(() => {
    const ciclo = cicloDeRef(referencia);
    if (!ciclo) { setCarregando(false); return undefined; }
    let vivo = true;
    setCarregando(true);
    api.get(`/api/efi/cliente/${clienteId}/parcela-do-ciclo?ciclo=${ciclo}`)
      .then((r) => {
        if (!vivo) return;
        const p = escolherParcelaDoCiclo(r);
        setParcela(p);
        setMultiplas(!p && Array.isArray(r?.parcelas) && r.parcelas.length > 1);
        setMarcado(true);
        onChange(p);
      })
      .catch(() => { if (vivo) { setParcela(null); onChange(null); } })
      .finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
    // onChange vem do pai e muda a cada render; so a referencia e o cliente refazem a busca.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteId, referencia]);

  const alternar = (valor) => {
    setMarcado(valor);
    onChange(valor ? parcela : null);
  };

  if (carregando) return <div className="dica mb-2">Procurando a parcela da Efí…</div>;
  if (multiplas) {
    return <div className="aviso aviso-alerta mb-2">Há mais de uma parcela da Efí aberta neste mês. A baixa será só no painel.</div>;
  }
  if (!parcela) return null;

  return (
    <div className="aviso aviso-info mb-2">
      <label className="marcavel">
        <input type="checkbox" checked={marcado} onChange={e => alternar(e.target.checked)} />
        {textoBaixaEfi(parcela)}
      </label>
    </div>
  );
}
