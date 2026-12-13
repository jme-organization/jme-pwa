// src/components/acoes/FolhaAcao.jsx — a folha de confirmacao que sobe do pe da ficha.
//
// Uma folha por intencao: a `chave` de idempotencia nasce na folha e e
// reaproveitada se o tecnico tocar de novo no MESMO pedido (erro de rede,
// timeout) — o backend devolve o mesmo job em vez de mandar dois comandos.
// Trocou o MAC ou a ONU dentro da folha, e outro pedido: chave nova. Fechou,
// acabou a intencao; abrir de novo e outra chave. 409 chave_reutilizada gera
// outra chave sozinho e pede para conferir e tocar de novo.
//
// Leve (derrubar, reiniciar): frase + alvo + motivo opcional + um toque.
// Pesada (MAC, desautorizar): motivo obrigatorio + confirmacao digitada.
// Autorizar: a lista de ONUs esperando, com o cliente da ficha ja escolhido.
// Vocabulario: .specs/DESIGN.md, "Acoes do tecnico na ficha".
import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import {
  confirmacaoBate, criarGuardaChave, ehChaveReutilizada, ehRecusaDePermissao, impressaoDoPedido,
  motivoValido, MOTIVO_MAX, normalizarMac, textoDoErro,
} from '../../utils/acoesRede';
import { NaoAutorizadas } from '../fttx/NaoAutorizadas';

const TIMEOUT_ESCRITA_MS = 30000;
export const BASE_JOB_REDE = '/api/rede/job/';
export const BASE_JOB_FTTX = '/api/fttx/job/';

const TEXTOS = {
  derrubar: {
    titulo: 'Derrubar sessão',
    frase: 'O cliente fica sem internet uns segundos e reconecta sozinho. Serve para reaplicar o plano.',
    botao: 'Derrubar sessão',
  },
  reset: {
    titulo: 'Reiniciar ONU',
    frase: 'A ONU reinicia e o cliente fica fora de 1 a 3 minutos. Volta sozinha.',
    botao: 'Reiniciar ONU',
  },
  mac: {
    titulo: 'Trocar ou limpar MAC',
    frase: 'MAC errado deixa o cliente sem conectar até corrigir. Depois dá para restaurar o anterior.',
    botao: 'Gravar MAC',
  },
  desautorizar: {
    titulo: 'Desautorizar ONU',
    frase: 'O cliente fica SEM fibra até alguém autorizar a ONU de novo.',
    botao: 'Desautorizar ONU',
  },
  autorizar: {
    titulo: 'Autorizar ONU',
    frase: 'Procure a ONU que o técnico plugou e escolha a linha dela. O cliente já vem desta ficha.',
    botao: null,
  },
};

/** Monta a chamada de cada tipo: { url, corpo, base }. */
export function pedidoDaAcao(tipo, { previa, motivo, confirmacao, mac, chave, osId = null }) {
  const contratoId = previa?.contrato?.id;
  const login = previa?.login;
  const onu = previa?.onu || {};
  const m = String(motivo || '').trim();
  const extraOs = osId ? { os_id: String(osId) } : {};
  if (tipo === 'derrubar') {
    return { url: '/api/rede/sessao/derrubar', base: BASE_JOB_REDE, corpo: { contratoId, login, motivo: m || null, chave, ...extraOs } };
  }
  if (tipo === 'reset' || tipo === 'desautorizar') {
    const corpo = { comando: tipo === 'reset' ? 'resetar' : 'desautorizar', onuId: onu.onuId, phyAddr: onu.serial, motivo: m, chave, ...extraOs };
    if (tipo === 'desautorizar') corpo.confirmacao = String(confirmacao || '').trim().toUpperCase();
    return { url: '/api/fttx/operacao', base: BASE_JOB_FTTX, corpo };
  }
  if (tipo === 'mac') {
    const corpo = { contratoId, login, confirmacao: String(confirmacao || '').trim().toUpperCase(), motivo: m, derrubarDepois: mac?.derrubarDepois !== false, chave, ...extraOs };
    if (mac?.limpar) corpo.limpar = true;
    else corpo.mac = normalizarMac(mac?.novo);
    return { url: '/api/rede/servico/mac', base: BASE_JOB_REDE, corpo };
  }
  return null;
}

function CampoMotivo({ obrigatorio, valor, onMudar }) {
  return (
    <div className="campo">
      <label className="rotulo" htmlFor="acao-motivo">{obrigatorio ? 'Motivo (obrigatório)' : 'Motivo (opcional)'}</label>
      <textarea
        id="acao-motivo"
        className="entrada acao-motivo"
        value={valor}
        maxLength={MOTIVO_MAX}
        rows={2}
        onChange={(e) => onMudar(e.target.value)}
        placeholder={obrigatorio ? 'Ex.: roteador trocado na visita de hoje' : 'Ex.: cliente sem navegar'}
      />
      {obrigatorio && <div className="dica">De 3 a 200 letras. Fica na auditoria e no relatório da semana.</div>}
    </div>
  );
}

