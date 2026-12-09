// src/components/efi/ModalSubstituirCarne.jsx — trocar plano, valor ou vencimento do carne.
//
// O servidor simula (sem Efi) e diz o que cancela, o que fica e o que gera. O
// dono le tudo ANTES de confirmar. A `chave` nasce uma vez e vale no retry.
import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { PendenciasCarne } from './PendenciasCarne';
import { TabelaParcelas } from './TabelaParcelas';
import {
  MOTIVOS_TROCA, centavosParaCampo, corpoSubstituicao, diaValido, ehResultadoIncerto, fmtCentavos, mensagemErroEfi,
  novaChave, resumoSubstituicao, trocaIncompleta,
} from '../../utils/efi';

const ATRASO_MS = 400;
const OPCOES_PARCELAS = Array.from({ length: 11 }, (_, i) => i + 2);

function Lista({ titulo, itens, vazio }) {
  return (
    <div className="campo">
      <span className="rotulo">{titulo}</span>
      {itens.length === 0
        ? <div className="dica">{vazio}</div>
        : <ul className="pilha-fina">{itens.map(i => <li key={i} className="td-nome">Parcela {i}</li>)}</ul>}
    </div>
  );
}

// `inicial` (opcional): a troca ja decidida em outro lugar (a edicao do contrato
// na ficha, fatia A3, oferece a substituicao com motivo, plano/dia e parcelas;
// a A4 tambem o valor novo do contrato, em `valorCentavos`).
export function ModalSubstituirCarne({ carne, cliente, onClose, onTrocado, inicial = null }) {
  const [chave] = useState(() => novaChave());
  const [planos, setPlanos] = useState([]);
  const [motivo, setMotivo] = useState(inicial?.motivo || 'troca_plano');
  const [planoId, setPlanoId] = useState(inicial?.planoId || '');
  const [valorTexto, setValorTexto] = useState(() => centavosParaCampo(inicial?.valorCentavos));
  const [dia, setDia] = useState(inicial?.dia || '');
  const [parcelas, setParcelas] = useState(inicial?.parcelas || 12);
  const [sim, setSim] = useState(null);
  const [simulando, setSimulando] = useState(false);
  const [erroSim, setErroSim] = useState(null);
  const [trocando, setTrocando] = useState(false);
  const [erro, setErro] = useState(null);
  const [incerto, setIncerto] = useState(false);
  const [conferindo, setConferindo] = useState(false);
  const [pronto, setPronto] = useState(null);
  const contador = useRef(0);

  useEffect(() => {
    let vivo = true;
    api.get('/api/planos').then(r => { if (vivo) setPlanos((r?.planos || []).filter(p => p.ativo !== false)); }).catch(() => {});
    return () => { vivo = false; };
  }, []);

  // Troca de plano decidida na ficha junto com o dia (A3): o dia vai junto e aparece no formulario.
  const diaComPlano = motivo === 'troca_plano' && Boolean(inicial?.dia);
  const mostraDia = motivo === 'troca_vencimento' || diaComPlano;
  // Revisao do PR #50: com o valor do contrato vindo da ficha, o campo aparece em qualquer
  // motivo e o valor vai junto (senao a lista de cobranca espera um valor que o carne nao tem).
  const mostraValor = motivo === 'troca_preco' || Number.isInteger(inicial?.valorCentavos);
  const campos = { motivo, planoId, valorTexto: mostraValor ? valorTexto : '', diaVencimento: mostraDia ? dia : '', parcelas, comDia: diaComPlano };
  const incompleta = trocaIncompleta(campos);

  useEffect(() => {
    if (incompleta || pronto) { setSim(null); return undefined; }
    const minha = ++contador.current;
    setSimulando(true);
    const timer = setTimeout(async () => {
      try {
        const r = await api.post(`/api/efi/carne/${carne.id}/substituir/simular`, corpoSubstituicao({ ...campos, clienteId: cliente.id }));
        if (minha !== contador.current) return;
        setSim(r);
        setErroSim(null);
      } catch (e) {
        if (minha !== contador.current) return;
        setSim(null);
        setErroSim(mensagemErroEfi(e));
      }
      if (minha === contador.current) setSimulando(false);
    }, ATRASO_MS);
    return () => clearTimeout(timer);
    // `campos` e recriado a cada render; os valores abaixo sao o que importa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motivo, planoId, valorTexto, mostraValor, dia, parcelas, incompleta, pronto, carne.id, cliente.id]);

  const resumo = resumoSubstituicao(sim);
  const pode = Boolean(resumo) && !resumo.bloqueado && !simulando && !trocando && !incerto && !pronto;

  const trocar = async () => {
    setTrocando(true);
    setErro(null);
    try {
      const r = await api.post(`/api/efi/carne/${carne.id}/substituir`, corpoSubstituicao({ ...campos, chave, clienteId: cliente.id }), 90000);
      setPronto(r);
      onTrocado?.(r);
    } catch (e) {
      if (ehResultadoIncerto(e)) setIncerto(true);
      else setErro(mensagemErroEfi(e));
    }
    setTrocando(false);
  };

  const conferir = async () => {
    setConferindo(true);
    setErro(null);
    try {
      const r = await api.post(`/api/efi/reserva/${chave}/conferir`, {}, 60000);
      if (r?.encontrado) {
        setIncerto(false);
        setPronto(r);
        onTrocado?.(r);
      } else {
        setErro('A Efí não tem o carnê novo. O carnê antigo continua como estava, pode tentar de novo depois de fechar e abrir esta tela.');
      }
    } catch (e) {
      setErro(`Não consegui conferir: ${mensagemErroEfi(e)}`);
    }
    setConferindo(false);
  };

  const ocupado = trocando || conferindo;

  return (
    <div className="modal-overlay" onClick={ocupado ? undefined : onClose}>
      <div className="modal-box modal-grande" role="dialog" aria-modal="true" aria-labelledby="troca-titulo" onClick={e => e.stopPropagation()}>
        <div className="modal-title" id="troca-titulo">Trocar plano ou vencimento · {cliente.nome}</div>

        {pronto ? (
          <>
            <div className="aviso aviso-ok mb-3">
              <span className="aviso-corpo">
                Carnê trocado.
                <span className="aviso-detalhe">Se alguma parcela antiga não foi cancelada na Efí, ela aparece em "Precisa de você" no painel.</span>
              </span>
            </div>
            <div className="modal-footer"><button type="button" className="btn btn-primario" onClick={onClose}>Fechar</button></div>
          </>
        ) : (
          <>
            <div className="opcoes mb-3">
              {MOTIVOS_TROCA.map(m => (
                <button key={m.id} type="button" className={`opcao ${motivo === m.id ? 'opcao-ativa' : ''}`} aria-pressed={motivo === m.id} onClick={() => setMotivo(m.id)} disabled={ocupado}>
                  {m.rotulo}
                </button>
              ))}
            </div>

            <div className="grade-form">
              {motivo === 'troca_plano' && (
                <div className="campo">
                  <label className="rotulo" htmlFor="tr-plano">Novo plano</label>
                  <select id="tr-plano" className="entrada" value={planoId} onChange={e => setPlanoId(e.target.value)}>
                    <option value="">— escolha —</option>
                    {planos.map(p => <option key={p.id} value={p.id}>{p.nome} · {fmtCentavos(p.valor_centavos)}</option>)}
                  </select>
                </div>
              )}
              {mostraValor && (
                <div className="campo">
                  <label className="rotulo" htmlFor="tr-valor">{motivo === 'troca_preco' ? 'Novo valor (R$)' : 'Valor do contrato (R$)'}</label>
                  <input id="tr-valor" className="entrada" inputMode="decimal" value={valorTexto} placeholder="60,00" onChange={e => setValorTexto(e.target.value)} />
                </div>
              )}
              {mostraDia && (
                <div className="campo">
                  <label className="rotulo" htmlFor="tr-dia">Novo dia do vencimento</label>
                  <input id="tr-dia" className={`entrada ${diaComPlano && !diaValido(dia) ? 'entrada--erro' : ''}`.trim()} inputMode="numeric" value={dia} placeholder="10"
                    onChange={e => setDia(e.target.value)} aria-invalid={diaComPlano && !diaValido(dia) ? true : undefined} aria-describedby={diaComPlano && !diaValido(dia) ? 'tr-dia-erro' : undefined} />
                  {diaComPlano && !diaValido(dia) && <div id="tr-dia-erro" className="wiz-erro">Dia de 1 a 31.</div>}
                  <div className="dica">{diaComPlano ? 'A troca de plano também muda o dia (decidido na ficha).' : 'Mantém o valor do carnê atual.'}</div>
                </div>
              )}
              <div className="campo">
                <label className="rotulo" htmlFor="tr-parcelas">Parcelas do carnê novo</label>
                <select id="tr-parcelas" className="entrada" value={parcelas} onChange={e => setParcelas(Number(e.target.value))}>
                  {OPCOES_PARCELAS.map(n => <option key={n} value={n}>{n} parcelas</option>)}
                </select>
              </div>
            </div>

            {erroSim && <div className="aviso aviso-erro mb-3" role="alert">{erroSim}</div>}
            {simulando && !sim && <Spinner />}

            {resumo && (
              <>
                {resumo.aviso && <div className="aviso aviso-info mb-3">{resumo.aviso}</div>}
                <PendenciasCarne separadas={resumo.pendencias} confirmouSgp={false} onConfirmarSgp={() => {}} />
                <Lista titulo="Vai ser cancelado" itens={resumo.cancelar} vazio="Nenhuma parcela em aberto será cancelada." />
                <Lista titulo="Fica como está (vencidas e não pagas)" itens={resumo.manter} vazio="Nenhuma." />
                <span className="rotulo">Carnê novo</span>
                <TabelaParcelas linhas={resumo.gerar} />
              </>
            )}

            {incerto && (
              <div className="aviso aviso-alerta mt-3" role="alert">
                <span className="aviso-corpo">
                  Resultado incerto — conferir
                  <span className="aviso-detalhe">A Efí não respondeu com certeza. O carnê novo pode ter sido criado.</span>
                </span>
                <button type="button" className="btn btn-alerta" onClick={conferir} disabled={conferindo}>
                  {conferindo ? 'Conferindo…' : 'Conferir na Efí'}
                </button>
              </div>
            )}
            {erro && <div className="aviso aviso-erro mt-3" role="alert">{erro}</div>}

            <div className="modal-footer">
              <button type="button" className="btn" onClick={onClose} disabled={ocupado}>Cancelar</button>
              <button type="button" className="btn btn-alerta" onClick={trocar} disabled={!pode}>
                {trocando ? 'Trocando…' : 'Trocar carnê'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
