// src/pages/novoCliente.jsx — /painel/clientes/novo: wizard "Novo cliente" (fatia A2).
//
// arquitetura-visual.md §4.1: 4 passos (Quem · Onde · Plano e rede · Conferir),
// "Avancado · N campos" recolhido, valida por passo, rodape fixo Voltar/Avancar,
// rascunho salvo ao sair, defaults (POP do filtro do topo, ultimo vencimento
// usado, boleto+PIX). Uma coluna, inclusive no desktop: e formulario de leitura
// em sequencia, e o celular na rua e o caso principal.
//
// Cadastro desligado (503) ou backend antigo (404): a tela diz isso e para.
// Sem `cliente.cadastrar`: a tela diz que nao esta no acesso (o botao nem
// aparece na lista de clientes nem no Ctrl/Cmd+K).
import React, { useEffect, useRef, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { FiArrowLeft, FiArrowRight, FiCheck } from 'react-icons/fi';
import { useEu, usePode } from '../contexts/AuthContext';
import { useCadastroEstado } from '../hooks/useCadastroEstado';
import { useOsEstado } from '../hooks/useOsEstado';
import { usePessoasOs } from '../hooks/useOs';
import { useWizardNovoCliente } from '../hooks/useWizardNovoCliente';
import { Spinner } from '../components/Spinner';
import { Passos, idCampo } from '../components/novoCliente/Campos';
import { PassoQuem } from '../components/novoCliente/PassoQuem';
import { PassoOnde } from '../components/novoCliente/PassoOnde';
import { PassoPlano } from '../components/novoCliente/PassoPlano';
import { PassoConferir } from '../components/novoCliente/PassoConferir';
import { Resultado } from '../components/novoCliente/Resultado';
import { PASSOS, resumoRascunho } from '../utils/novoCliente';
import { urlSondaOs } from '../utils/os';
import { ehPessoa } from '../utils/acesso';

export const PERM_CADASTRAR = 'cliente.cadastrar';

function Vazio({ emoji, titulo, dica }) {
  return (
    <div className="page">
      <div className="vazio">
        <div className="vazio-emoji">{emoji}</div>
        <div>{titulo}</div>
        <div className="vazio-dica">{dica}</div>
      </div>
    </div>
  );
}

function AvisoEnvio({ envio, onTentar, onChaveNova }) {
  const [confirmando, setConfirmando] = useState(false);
  const e = envio.erro;
  if (envio.estado !== 'erro' || !e || ['campos', 'duplicado', 'login', 'bloqueado'].includes(e.tipo)) return null;
  if (e.tipo === 'rede') {
    return (
      <div className="aviso aviso-alerta mb-3" role="alert">
        <span className="aviso-corpo">
          A conexão caiu antes da resposta: não sei se o cadastro foi criado. Tocar de novo é seguro, não cria em dobro.
          <span className="aviso-detalhe">{e.mensagem}</span>
        </span>
        <button type="button" className="btn btn-fantasma wiz-btn wiz-btn-borda" onClick={onTentar}>Tentar de novo</button>
      </div>
    );
  }
  if (e.tipo === 'chave') {
    // A chave NUNCA troca sozinha: um segundo cadastro so nasce aqui, com dois toques.
    return (
      <div className="aviso aviso-alerta mb-3" role="alert">
        <span className="aviso-corpo">
          Este pedido já criou um cadastro com outros dados{e.contratoId ? ` (contrato ${e.contratoId})` : ''}. Confira em Clientes antes de criar outro.
          <span className="aviso-detalhe">
            {confirmando ? 'Isso cria outro cadastro, separado do que já existe.' : 'Mudou algo de propósito e quer mesmo outro cadastro? Use o botão ao lado.'}
          </span>
        </span>
        {confirmando ? (
          <span className="wiz-confirma">
            <button type="button" className="btn btn-fantasma wiz-btn wiz-btn-borda" onClick={() => setConfirmando(false)}>Não</button>
            <button type="button" className="btn btn-primario wiz-btn" onClick={() => { setConfirmando(false); onChaveNova(); }}>Sim, criar outro cadastro</button>
          </span>
        ) : (
          <button type="button" className="btn btn-fantasma wiz-btn wiz-btn-borda" onClick={() => setConfirmando(true)}>Criar como pedido novo</button>
        )}
      </div>
    );
  }
  return (
    <div className="aviso aviso-erro mb-3" role="alert">
      <span className="aviso-corpo">{e.mensagem}</span>
    </div>
  );
}

function Wizard({ eu, popTopo }) {
  const pode = usePode();
  const podeDespachar = pode('os.despachar');
  const estadoOs = useOsEstado(!eu?.backendAntigo && podeDespachar ? urlSondaOs(pode) : null);
  const osLigada = estadoOs.estado === 'ligado' && podeDespachar;
  const w = useWizardNovoCliente({
    podeListasFinanceiras: pode(['financeiro.ver', PERM_CADASTRAR]),
    usuarioId: eu?.id || null, popTopo, podeInstalado: Boolean(eu?.acesso_total),
    osLigada,
    // Emergencia e senha antiga nao sao uma pessoa: rascunho no aparelho nao.
    guardarRascunho: ehPessoa(eu),
  });
  const pessoas = usePessoasOs(osLigada && w.passo === 3, w.form.onde.pop_id || '');
  const titulo = useRef(null);
  const primeiraVez = useRef(true);
  const pedidoDeFoco = useRef(null);
  pedidoDeFoco.current = w.foco;
  const { foco, focoFeito, passo } = w;

  // Campo com erro (Avancar barrado ou "Corrigir" do passo 4) recebe o foco.
  useEffect(() => {
    if (!foco) return;
    document.getElementById(idCampo(foco))?.focus();
    focoFeito();
  }, [foco, passo, focoFeito]);

  // Troca de passo sem campo pedido: o foco vai para o titulo do passo (leitor de tela
  // anuncia onde esta) e a pagina volta ao topo.
  useEffect(() => {
    if (primeiraVez.current) { primeiraVez.current = false; return; }
    if (pedidoDeFoco.current) return;
    titulo.current?.focus();
    window.scrollTo?.({ top: 0 });
  }, [passo]);

  if (w.rascunho) {
    return (
      <div className="wiz">
        <h1 className="page-title mb-3">Novo cliente</h1>
        <div className="wiz-rascunho card card-pad">
          <div className="wiz-rascunho-titulo">Tem um cadastro pela metade</div>
          <p className="wiz-rascunho-texto">{resumoRascunho(w.rascunho)}</p>
          <div className="wiz-ok-acoes">
            <button type="button" className="btn btn-primario wiz-btn" onClick={w.continuarRascunho}>Continuar de onde parei</button>
            <button type="button" className="btn btn-fantasma wiz-btn wiz-btn-borda" onClick={w.descartarRascunho}>Começar do zero</button>
          </div>
        </div>
      </div>
    );
  }

  if (w.resultado) {
    const nome = w.existente?.nome || w.form.quem.nome.trim();
    return (
      <div className="wiz">
        <Resultado resultado={w.resultado} nome={nome} existente={Boolean(w.existente)} podeDespachar={osLigada} onOutro={w.reiniciar} />
      </div>
    );
  }

  const ultimo = w.passo === PASSOS.length - 1;
  const enviando = w.envio.estado === 'enviando';
  const conferindoDoc = w.verificacao?.estado === 'conferindo';

  return (
    <div className="wiz">
      <div className="wiz-cab">
        <h1 className="page-title">{w.existente ? 'Novo contrato' : 'Novo cliente'}</h1>
        <span className="wiz-contador">Passo {w.passo + 1} de {PASSOS.length}</span>
      </div>

      <Passos atual={w.passo} onIr={w.irPara} feitos={w.feitos} />

      <section className="card card-pad wiz-card" aria-labelledby="nc-titulo-passo">
        <h2 id="nc-titulo-passo" className="wiz-passo-titulo" ref={titulo} tabIndex={-1}>{PASSOS[w.passo].rotulo}</h2>
        <div key={w.passo} className="wiz-passo-corpo">
          {w.passo === 0 && (
            <PassoQuem
              form={w.form} set={w.set} erros={w.errosCampo} existente={w.existente} onSairExistente={w.sairExistente}
              verificacao={w.verificacao} onVerificar={w.verificarDoc} onUsarExistente={w.usarExistente}
            />
          )}
          {w.passo === 1 && <PassoOnde form={w.form} set={w.set} setVarios={w.setVarios} erros={w.errosCampo} pops={w.listas.pops} />}
          {w.passo === 2 && (
            <PassoPlano
              form={w.form} set={w.set} erros={w.errosCampo} planos={w.listas.planos} bases={w.listas.bases}
              vencimentos={w.vencimentos} fidelidades={w.fidelidades} loginInfo={w.loginInfo} onConferirLogin={w.conferirLogin}
              podeInstalado={Boolean(eu?.acesso_total)}
            />
          )}
          {w.passo === 3 && (
            <PassoConferir
              form={w.form} existente={w.existente} listas={w.listas} simulacao={w.simulacao} erros={w.errosServidor}
              podeInstalado={Boolean(eu?.acesso_total)}
              osLigada={osLigada} instalacao={w.instalacao} onMudarInstalacao={w.mudarInstalacao} errosInstalacao={w.errosInstalacao}
              pessoas={pessoas || []}
              onEditar={w.irPara} onCorrigir={w.corrigir} onTentar={w.simular}
            />
          )}
        </div>
      </section>

      {ultimo && <AvisoEnvio envio={w.envio} onTentar={() => w.criar()} onChaveNova={() => w.criar({ chaveNova: true })} />}

      <div className="wiz-rodape">
        <div className="wiz-rodape-dentro">
          {w.passo > 0
            ? <button type="button" className="btn btn-fantasma wiz-btn wiz-btn-borda" onClick={w.voltar} disabled={enviando}><FiArrowLeft aria-hidden="true" /> Voltar</button>
            : <Link className="btn btn-fantasma wiz-btn wiz-btn-borda" to="/painel/clientes">Cancelar</Link>}
          {ultimo ? (
            <button type="button" className="btn btn-primario wiz-btn wiz-btn-principal" onClick={() => w.criar()} disabled={!w.podeCriar}>
              {enviando ? <><span className="spinner-botao" aria-hidden="true" /> Criando…</> : <><FiCheck aria-hidden="true" /> {w.existente ? 'Criar contrato' : 'Criar cliente'}</>}
            </button>
          ) : (
            <button type="button" className="btn btn-primario wiz-btn wiz-btn-principal" onClick={w.avancar} disabled={conferindoDoc}>
              {conferindoDoc ? 'Conferindo…' : <>Avançar <FiArrowRight aria-hidden="true" /></>}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function PageNovoCliente() {
  const eu = useEu();
  const pode = usePode();
  const cad = useCadastroEstado(!eu?.backendAntigo);
  const { pop } = useOutletContext() || {};

  if (cad.estado === 'carregando') return <div className="page"><Spinner /></div>;
  if (cad.estado === 'desligado') {
    return <Vazio emoji="🗂️" titulo="O cadastro próprio ainda não está ligado." dica="Enquanto isso, cliente novo continua sendo cadastrado no SGP." />;
  }
  if (cad.estado === 'sem_acesso' || !pode(PERM_CADASTRAR)) {
    return <Vazio emoji="🔒" titulo="Cadastrar cliente não está no seu acesso." dica="Peça ao dono se precisar cadastrar." />;
  }
  if (cad.estado === 'erro') {
    return (
      <div className="page">
        <div className="aviso aviso-erro">
          <span className="aviso-corpo">Não consegui falar com o cadastro agora.</span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={cad.tentar}>Tentar de novo</button>
        </div>
      </div>
    );
  }
  return <Wizard eu={eu} popTopo={pop} />;
}