function CamposMac({ previa, mac, setMac }) {
  const atual = previa?.servico?.mac || null;
  return (
    <>
      <p className="acao-alvo">MAC amarrado agora: <span className="cli-mono">{atual || 'nenhum'}</span></p>
      <div className="acao-modo" role="group" aria-label="O que fazer com o MAC">
        <button type="button" className="acao-modo-opcao" aria-pressed={!mac.limpar} onClick={() => setMac({ ...mac, limpar: false })}>
          Trocar
        </button>
        <button type="button" className="acao-modo-opcao" aria-pressed={mac.limpar} onClick={() => setMac({ ...mac, limpar: true })}>
          Limpar
        </button>
      </div>
      {!mac.limpar && (
        <div className="campo">
          <label className="rotulo" htmlFor="acao-mac">MAC novo</label>
          <input
            id="acao-mac" className="entrada cli-mono" value={mac.novo}
            onChange={(e) => setMac({ ...mac, novo: e.target.value })}
            placeholder="AA:BB:CC:DD:EE:FF" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
          />
          {mac.novo && !normalizarMac(mac.novo) && <div className="dica">São 12 letras/números (0-9, A-F).</div>}
        </div>
      )}
      <label className="marcavel acao-marcavel">
        <input type="checkbox" checked={mac.derrubarDepois} onChange={() => setMac({ ...mac, derrubarDepois: !mac.derrubarDepois })} />
        Derrubar a sessão depois (o roteador conecta na hora)
      </label>
    </>
  );
}

/**
 * tipo: derrubar | reset | mac | desautorizar | autorizar.
 * preset: { mac: { novo, limpar } , motivo } (o "Restaurar MAC anterior").
 * onEnviado({ tipo, job, base, antes }).
 * fixa: aberta fora da gaveta da ficha (o veu cobre a tela inteira).
 */
