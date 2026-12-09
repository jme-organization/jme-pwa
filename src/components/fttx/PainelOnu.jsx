// src/components/fttx/PainelOnu.jsx
// A ONU escolhida: o que se sabe dela, e o que da pra fazer com ela.
//
// A confirmacao do desautorizar mora AQUI dentro, e nao num modal, porque o
// dono precisa continuar vendo de qual ONU se trata enquanto digita. O acidente
// que isso evita e clicar na linha vizinha numa tabela de 414.
import React, { useRef, useState } from 'react';
import { Sinal, CelulaCliente } from './sinal';
import { Diagnostico } from './Diagnostico';
import { usePode } from '../../contexts/AuthContext';
import { criarGuardaChave, motivoValido, MOTIVO_MAX } from '../../utils/acoesRede';

// O motivo vai em toda operacao: obrigatorio no desautorizar (3 a 200 letras,
// conferido no backend da fase D), opcional no reiniciar. O backend antigo
// ignora o campo.
// `semCabecalho`: dentro da gaveta da ONU (tela Rede) o nome e o sinal ja estao no topo da gaveta.
export function PainelOnu({ onu, escritaHabilitada, onOperar, ocupado, semCabecalho = false }) {
  // null | 'resetar' | 'desautorizar'
  const [confirmando, setConfirmando] = useState(null);
  const [texto, setTexto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  // Uma chave por confirmacao aberta; reusada so se esta mesma confirmacao
  // for reenviada depois de falhar (erro de rede, timeout).
  const guarda = useRef(null);
  const pode = usePode();
  const podeReset = pode('rede.reset_onu');
  const podeDesautorizar = pode('rede.desautorizar_onu');

  if (!onu) return null;

  const fim = String(onu.phy_addr || '').slice(-4).toUpperCase();
  const podeConfirmar = texto.trim().toUpperCase() === fim && motivoValido(motivo);

  const abrirConfirma = (comando) => { guarda.current = criarGuardaChave(); setConfirmando(comando); };
  const fecharConfirma = () => { guarda.current = null; setConfirmando(null); setTexto(''); setMotivo(''); };

  // Fecha so no sucesso: falhou, a confirmacao fica aberta e o retry usa a mesma chave.
  const enviar = async (comando, confirmacao) => {
    if (enviando || !guarda.current) return;
    const chave = guarda.current.para(`${comando}|${onu.id}|${onu.phy_addr}`);
    setEnviando(true);
    const r = await onOperar(comando, onu, confirmacao, motivo.trim(), chave);
    setEnviando(false);
    if (r?.ok === false) {
      if (r.codigo === 'chave_reutilizada') guarda.current?.renovar();
      return;
    }
    fecharConfirma();
  };

  const desautorizar = () => enviar('desautorizar', texto.trim().toUpperCase());
  const reiniciar = () => enviar('resetar', undefined);

  return (
    <div className={semCabecalho ? undefined : 'card card-pad mb-3'}>
      {!semCabecalho && (
        <>
          <div className="card-cab">
            <div className="card-titulo">
              <CelulaCliente cliente={onu._cliente} />
            </div>
            <Sinal rx={onu.info_rx} />
          </div>

          <div className="secao-rotulo">Serial</div>
          <div className="td-mono mb-2">{onu.phy_addr}</div>

          <div className="onu-barra">
            <span className="onu-contagem">PON {onu.slot}/{onu.pon}</span>
            <span className="onu-contagem">VLAN {onu.vlan}</span>
            <span className="onu-contagem">{onu.mode}</span>
            {onu.login && <span className="onu-contagem">login {onu.login}</span>}
            {onu.description && <span className="onu-contagem td-corta">{onu.description}</span>}
          </div>
        </>
      )}

      {/* O diagnostico e leitura: aparece mesmo com a escrita desligada, porque
          saber por que o cliente caiu nao depende de poder mexer na ONU. */}
      <Diagnostico onu={onu} key={onu.id} />

      {!escritaHabilitada && (
        <div className="aviso aviso-info mt-2">
          A operação de ONU está desligada no servidor. Só dá para consultar.
        </div>
      )}

      {escritaHabilitada && !confirmando && (podeReset || podeDesautorizar) && (
        <div className="page-acoes mt-2">
          {/* Reset e reversivel: o aparelho reinicia e volta. Por isso laranja
              (reversivel, DESIGN.md), nao vermelho — a cor diz a consequencia. */}
          {podeReset && (
            <button
              className="btn btn-suspende btn-pequeno"
              disabled={ocupado}
              onClick={() => abrirConfirma('resetar')}
            >
              Reiniciar ONU
            </button>
          )}
          {podeDesautorizar && (
            <button
              className="btn btn-perigo btn-pequeno"
              disabled={ocupado}
              onClick={() => abrirConfirma('desautorizar')}
            >
              Desautorizar
            </button>
          )}
        </div>
      )}

      {confirmando === 'resetar' && (
        <div className="onu-confirma">
          <div className="onu-confirma-alvo">
            A ONU reinicia e o cliente fica fora de 1 a 3 minutos. Volta sozinha.
          </div>
          <div className="onu-confirma-linha">
            <div className="campo onu-confirma-campo">
              <label className="rotulo" htmlFor="onu-motivo-reset">Motivo (opcional)</label>
              <input
                id="onu-motivo-reset"
                className="entrada"
                value={motivo}
                maxLength={MOTIVO_MAX}
                onChange={e => setMotivo(e.target.value)}
                placeholder="Ex.: cliente sem navegar"
              />
            </div>
            <button className="btn btn-suspende btn-pequeno" disabled={ocupado || enviando} onClick={reiniciar}>
              Reiniciar ONU
            </button>
            <button className="btn btn-fantasma btn-pequeno" onClick={fecharConfirma}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {confirmando === 'desautorizar' && (
        <div className="onu-confirma">
          <div className="onu-confirma-alvo">
            Isto derruba o serviço desta ONU.
            {onu._cliente?.estado === 'casado' ? ` Cliente: ${onu._cliente.nome}.` : ' Sem cliente identificado.'}
          </div>
          <div className="onu-confirma-linha">
            <div className="campo onu-confirma-campo">
              <label className="rotulo" htmlFor="onu-motivo-desaut">Motivo (obrigatório)</label>
              <input
                id="onu-motivo-desaut"
                className="entrada"
                value={motivo}
                maxLength={MOTIVO_MAX}
                onChange={e => setMotivo(e.target.value)}
                placeholder="Ex.: cliente cancelou"
                autoFocus
              />
            </div>
            <div className="campo onu-confirma-campo">
              <label className="rotulo" htmlFor="onu-confirma-serial">Digite os 4 últimos do serial ({fim.length === 4 ? '••••' : '—'})</label>
              <input
                id="onu-confirma-serial"
                className="entrada"
                value={texto}
                onChange={e => setTexto(e.target.value)}
                placeholder={fim.replace(/./g, '•')}
              />
            </div>
            <button className="btn btn-perigo btn-pequeno" disabled={!podeConfirmar || ocupado || enviando} onClick={desautorizar}>
              Desautorizar
            </button>
            <button className="btn btn-fantasma btn-pequeno" onClick={fecharConfirma}>
              Cancelar
            </button>
          </div>
          <div className="dica mt-1">
            Motivo de 3 a 200 letras: fica na auditoria. O SGP costuma demorar e responder erro mesmo quando funciona. O painel confere
            sozinho se a ONU saiu e avisa — o comando não é reenviado.
          </div>
        </div>
      )}
    </div>
  );
}
