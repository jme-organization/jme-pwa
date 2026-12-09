// src/components/acesso/PedirPermissao.jsx — o 403 de permissao vira conversa.
//
// O client.js avisa (evento) quando uma ESCRITA volta 403 precisa_permissao ou
// sem_permissao. Aqui abre o dialogo: diz o que faltou, em portugues, e — se o
// backend deixa — oferece "Pedir permissao" com um motivo. O pedido leva de
// volta exatamente `permissao`, `alvo` e `parametros` que vieram na recusa:
// e assim que o backend reconhece a proxima tentativa igual como aprovada.
import React, { useEffect, useRef, useState } from 'react';
import { api, EVENTO_PERMISSAO } from '../../api/client';
import { obterCatalogo } from '../../api/acesso';
import { useEu } from '../../contexts/AuthContext';
import { corpoPedido, ehPessoa, lerRecusa, MOTIVO_MIN } from '../../utils/acesso';
import { avisar } from '../../utils/toast';

export function PedirPermissao() {
  const eu = useEu();
  const [corpo, setCorpo] = useState(null);
  const [catalogo, setCatalogo] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const campo = useRef(null);

  useEffect(() => {
    const aoRecusar = (e) => {
      setCorpo(e.detail || null);
      setMotivo('');
      setErro('');
      setEnviando(false);
      // a frase fica melhor com a descricao do catalogo; sem ele, usa o id
      obterCatalogo().then(setCatalogo).catch(() => {});
    };
    window.addEventListener(EVENTO_PERMISSAO, aoRecusar);
    return () => window.removeEventListener(EVENTO_PERMISSAO, aoRecusar);
  }, []);

  useEffect(() => {
    if (!corpo) return undefined;
    const tecla = (e) => { if (e.key === 'Escape' && !enviando) setCorpo(null); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [corpo, enviando]);

  const recusa = lerRecusa(corpo, catalogo);
  if (!recusa) return null;

  // Emergencia e token antigo nao pedem (o backend responde 400): so pessoa.
  const podePedir = recusa.pedivel && ehPessoa(eu);
  const fechar = () => { if (!enviando) setCorpo(null); };

  const pedir = async (e) => {
    e.preventDefault();
    if (motivo.trim().length < MOTIVO_MIN) {
      setErro(`Escreva o motivo (pelo menos ${MOTIVO_MIN} letras).`);
      campo.current?.focus();
      return;
    }
    setEnviando(true);
    setErro('');
    try {
      await api.post('/api/permissoes/pedidos', corpoPedido(recusa, motivo));
      setCorpo(null);
      avisar('Pedido enviado. O dono recebe no WhatsApp; tente de novo quando ele aprovar.');
    } catch (err) {
      setErro(err.message || 'Não consegui enviar o pedido');
      setEnviando(false);
    }
  };

  return (
    <div className="modal-overlay modal-overlay--topo" onMouseDown={(e) => { if (e.target === e.currentTarget) fechar(); }}>
      <div className="modal-box modal-estreito" role="alertdialog" aria-modal="true" aria-labelledby="pedir-titulo" aria-describedby="pedir-frase">
        <div className="modal-title" id="pedir-titulo">Sem permissão</div>
        <p className="pedir-frase" id="pedir-frase">{recusa.frase}</p>
        {recusa.limite && <p className="dica mt-0 mb-3">{recusa.limite}</p>}

        {podePedir ? (
          <form onSubmit={pedir}>
            <div className="campo">
              <label className="rotulo" htmlFor="pedir-motivo">Por que você precisa?</label>
              <textarea
                id="pedir-motivo"
                ref={campo}
                className="entrada"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ex.: cliente pagou na sexta e só consegui lançar hoje"
                maxLength={500}
                autoFocus
              />
              <div className="dica">O dono vê o pedido no painel e recebe um aviso no WhatsApp.</div>
            </div>
            {erro && <div className="aviso aviso-erro mb-2" role="alert">{erro}</div>}
            <div className="modal-footer">
              <button type="button" className="btn" onClick={fechar} disabled={enviando}>Agora não</button>
              <button type="submit" className="btn btn-primario" disabled={enviando}>
                {enviando ? 'Enviando…' : 'Pedir permissão'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <p className="page-sub mt-0">
              {recusa.pedivel ? 'Esta entrada não pede permissão.' : 'Isto não se pede pelo painel.'} Fale com o dono.
            </p>
            <div className="modal-footer">
              <button type="button" className="btn btn-primario" onClick={fechar} autoFocus>Entendi</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
