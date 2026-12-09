// src/components/cadastro/FolhaCancelar.jsx — Cancelar o contrato (vermelho, definitivo).
//
// Sempre em dois passos (plano cliente-e-contrato, decisao 2 e revisao do PR #74):
//   1. PREVIA (`/cancelar/simular`): o que acontece com a cobranca, as parcelas
//      Efi futuras (vencida fica: e divida), a ONU, o recolhimento e a conexao.
//      Remover ONU, abrir recolhimento e cancelar parcelas sao OFERECIDOS,
//      desmarcados — nunca automaticos.
//   2. CONFIRMACAO digitada: o numero do contrato. O backend confere de novo.
//
// Contrato ja cancelado com efeito pendente: a previa mostra so o que falta e
// o /cancelar roda so isso (sem motivo, sem versao, sem efeito novo).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { Folha } from './Folha';
import { CamposMotivo, useMotivos } from './CamposMotivo';
import {
  confirmacaoBate, corpoCancelar, pedeRecarregar, textoErroCadastro, textoPendentes, PERM_DESAUTORIZAR_ONU,
} from '../../utils/cadastro';
import { resumoCancelamento } from '../../utils/efi';
import { ehRecusaDePermissao } from '../../utils/acoesRede';
import { usePode } from '../../contexts/AuthContext';

const TIMEOUT_SIMULAR_MS = 30000;
// Cancelar pode rodar a ponte + Efi (parcela por parcela): 90 s como o cancelamento de parcelas.
const TIMEOUT_CANCELAR_MS = 90000;

function Efeito({ titulo, children }) {
  return (
    <li className="cad-efeito">
      <span className="cad-efeito-titulo">{titulo}</span>
      <div className="cad-efeito-texto">{children}</div>
    </li>
  );
}

function EfeitoEfi({ efi, marcado, onMarcar, pode }) {
  if (!efi) return <Efeito titulo="Parcelas Efí">Sem carnê Efí ligado a este contrato no painel.</Efeito>;
  if (efi.erro) {
    return (
      <Efeito titulo="Parcelas Efí">
        <span className="cad-efeito-alerta">{efi.erro}</span>
      </Efeito>
    );
  }
  const r = resumoCancelamento(efi);
  const futuras = r.carnes.flatMap((c) => c.cancelar);
  const vencidas = r.carnes.flatMap((c) => c.manterVencidas);
  return (
    <Efeito titulo="Parcelas Efí">
      {futuras.length ? (
        <>
          <span>Futuras que podem ser canceladas ({futuras.length}):</span>
          <ul className="cad-parcelas">{futuras.map((p, i) => <li key={`${i}-${p}`}>{p}</li>)}</ul>
        </>
      ) : <span>Nenhuma parcela futura em aberto.</span>}
      {vencidas.length > 0 && (
        <span className="cad-efeito-apoio">Ficam {vencidas.length} vencida(s) não paga(s): são dívida, a Efí continua cobrando.</span>
      )}
      {r.aviso && <span className="cad-efeito-apoio">{r.aviso}</span>}
      {pode && (
        <label className="marcavel acao-marcavel">
          <input type="checkbox" checked={marcado} onChange={onMarcar} />
          Cancelar as {futuras.length} parcela(s) futura(s) na Efí
        </label>
      )}
    </Efeito>
  );
}

function PassoPendentes({ sim }) {
  const p = sim.pendentes || {};
  const falta = textoPendentes(p);
  return (
    <ul className="cad-efeitos">
      <Efeito titulo="Já cancelado">
        {falta ? `Falta: ${falta}. Confirmar roda só isso, de novo.` : 'Nada pendente.'}
      </Efeito>
    </ul>
  );
}

function PassoPrevia({ sim, opcoes, setOpcoes, podeOnu }) {
  const marcar = (k) => () => setOpcoes((o) => ({ ...o, [k]: !o[k] }));
  const onus = Array.isArray(sim.onus) ? sim.onus : [];
  const pode = sim.opcoes || {};
  return (
    <ul className="cad-efeitos">
      <Efeito titulo="Cobrança do bot">
        {sim.cobranca
          ? (sim.cobranca.em_revisao
            ? <span className="cad-efeito-alerta">A ligação com a lista de cobrança está em revisão: a lista fica como está e não dá para cancelar parcela Efí.</span>
            : 'O cliente sai da lista de cobrança (fica "cancelado"): o bot para de cobrar.')
          : 'Este contrato não é cobrado pelo painel.'}
      </Efeito>
      <EfeitoEfi efi={sim.efi} marcado={opcoes.efi} onMarcar={marcar('efi')} pode={Boolean(pode.cancelar_parcelas_efi)} />
      <Efeito titulo="ONU">
        {onus.length
          ? <span>{onus.map((o) => [o.serial || 'sem serial na cópia', o.login ? `login ${o.login}` : null].join(' · ').replace(/ · $/, '')).join('; ')}</span>
          : 'Nenhuma ONU na cópia do SGP para os logins deste contrato.'}
        {pode.remover_onu && !podeOnu && (
          <span className="cad-efeito-apoio">Remover a ONU pede a permissão “Desautorizar ONU”. Cancele sem remover e peça depois, pelo resultado.</span>
        )}
        {pode.remover_onu && podeOnu && (
          <label className="marcavel acao-marcavel">
            <input type="checkbox" checked={opcoes.onu} onChange={marcar('onu')} />
            Remover a ONU da OLT (depois, pela confirmação da ONU)
          </label>
        )}
      </Efeito>
      <Efeito titulo="Equipamento">
        {pode.abrir_recolhimento !== false && (
          <label className="marcavel acao-marcavel">
            <input type="checkbox" checked={opcoes.recolhimento} onChange={marcar('recolhimento')} />
            Abrir recolhimento do equipamento
          </label>
        )}
      </Efeito>
      {sim.rede && <Efeito titulo="Conexão">{sim.rede}</Efeito>}
    </ul>
  );
}