export function FolhaAcao({ tipo, previa, pedir = false, preset = null, osId = null, onFechar, onEnviado, fixa = false }) {
  const textos = TEXTOS[tipo];
  const guarda = useRef(null);
  if (guarda.current === null) guarda.current = criarGuardaChave();
  const enviandoRef = useRef(false);
  const caixa = useRef(null);
  const [motivo, setMotivo] = useState(preset?.motivo || '');
  const [confirmacao, setConfirmacao] = useState('');
  const [mac, setMac] = useState({ novo: preset?.mac?.novo || '', limpar: Boolean(preset?.mac?.limpar), derrubarDepois: true });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const aoFechar = useRef(onFechar);
  useEffect(() => { aoFechar.current = onFechar; }, [onFechar]);

  // Foco: entra na folha (sem abrir o teclado do celular) e volta pra quem abriu.
  useEffect(() => {
    const anterior = document.activeElement;
    caixa.current?.focus();
    return () => { if (anterior && typeof anterior.focus === 'function') anterior.focus(); };
  }, []);

  const onu = previa?.onu || {};
  const pesada = tipo === 'mac' || tipo === 'desautorizar';
  const dadosConf = tipo === 'mac' ? { macNovo: mac.novo, limpar: mac.limpar } : { serial: onu.serial };
  const macOk = tipo !== 'mac' || mac.limpar || Boolean(normalizarMac(mac.novo));
  const pronto = !pesada || (motivoValido(motivo) && macOk && confirmacaoBate(tipo, confirmacao, dadosConf));

  const fecharSeLivre = () => { if (!enviandoRef.current) aoFechar.current(); };

  // Devolve { ok } — quem chama (o form de autorizar) so fecha no sucesso.
  const enviarPedido = async (url, corpoSemChave, base) => {
    // Toque repetido enquanto o primeiro esta no ar nao manda outro.
    if (enviandoRef.current) return { ok: false, codigo: 'ocupado' };
    enviandoRef.current = true;
    setEnviando(true);
    setErro('');
    const corpo = { ...corpoSemChave, chave: guarda.current.para(impressaoDoPedido(url, corpoSemChave)) };
    try {
      const r = await api.post(url, corpo, TIMEOUT_ESCRITA_MS);
      enviandoRef.current = false;
      onEnviado({ tipo, job: r?.job || null, base, antes: r?.antes || null });
      return { ok: true };
    } catch (err) {
      enviandoRef.current = false;
      setEnviando(false);
      // 403 de permissao: o dialogo "Pedir permissao" ja abriu por cima. Sai da frente.
      if (ehRecusaDePermissao(err)) { aoFechar.current(); return { ok: false, codigo: 'permissao' }; }
      if (ehChaveReutilizada(err)) guarda.current.renovar();
      setErro(textoDoErro(err));
      return { ok: false, codigo: err?.corpo?.codigo || null };
    }
  };

  const confirmar = (e) => {
    e.preventDefault();
    if (!pronto) return;
    const p = pedidoDaAcao(tipo, { previa, motivo, confirmacao, mac, osId });
    if (p) {
      delete p.corpo.chave;
      enviarPedido(p.url, p.corpo, p.base);
    }
  };

  const autorizar = async (dados) => {
    if (!motivoValido(dados?.motivo)) { setErro('Escreva o motivo (3 a 200 letras).'); return { ok: false }; }
    const { chave: _ignorada, ...semChave } = dados || {};
    return enviarPedido('/api/fttx/autorizar', { ...semChave, ...(osId ? { os_id: String(osId) } : {}) }, BASE_JOB_FTTX);
  };

  const tecla = (e) => {
    if (e.key !== 'Escape') return;
    // A ficha tambem fecha no Escape (listener no document): aqui fecha so a folha.
    e.stopPropagation();
    e.nativeEvent?.stopImmediatePropagation?.();
    fecharSeLivre();
  };

  if (!textos) return null;
  const confirmacaoRotulo = tipo === 'mac'
    ? (mac.limpar ? 'Digite LIMPAR para confirmar' : 'Digite os 4 últimos do MAC novo')
    : 'Digite os 4 últimos do serial';

  return (
    <div className={`acao-folha-veu${fixa ? ' acao-folha-veu--tela' : ''}`} onMouseDown={(e) => { if (e.target === e.currentTarget) fecharSeLivre(); }} onKeyDown={tecla}>
      <div ref={caixa} className="acao-folha" role="dialog" aria-modal="true" aria-labelledby="acao-folha-titulo" tabIndex={-1}>
        <h3 className="acao-folha-titulo" id="acao-folha-titulo">{textos.titulo}</h3>
        <p className="acao-folha-frase">{textos.frase}</p>
        {pedir && (
          <p className="aviso aviso-info acao-folha-pedir">
            Você ainda não tem esta permissão. Ao confirmar, o painel abre o pedido para o dono.
          </p>
        )}

        {tipo === 'autorizar' ? (
          <NaoAutorizadas
            escritaHabilitada
            ocupado={enviando}
            onAutorizar={autorizar}
            clienteFixo={{ login: previa?.login, contratoId: previa?.contrato?.id ?? null, nome: previa?.contrato?.cliente || '' }}
          />
        ) : (
          <form onSubmit={confirmar}>
            {(tipo === 'derrubar' || tipo === 'mac') && (
              <p className="acao-alvo">Login: <span className="cli-mono">{previa?.login || '—'}</span></p>
            )}
            {(tipo === 'reset' || tipo === 'desautorizar') && (
              <p className="acao-alvo">Serial: <span className="cli-mono">{onu.serial || '—'}</span></p>
            )}
            {tipo === 'mac' && <CamposMac previa={previa} mac={mac} setMac={setMac} />}
            <CampoMotivo obrigatorio={pesada} valor={motivo} onMudar={setMotivo} />
            {pesada && (
              <div className="campo acao-confirma">
                <label className="rotulo" htmlFor="acao-confirmacao">{confirmacaoRotulo}</label>
                <input
                  id="acao-confirmacao" className="entrada cli-mono" value={confirmacao}
                  onChange={(e) => setConfirmacao(e.target.value)}
                  autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false}
                />
              </div>
            )}
            {erro && <div className="aviso aviso-erro mb-2" role="alert">{erro}</div>}
            <div className="acao-folha-pe">
              <button type="button" className="btn acao-folha-cancelar" onClick={fecharSeLivre} disabled={enviando}>Cancelar</button>
              <button
                type="submit"
                className={`acao-btn ${tipo === 'desautorizar' ? 'acao-btn--definitivo' : 'acao-btn--reversivel'}`}
                disabled={!pronto || enviando}
              >
                {enviando ? 'Enviando…' : textos.botao}
              </button>
            </div>
          </form>
        )}

        {tipo === 'autorizar' && (
          <>
            {erro && <div className="aviso aviso-erro mb-2" role="alert">{erro}</div>}
            <div className="acao-folha-pe">
              <button type="button" className="btn acao-folha-cancelar" onClick={fecharSeLivre} disabled={enviando}>Fechar</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
