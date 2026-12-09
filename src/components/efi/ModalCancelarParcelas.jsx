// src/components/efi/ModalCancelarParcelas.jsx — cancelar as parcelas futuras do cliente (simular -> confirmar).
// Definitivo: botao vermelho. Nao cancela o cliente no painel (e outro ato).
// Fatia A4: com `competencias` (AAAA-MM) + motivo 'isencao', so as parcelas em
// aberto DESSES meses (isencao do contrato) — o resto do carne fica.
import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { mensagemErroEfi, resumoCancelamento, resumoResultadoCancelamento, fmtCompetencia } from '../../utils/efi';

export function ModalCancelarParcelas({ cliente, onClose, onCancelado, competencias = null, motivo = null }) {
  const filtro = Array.isArray(competencias) && competencias.length ? { competencias, motivo: motivo || 'isencao' } : null;
  const chaveFiltro = filtro ? filtro.competencias.join(',') : '';
  const [sim, setSim] = useState(null);
  const [erroSim, setErroSim] = useState(null);
  const [cancelando, setCancelando] = useState(false);
  const [erro, setErro] = useState(null);
  const [resultado, setResultado] = useState(null);

  useEffect(() => {
    let vivo = true;
    api.post(`/api/efi/cliente/${cliente.id}/cancelar-parcelas/simular`, filtro || {})
      .then(r => { if (vivo) setSim(r); })
      .catch(e => { if (vivo) setErroSim(mensagemErroEfi(e)); });
    return () => { vivo = false; };
    // `filtro` e recriado a cada render; `chaveFiltro` e o que importa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cliente.id, chaveFiltro]);

  const resumo = resumoCancelamento(sim);

  const confirmar = async () => {
    setCancelando(true);
    setErro(null);
    try {
      const r = await api.post(`/api/efi/cliente/${cliente.id}/cancelar-parcelas`, { confirmar: true, ...(filtro || {}) }, 90000);
      setResultado(r);
      onCancelado?.(r);
    } catch (e) {
      setErro(mensagemErroEfi(e));
    }
    setCancelando(false);
  };

  const linhas = resumoResultadoCancelamento(resultado);

  return (
    <div className="modal-overlay" onClick={cancelando ? undefined : onClose}>
      <div className="modal-box modal-grande" role="dialog" aria-modal="true" aria-labelledby="canc-titulo" onClick={e => e.stopPropagation()}>
        <div className="modal-title" id="canc-titulo">{filtro ? 'Cancelar parcelas dos meses isentos' : 'Cancelar parcelas futuras'} · {cliente.nome}</div>
        {filtro && <p className="cli-nota">Só as parcelas em aberto de {filtro.competencias.map(fmtCompetencia).join(', ')}. As outras parcelas do carnê continuam valendo.</p>}

        {resultado ? (
          <div className="pilha-fina">
            {linhas.map(l => (
              <div key={l.id} className={`aviso ${l.erro || l.falhas ? 'aviso-alerta' : 'aviso-ok'}`}>
                <span className="aviso-corpo">
                  {l.erro ? `Carnê não foi tocado: ${l.erro}` : `${l.cancelados} parcela(s) cancelada(s)`}
                  {l.falhas > 0 && <span className="aviso-detalhe">{l.falhas} não cancelou na Efí. O alerta foi aberto no painel, em Precisa de você.</span>}
                </span>
              </div>
            ))}
            <div className="dica">O cliente continua cadastrado no painel. Cancelar o cliente é outro passo.</div>
          </div>
        ) : erroSim ? (
          <div className="aviso aviso-erro" role="alert">{erroSim}</div>
        ) : !resumo ? (
          <Spinner />
        ) : resumo.total === 0 || resumo.total === null ? (
          <div className="vazio vazio-curto">
            {filtro ? 'Nenhuma parcela em aberto nesses meses' : 'Nenhuma parcela futura para cancelar'}
            <span className="vazio-dica">{filtro ? 'Parcela já paga ou já cancelada não entra.' : 'Só entram parcelas de hoje em diante e ainda não pagas.'}</span>
          </div>
        ) : (
          <>
            {resumo.aviso && <div className="aviso aviso-alerta mb-3">{resumo.aviso}</div>}
            {resumo.carnes.map(c => (
              <div key={c.id} className="campo">
                <span className="rotulo">Vai ser cancelado ({c.cancelar.length})</span>
                <ul className="pilha-fina">{c.cancelar.map(i => <li key={i} className="td-nome">Parcela {i}</li>)}</ul>
                {c.manterVencidas.length > 0 && (
                  <div className="dica">Vencidas e não pagas, ficam em aberto: {c.manterVencidas.map(i => `parcela ${i}`).join('; ')}.</div>
                )}
              </div>
            ))}
          </>
        )}

        {erro && <div className="aviso aviso-erro mt-3" role="alert">{erro}</div>}

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={cancelando}>{resultado ? 'Fechar' : 'Voltar'}</button>
          {!resultado && resumo && resumo.total > 0 && (
            <button type="button" className="btn btn-perigo" onClick={confirmar} disabled={cancelando}>
              {cancelando ? 'Cancelando…' : `Cancelar ${resumo.total} ${resumo.total === 1 ? 'parcela' : 'parcelas'}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
