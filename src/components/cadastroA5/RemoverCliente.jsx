// src/components/cadastroA5/RemoverCliente.jsx — menu "⋯" do cabecalho da ficha e a folha
// "Remover cliente" (fatia A5).
//
// POST /api/cadastro/clientes/:id/remover/simular  o que impede (bloqueios)
// POST /api/cadastro/clientes/:id/remover          soft delete (cliente.remover + acesso total no handler)
// So dono/administrador. Remover so passa com todos os contratos cancelados e nada
// em aberto; a folha mostra o que impede ANTES de pedir o motivo e o numero digitado.
// Vermelho: e definitivo (o cadastro sai das listas; editar ou contrato novo = 409).
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiMoreHorizontal, FiUserX } from 'react-icons/fi';
import { api } from '../../api/client';
import { ehRecusaDePermissao } from '../../utils/acoesRede';
import { linkFicha } from '../../utils/rede';
import {
  textoBloqueio, contratoDoBloqueio, confirmacaoClienteBate, erroMotivo, textoErroA5, novaChaveA5,
} from '../../utils/cadastroA5';
import { Folha } from '../cadastro/Folha';
import { Campo } from '../novoCliente/Campos';
import { Spinner } from '../Spinner';
import { ListaAvisos } from './ListaAvisos';

/**
 * Menu "⋯" do cabecalho da ficha. `itens`: [{ id, rotulo, icone, tom, onEscolher }].
 * Abre a partir do botao (escala de 0.97 com origem no canto do gatilho, 150ms);
 * fecha sem animar, no Escape (sem fechar a ficha) e no toque fora.
 */
