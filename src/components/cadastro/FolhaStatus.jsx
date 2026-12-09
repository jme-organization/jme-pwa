// src/components/cadastro/FolhaStatus.jsx — Suspender / Reativar o contrato.
//
// Laranja (reversivel, DESIGN.md). Motivo obrigatorio da lista do backend e a
// `versao` lida com o contrato: se alguem mudou no meio, o backend responde 409
// e a ficha rele o contrato e diz o que aconteceu (quem chama faz isso em
// `onConflito`). 403 de permissao: o dialogo "Pedir permissao" ja abriu por
// cima; a folha sai da frente.
import React, { useRef, useState } from 'react';
import { api } from '../../api/client';
import { Folha } from './Folha';
import { CamposMotivo, useMotivos } from './CamposMotivo';
import { corpoStatus, pedeRecarregar, textoErroCadastro } from '../../utils/cadastro';
import { ehRecusaDePermissao } from '../../utils/acoesRede';

const TIMEOUT_ESCRITA_MS = 30000;

const TEXTOS = {
  suspenso: {
    titulo: 'Suspender contrato',
    frase: 'O cliente fica sem internet e sai da cobrança do bot (fica "bloqueado"). Dá para reativar depois.',
    botao: 'Suspender',
  },
  ativo: {
    titulo: 'Reativar contrato',
    frase: 'A internet volta e a cobrança volta pelo ciclo (pago, promessa ou pendente). Só desfaz bloqueio que o próprio cadastro fez.',
    botao: 'Reativar',
  },
};

export function FolhaStatus({ contrato, para, onFechar, onFeito, onConflito }) {
  const textos = TEXTOS[para] || { titulo: 'Mudar status', frase: '', botao: 'Confirmar' };
  const { motivos, erro: erroMotivos, tentar } = useMotivos();
  const [motivoId, setMotivoId] = useState('');
  const [observacao, setObservacao] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const enviandoRef = useRef(false);

  const pronto = Boolean(motivoId) && !enviando;
  const titulo = para === 'ativo' && contrato?.status === 'novo' ? 'Ativar contrato' : textos.titulo;

  const confirmar = async (e) => {
    e.preventDefault();
    if (!pronto || enviandoRef.current) return;
    enviandoRef.current = true;
    setEnviando(true);
    setErro('');
    try {
      const r = await api.post(
        `/api/cadastro/contratos/${encodeURIComponent(contrato.id)}/status`,
        corpoStatus({ para, motivoId, observacao, versao: contrato.versao ?? null }),
        TIMEOUT_ESCRITA_MS,
      );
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

  return (
    <Folha titulo={titulo} frase={textos.frase} ocupado={enviando} onFechar={onFechar} id="cad-status">
      <form onSubmit={confirmar}>
        <p className="acao-alvo">Contrato: <span className="cli-mono">{contrato.id}</span></p>
        <CamposMotivo
          para={para} motivos={motivos} erro={erroMotivos} tentar={tentar}
          motivoId={motivoId} onMotivo={setMotivoId}
          observacao={observacao} onObservacao={setObservacao}
        />
        {erro && <div className="aviso aviso-erro mb-2" role="alert">{erro}</div>}
        <div className="acao-folha-pe">
          <button type="button" className="btn acao-folha-cancelar" onClick={onFechar} disabled={enviando}>Voltar</button>
          <button type="submit" className="acao-btn acao-btn--reversivel" disabled={!pronto}>
            {enviando ? 'Enviando…' : (para === 'ativo' && contrato?.status === 'novo' ? 'Ativar' : textos.botao)}
          </button>
        </div>
      </form>
    </Folha>
  );
}
