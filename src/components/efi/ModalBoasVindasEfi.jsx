// src/components/efi/ModalBoasVindasEfi.jsx — previa e envio das 4 mensagens de boas-vindas com o carne.
import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { Recado } from '../ficha/Recado';
import { bloqueiosBoasVindas, codigoDoErro, mensagensBoasVindas, mensagemErroEfi, resumoEnvioBoasVindas } from '../../utils/efi';

export function ModalBoasVindasEfi({ cliente, onClose }) {
  const [previa, setPrevia] = useState(null);
  const [erroPrevia, setErroPrevia] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState(null);
  const [jaEnviada, setJaEnviada] = useState(false);
  const [confirmaReenvio, setConfirmaReenvio] = useState(false);
  const [resultado, setResultado] = useState(null);

  const carregar = useCallback(async () => {
    setErroPrevia(null);
    try {
      setPrevia(await api.post('/api/boas-vindas/efi/previa', { cliente_id: cliente.id }));
    } catch (e) {
      setErroPrevia(e.message || 'Não consegui montar a prévia.');
    }
  }, [cliente.id]);

  useEffect(() => { carregar(); }, [carregar]);

  const enviar = async (reenviar) => {
    setEnviando(true);
    setMsg(null);
    try {
      const r = await api.post('/api/boas-vindas/efi/enviar', { cliente_id: cliente.id, reenviar }, 120000);
      setResultado(r);
      setJaEnviada(false);
      setConfirmaReenvio(false);
    } catch (e) {
      const codigo = codigoDoErro(e);
      if (e.status === 409 && codigo === 'ja_enviada') {
        setJaEnviada(true);
      } else if (e.status === 409 && codigo === 'em_andamento') {
        setMsg({ ok: false, txt: 'Já tem um envio em andamento para este cliente. Aguarde alguns minutos.' });
      } else if (e.status === 422 && Array.isArray(e.corpo?.bloqueios)) {
        setMsg({ ok: false, txt: bloqueiosBoasVindas(e.corpo).join(' ') });
      } else {
        setMsg({ ok: false, txt: mensagemErroEfi(e) });
      }
    }
    setEnviando(false);
  };

  const mensagens = mensagensBoasVindas(previa);
  const bloqueios = bloqueiosBoasVindas(previa);
  const envio = resumoEnvioBoasVindas(resultado);

  return (
    <div className="modal-overlay" onClick={enviando ? undefined : onClose}>
      <div className="modal-box modal-grande" role="dialog" aria-modal="true" aria-labelledby="bv-efi-titulo" onClick={e => e.stopPropagation()}>
        <div className="modal-title" id="bv-efi-titulo">Boas-vindas com carnê · {cliente.nome}</div>

        {resultado ? (
          <div className="pilha-fina">
            <div className="aviso aviso-ok">Boas-vindas enviadas pelo WhatsApp.</div>
            {envio.map(i => (
              <div key={i.rotulo} className={`aviso ${i.ok ? 'aviso-ok' : 'aviso-alerta'}`}>
                {i.rotulo}: {i.ok ? 'enviado' : `não foi enviado${i.erro ? ` (${i.erro})` : ''}`}
              </div>
            ))}
          </div>
        ) : erroPrevia ? (
          <div className="aviso aviso-erro">
            <span className="aviso-corpo">{erroPrevia}</span>
            <button type="button" className="btn btn-fantasma btn-pequeno" onClick={carregar}>Tentar de novo</button>
          </div>
        ) : !previa ? (
          <Spinner />
        ) : bloqueios.length > 0 ? (
          <div className="aviso aviso-erro" role="alert">
            <span className="aviso-corpo">Não dá para enviar ainda.<span className="aviso-detalhe">{bloqueios.join(' ')}</span></span>
          </div>
        ) : (
          <>
            <div className="dica mb-2">As 4 mensagens saem separadas, nesta ordem, pelo WhatsApp da empresa.</div>
            <div className="pilha-fina">
              {mensagens.map(m => (
                <div key={m.chave} className="balao balao-saida">
                  <span className="rotulo">{m.rotulo}</span>
                  <span className="balao-texto">{m.texto}</span>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="mt-3"><Recado msg={msg} /></div>

        {jaEnviada && !resultado && (
          <div className="aviso aviso-alerta mb-2" role="alert">
            <span className="aviso-corpo">
              Estas boas-vindas já foram enviadas a este cliente.
              {confirmaReenvio && <span className="aviso-detalhe">Confirma enviar tudo de novo? O cliente recebe as mensagens outra vez.</span>}
            </span>
          </div>
        )}

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={enviando}>{resultado ? 'Fechar' : 'Cancelar'}</button>
          {!resultado && previa && bloqueios.length === 0 && (
            jaEnviada ? (
              confirmaReenvio ? (
                <button type="button" className="btn btn-alerta" onClick={() => enviar(true)} disabled={enviando}>
                  {enviando ? 'Enviando…' : 'Sim, reenviar'}
                </button>
              ) : (
                <button type="button" className="btn btn-alerta" onClick={() => setConfirmaReenvio(true)}>Reenviar</button>
              )
            ) : (
              <button type="button" className="btn btn-primario" onClick={() => enviar(false)} disabled={enviando}>
                {enviando ? 'Enviando…' : 'Enviar'}
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}