export function FolhaCancelar({ contrato, onFechar, onFeito, onConflito, fixa = false }) {
  const podeOnu = usePode()(PERM_DESAUTORIZAR_ONU);
  const [sim, setSim] = useState(null);
  const [erroSim, setErroSim] = useState('');
  const [rodada, setRodada] = useState(0);
  const [opcoes, setOpcoes] = useState({ efi: false, onu: false, recolhimento: false });
  const { motivos, erro: erroMotivos, tentar } = useMotivos();
  const [motivoId, setMotivoId] = useState('');
  const [observacao, setObservacao] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const enviandoRef = useRef(false);
  const fechar = useRef(onFechar);
  useEffect(() => { fechar.current = onFechar; }, [onFechar]);

  useEffect(() => {
    let vivo = true;
    api.post(`/api/cadastro/contratos/${encodeURIComponent(contrato.id)}/cancelar/simular`, {}, TIMEOUT_SIMULAR_MS)
      .then((r) => { if (vivo) setSim(r || {}); })
      .catch((e) => {
        if (!vivo) return;
        if (ehRecusaDePermissao(e)) { fechar.current(); return; }
        setErroSim(textoErroCadastro(e));
      });
    return () => { vivo = false; };
  }, [contrato.id, rodada]);

  const tentarPrevia = useCallback(() => { setErroSim(''); setSim(null); setRodada((r) => r + 1); }, []);

  const soPendentes = Boolean(sim?.ja_cancelado);
  const bate = confirmacaoBate(confirmacao, contrato.id);
  const pronto = Boolean(sim) && bate && (soPendentes || Boolean(motivoId)) && !enviando;

  const confirmar = async (e) => {
    e.preventDefault();
    if (!pronto || enviandoRef.current) return;
    enviandoRef.current = true;
    setEnviando(true);
    setErro('');
    try {
      const corpo = corpoCancelar({
        contratoId: contrato.id, motivoId, observacao, versao: sim.versao ?? contrato.versao ?? null, opcoes, soPendentes,
      });
      const r = await api.post(`/api/cadastro/contratos/${encodeURIComponent(contrato.id)}/cancelar`, corpo, TIMEOUT_CANCELAR_MS);
      enviandoRef.current = false;
      onFeito(r);
    } catch (err) {
      enviandoRef.current = false;
      setEnviando(false);
      if (ehRecusaDePermissao(err)) { onFechar(); return; }
      if (pedeRecarregar(err)) { onConflito(textoErroCadastro(err)); return; }
      setErro(textoErroCadastro(err));
    }
  };

  const titulo = soPendentes ? 'Concluir efeitos pendentes' : 'Cancelar contrato';
  const frase = soPendentes
    ? 'O contrato já está cancelado. Isto roda só o que ficou faltando.'
    : 'Definitivo: cancelado não volta (reabrir é contrato novo). Confira o que acontece antes de confirmar.';

  return (
    <Folha titulo={titulo} frase={frase} ocupado={enviando} onFechar={onFechar} id="cad-cancelar" fixa={fixa}>
      {!sim && !erroSim && <Spinner />}
      {erroSim && (
        <div className="aviso aviso-erro" role="alert">
          <span className="aviso-corpo">Não consegui montar a prévia.<span className="aviso-detalhe">{erroSim}</span></span>
          <button type="button" className="btn btn-fantasma acao-atualizar" onClick={tentarPrevia}>Tentar de novo</button>
        </div>
      )}
      {sim && (
        <form onSubmit={confirmar}>
          {soPendentes ? <PassoPendentes sim={sim} /> : <PassoPrevia sim={sim} opcoes={opcoes} setOpcoes={setOpcoes} podeOnu={podeOnu} />}
          {!soPendentes && (
            <CamposMotivo
              para="cancelado" motivos={motivos} erro={erroMotivos} tentar={tentar}
              motivoId={motivoId} onMotivo={setMotivoId}
              observacao={observacao} onObservacao={setObservacao}
            />
          )}
          <div className="campo acao-confirma">
            <label className="rotulo" htmlFor="cad-confirmacao">
              Digite o número do contrato (<span className="cli-mono">{contrato.id}</span>) para confirmar
            </label>
            <input
              id="cad-confirmacao" className="entrada cli-mono" value={confirmacao}
              onChange={(e) => setConfirmacao(e.target.value)}
              autoComplete="off" autoCorrect="off" spellCheck={false}
            />
          </div>
          {erro && <div className="aviso aviso-erro mb-2" role="alert">{erro}</div>}
          <div className="acao-folha-pe">
            <button type="button" className="btn acao-folha-cancelar" onClick={onFechar} disabled={enviando}>Voltar</button>
            <button type="submit" className="acao-btn acao-btn--definitivo" disabled={!pronto}>
              {enviando ? 'Enviando…' : titulo}
            </button>
          </div>
        </form>
      )}
    </Folha>
  );
}