export function MenuFicha({ itens }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef(null);
  const gatilho = useRef(null);

  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => { if (caixa.current && !caixa.current.contains(e.target)) setAberto(false); };
    // Captura: o Escape e do menu (a ficha tambem fecha no Escape, no document).
    const tecla = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      setAberto(false);
      gatilho.current?.focus();
    };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', tecla, true);
    caixa.current?.querySelector('[role="menuitem"]')?.focus();
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', tecla, true); };
  }, [aberto]);

  if (!itens.length) return null;
  return (
    <div className="ficha-menu" ref={caixa}>
      <button
        ref={gatilho} type="button" className="cli-ficha-fechar ficha-menu-gatilho" aria-haspopup="menu" aria-expanded={aberto}
        aria-label="Mais ações do cliente" onClick={() => setAberto((a) => !a)}
      >
        <FiMoreHorizontal aria-hidden="true" />
      </button>
      {aberto && (
        <div className="ficha-menu-painel" role="menu" aria-label="Mais ações do cliente">
          {itens.map((it) => {
            const Icone = it.icone;
            return (
              <button
                key={it.id} type="button" role="menuitem" className={`menu-usuario-item ficha-menu-item${it.tom ? ` ficha-menu-item--${it.tom}` : ''}`}
                onClick={() => { setAberto(false); it.onEscolher(); }}
              >
                {Icone && <Icone aria-hidden="true" />} {it.rotulo}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function FolhaRemover({ cliente, onFechar, onFeito }) {
  const [sim, setSim] = useState(null);
  const [erroSim, setErroSim] = useState('');
  const [rodada, setRodada] = useState(0);
  const [motivo, setMotivo] = useState('');
  const [erroMot, setErroMot] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [bloqueiosNovos, setBloqueiosNovos] = useState(null);
  const chave = useRef(null);
  const fechar = useRef(onFechar);
  useEffect(() => { fechar.current = onFechar; }, [onFechar]);
  const base = `/api/cadastro/clientes/${encodeURIComponent(cliente.id)}/remover`;

  useEffect(() => {
    let vivo = true;
    api.post(`${base}/simular`, {}, 30000)
      .then((r) => { if (vivo) setSim(r || {}); })
      .catch((e) => {
        if (!vivo) return;
        if (ehRecusaDePermissao(e)) { fechar.current(); return; }
        setErroSim(textoErroA5(e));
      });
    return () => { vivo = false; };
  }, [base, rodada]);

  const bloqueios = bloqueiosNovos || (Array.isArray(sim?.bloqueios) ? sim.bloqueios : []);
  const podeRemover = Boolean(sim?.pode_remover) && !bloqueiosNovos;
  const bate = confirmacaoClienteBate(confirmacao, cliente.id);
  const pronto = podeRemover && bate && !enviando;

  const remover = async (e) => {
    e.preventDefault();
    const m = erroMotivo(motivo);
    setErroMot(m || '');
    if (m || !pronto) return;
    if (!chave.current) chave.current = novaChaveA5('rmcli');
    setEnviando(true);
    setErro('');
    try {
      const r = await api.post(base, { confirmacao: confirmacao.trim(), motivo: motivo.trim(), chave: chave.current }, 30000);
      onFeito(r);
    } catch (err) {
      setEnviando(false);
      if (ehRecusaDePermissao(err)) { onFechar(); return; }
      if (err?.status === 409 && err?.corpo?.codigo === 'cliente_com_pendencias' && Array.isArray(err.corpo.bloqueios)) {
        setBloqueiosNovos(err.corpo.bloqueios);
        return;
      }
      if (err?.status === 409 && err?.corpo?.codigo === 'chave_reusada') chave.current = null;
      setErro(textoErroA5(err));
    }
  };

  return (
    <Folha
      titulo="Remover cliente" ocupado={enviando} onFechar={onFechar} id="a5-remover"
      frase={`${cliente.nome || 'Este cliente'} sai do cadastro: some das listas, não recebe edição nem contrato novo, e o CPF/CNPJ fica livre. O registro fica guardado (não é apagado).`}
    >
      {!sim && !erroSim && <Spinner />}
      {erroSim && (
        <div className="aviso aviso-erro" role="alert">
          <span className="aviso-corpo">Não consegui conferir se dá para remover.<span className="aviso-detalhe">{erroSim}</span></span>
          <button type="button" className="btn btn-fantasma acao-atualizar" onClick={() => { setErroSim(''); setSim(null); setRodada((n) => n + 1); }}>Tentar de novo</button>
        </div>
      )}
      {sim && bloqueios.length > 0 && (
        <div className="aviso aviso-alerta a5-bloqueios" role="alert">
          <span className="aviso-corpo">
            <span className="a5-debito-titulo">Ainda não dá para remover</span>
            <ul className="a5-bloqueios-lista">
              {bloqueios.map((b, i) => {
                const cid = contratoDoBloqueio(b);
                return (
                  <li key={`${b.codigo}-${i}`}>
                    {textoBloqueio(b)}
                    {cid && <Link className="cad-link" to={linkFicha(cid, 'contrato')} onClick={onFechar}>Abrir contrato {cid}</Link>}
                  </li>
                );
              })}
            </ul>
          </span>
        </div>
      )}
      {sim && podeRemover && (
        <form onSubmit={remover} noValidate data-edicao-aberta={motivo.trim() || confirmacao.trim() ? 'true' : undefined}>
          {Array.isArray(sim.contratos) && sim.contratos.length > 0 && (
            <p className="cli-nota">{sim.contratos.length === 1 ? 'O único contrato está cancelado' : `Os ${sim.contratos.length} contratos estão cancelados`} e não há nada em aberto.</p>
          )}
          {sim.aplicar_no_sgp && <p className="cli-nota">O SGP conhece este cliente: vira tarefa em “Aplicar no SGP” para remover (ou inativar) lá.</p>}
          <Campo campo="a5-rm.motivo" rotulo="Motivo" valor={motivo} onMudar={setMotivo} erro={erroMot} maxLength={300} placeholder="ex.: cadastro duplicado, desistiu antes da instalação" />
          <div className="campo acao-confirma">
            <label className="rotulo" htmlFor="a5-rm-confirmacao">
              Digite o número do cliente (<span className="cli-mono">{cliente.id}</span>) para confirmar
            </label>
            <input
              id="a5-rm-confirmacao" className="entrada cli-mono" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)}
              autoComplete="off" autoCorrect="off" spellCheck={false}
            />
          </div>
          {erro && <div className="aviso aviso-erro mb-2" role="alert"><span className="aviso-corpo">{erro}</span></div>}
          <div className="acao-folha-pe">
            <button type="button" className="btn acao-folha-cancelar" onClick={onFechar} disabled={enviando}>Voltar</button>
            <button type="submit" className="acao-btn acao-btn--definitivo" disabled={!pronto}>
              <FiUserX aria-hidden="true" /> {enviando ? 'Removendo…' : 'Remover cliente'}
            </button>
          </div>
        </form>
      )}
      {sim && !podeRemover && (
        <div className="acao-folha-pe">
          <button type="button" className="btn acao-folha-cancelar" onClick={onFechar}>Fechar</button>
        </div>
      )}
    </Folha>
  );
}

/** O que a remocao fez: aviso da tarefa do SGP (quando houver). */
export function avisosRemocao(r) {
  const lista = Array.isArray(r?.aplicar_no_sgp) ? r.aplicar_no_sgp : [];
  return lista.map(() => ({
    tom: 'alerta', texto: 'Ficou como tarefa em "Aplicar no SGP": remover (ou inativar) o cliente lá também.',
    link: '/painel/cadastro?aba=aplicar', rotuloLink: 'Abrir Aplicar no SGP',
  }));
}

/** Aviso "removido" na aba Dados (o cadastro fica, marcado). */
export function AvisoRemovido({ removido, resposta }) {
  if (!removido) return null;
  const quando = removido.em ? new Date(removido.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : null;
  return (
    <>
      <div className="aviso aviso-alerta a5-removido" role="status">
        <span className="aviso-corpo">
          Cliente removido do cadastro{quando ? ` em ${quando}` : ''}{removido.por ? ` por ${removido.por}` : ''}.
          {removido.motivo && <span className="aviso-detalhe">Motivo: {removido.motivo}</span>}
        </span>
      </div>
      <ListaAvisos avisos={avisosRemocao(resposta)} />
    </>
  );
}
