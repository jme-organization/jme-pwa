// src/components/efi/ModalGerarCarne.jsx — gerar o carne Efi de um cliente.
//
// Fluxo: escolhe plano/valor/parcelas -> o servidor SIMULA a cada mudanca (sem
// chamar a Efi) -> o dono ve as parcelas e o que trava -> gera.
// A `chave` (uuid) nasce UMA vez quando o modal abre e e reusada no retry: e ela
// que impede carne em dobro se a resposta se perder no caminho.
import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { PendenciasCarne } from './PendenciasCarne';
import { TabelaParcelas } from './TabelaParcelas';
import { ModalBoasVindasEfi } from './ModalBoasVindasEfi';
import {
  centavosParaCampo, corpoSimulacao, ehResultadoIncerto, fmtDataISO, linhasParcelas,
  mensagemErroEfi, novaChave, podeGerarCarne, separarPendencias, codigoDoErro, fmtCentavos,
} from '../../utils/efi';

const ATRASO_MS = 400;
const OPCOES_PARCELAS = Array.from({ length: 11 }, (_, i) => i + 2);

export function ModalGerarCarne({ cliente, onClose, onGerado }) {
  const [chave, setChave] = useState(() => novaChave());
  const [planos, setPlanos] = useState(null);
  const [planoId, setPlanoId] = useState(cliente.plano_id || '');
  const [valorTexto, setValorTexto] = useState('');
  const [parcelas, setParcelas] = useState(12);
  const [semCarneSgp, setSemCarneSgp] = useState(false);

  const [simulacao, setSimulacao] = useState(null);
  const [simulando, setSimulando] = useState(false);
  const [erroSimulacao, setErroSimulacao] = useState(null);

  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState(null);
  const [incerto, setIncerto] = useState(false);
  const [conferindo, setConferindo] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [verBoasVindas, setVerBoasVindas] = useState(false);
  const contador = useRef(0);

  // Planos ativos; o do cliente (se houver) ja vem escolhido com o valor dele.
  useEffect(() => {
    let vivo = true;
    api.get('/api/planos')
      .then((r) => {
        if (!vivo) return;
        const ativos = (r?.planos || []).filter(p => p.ativo !== false);
        setPlanos(ativos);
        const doCliente = ativos.find(p => p.id === cliente.plano_id);
        if (doCliente) setValorTexto(centavosParaCampo(doCliente.valor_centavos));
        else setPlanoId('');
      })
      .catch(() => { if (vivo) setPlanos([]); });
    return () => { vivo = false; };
  }, [cliente.plano_id]);

  // Simula a cada mudanca (com atraso). Resposta velha nunca sobrescreve a nova.
  useEffect(() => {
    if (planos === null || resultado) return undefined;
    const minha = ++contador.current;
    setSimulando(true);
    const timer = setTimeout(async () => {
      try {
        const sim = await api.post('/api/efi/carne/simular', corpoSimulacao({
          clienteId: cliente.id, planoId, valorTexto, parcelas, semCarneSgp,
        }));
        if (minha !== contador.current) return;
        setSimulacao(sim);
        setErroSimulacao(null);
      } catch (e) {
        if (minha !== contador.current) return;
        setSimulacao(null);
        setErroSimulacao(e.message || 'Não consegui simular.');
      }
      if (minha === contador.current) setSimulando(false);
    }, ATRASO_MS);
    return () => clearTimeout(timer);
  }, [planos, planoId, valorTexto, parcelas, semCarneSgp, cliente.id, resultado]);

  const escolherPlano = (id) => {
    setPlanoId(id);
    const p = (planos || []).find(x => x.id === id);
    if (p) setValorTexto(centavosParaCampo(p.valor_centavos));
  };

  const separadas = separarPendencias(simulacao?.pendencias);
  const pode = podeGerarCarne({ simulacao, simulando, gerando, resultado, erroSimulacao }) && !incerto;

  const gerar = async () => {
    setGerando(true);
    setErro(null);
    try {
      const corpo = { ...corpoSimulacao({ clienteId: cliente.id, planoId, valorTexto, parcelas, semCarneSgp }), chave, motivo: 'novo' };
      const carne = await api.post('/api/efi/carne', corpo, 60000);
      setResultado(carne);
      onGerado?.(carne);
    } catch (e) {
      if (ehResultadoIncerto(e)) {
        setIncerto(true);
      } else {
        if (e.status === 422 && Array.isArray(e.corpo?.pendencias)) {
          setSimulacao(s => (s ? { ...s, pendencias: e.corpo.pendencias, bloqueado: true } : s));
        }
        setErro(mensagemErroEfi(e));
      }
    }
    setGerando(false);
  };

  // Procura na Efi pela chave (nunca cria). Achou: pronto. Nao achou: a reserva
  // morreu, entao a proxima tentativa usa chave nova.
  const conferir = async () => {
    setConferindo(true);
    setErro(null);
    try {
      const r = await api.post(`/api/efi/reserva/${chave}/conferir`, {}, 60000);
      if (r?.encontrado && r.carne) {
        setIncerto(false);
        setResultado(r.carne);
        onGerado?.(r.carne);
      } else {
        setIncerto(false);
        setChave(novaChave());
        setErro('A Efí não tem este carnê. Nada foi gerado, pode gerar de novo.');
      }
    } catch (e) {
      setErro(codigoDoErro(e) === 'nao_incerta' ? mensagemErroEfi(e) : `Não consegui conferir: ${mensagemErroEfi(e)}`);
    }
    setConferindo(false);
  };

  const ocupado = gerando || conferindo;

  if (verBoasVindas) {
    return <ModalBoasVindasEfi cliente={cliente} onClose={() => setVerBoasVindas(false)} />;
  }

  return (
    <div className="modal-overlay" onClick={ocupado ? undefined : onClose}>
      <div className="modal-box modal-grande" role="dialog" aria-modal="true" aria-labelledby="gerar-carne-titulo" onClick={e => e.stopPropagation()}>
        <div className="modal-title" id="gerar-carne-titulo">Gerar carnê Efí · {cliente.nome}</div>

        {resultado ? (
          <div>
            <div className="aviso aviso-ok mb-3">
              <span className="aviso-corpo">
                Carnê gerado com {resultado.parcelas?.length ?? parcelas} parcelas.
                <span className="aviso-detalhe">Agora o cliente pode receber as boas-vindas com o carnê.</span>
              </span>
            </div>
            <div className="linha mb-2">
              {resultado.link && <a className="btn btn-info" href={resultado.link} target="_blank" rel="noreferrer">Abrir carnê</a>}
              {resultado.pdf && <a className="btn" href={resultado.pdf} target="_blank" rel="noreferrer">PDF</a>}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={onClose}>Fechar</button>
              <button type="button" className="btn btn-primario" onClick={() => setVerBoasVindas(true)}>Ver boas-vindas</button>
            </div>
          </div>
        ) : (
          <>
            {planos === null ? <Spinner /> : (
              <div className="grade-form">
                <div className="campo">
                  <label className="rotulo" htmlFor="gc-plano">Plano</label>
                  <select id="gc-plano" className="entrada" value={planoId} onChange={e => escolherPlano(e.target.value)} disabled={ocupado}>
                    <option value="">— sem plano (digite o valor) —</option>
                    {planos.map(p => <option key={p.id} value={p.id}>{p.nome} · {fmtCentavos(p.valor_centavos)}</option>)}
                  </select>
                </div>
                <div className="campo">
                  <label className="rotulo" htmlFor="gc-valor">Valor da parcela (R$)</label>
                  <input id="gc-valor" className="entrada" inputMode="decimal" value={valorTexto} placeholder="60,00" onChange={e => setValorTexto(e.target.value)} disabled={ocupado} />
                </div>
                <div className="campo">
                  <label className="rotulo" htmlFor="gc-parcelas">Parcelas</label>
                  <select id="gc-parcelas" className="entrada" value={parcelas} onChange={e => setParcelas(Number(e.target.value))} disabled={ocupado}>
                    {OPCOES_PARCELAS.map(n => <option key={n} value={n}>{n} parcelas</option>)}
                  </select>
                </div>
                <div className="campo">
                  <span className="rotulo">Primeiro vencimento</span>
                  <div className="td-nome" aria-live="polite">{simulacao ? fmtDataISO(simulacao.primeiro_vencimento) : '—'}</div>
                  {simulacao?.continua_depois_de && (
                    <div className="dica">Continua depois do último boleto do SGP ({fmtDataISO(simulacao.continua_depois_de)}).</div>
                  )}
                </div>
              </div>
            )}

            {erroSimulacao && <div className="aviso aviso-erro mb-3" role="alert">{erroSimulacao}</div>}

            {simulacao && (
              <>
                <PendenciasCarne separadas={separadas} confirmouSgp={semCarneSgp} onConfirmarSgp={setSemCarneSgp} />
                <TabelaParcelas linhas={linhasParcelas(simulacao)} />
              </>
            )}
            {simulando && !simulacao && <Spinner />}

            {incerto && (
              <div className="aviso aviso-alerta mt-3" role="alert">
                <span className="aviso-corpo">
                  Resultado incerto — conferir
                  <span className="aviso-detalhe">A Efí não respondeu com certeza. O carnê pode ter sido criado. Confira antes de tentar de novo.</span>
                </span>
                <button type="button" className="btn btn-alerta" onClick={conferir} disabled={conferindo}>
                  {conferindo ? 'Conferindo…' : 'Conferir na Efí'}
                </button>
              </div>
            )}

            {erro && <div className="aviso aviso-erro mt-3" role="alert">{erro}</div>}

            <div className="modal-footer">
              <button type="button" className="btn" onClick={onClose} disabled={ocupado}>Cancelar</button>
              <button type="button" className="btn btn-primario" onClick={gerar} disabled={!pode || ocupado}>
                {gerando ? 'Gerando…' : 'Gerar carnê'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
