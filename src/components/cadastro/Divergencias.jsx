// src/components/cadastro/Divergencias.jsx — aba "Divergencias": o SGP mudou algo
// num contrato cujo cadastro e nosso (ou o painel ficou na frente da copia).
//
// Nada se sobrescreve sozinho (decisao 1 do dono): aceitar traz o valor do SGP,
// ignorar mantem o nosso e aquele valor do SGP para de aparecer. Cada um pede
// confirmacao na propria linha (dois toques, sem modal). Ligacao com a lista de
// cobranca em revisao so se aceita. Qualquer 409 (versao, valor do SGP que mudou,
// usar_cancelamento): a lista recarrega e diz por que.
//
// Status que o SGP mostra CANCELADO nao se aceita aqui: cancelar e o fluxo
// proprio (previa, opcoes, numero digitado) — o botao abre a mesma folha da ficha.
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight, FiXCircle } from 'react-icons/fi';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { usePode } from '../../contexts/AuthContext';
import {
  chaveDivergencia, contextoDivergencia, pedeFluxoCancelamento, permAceitar, podeIgnorar, rotuloCampo,
  textoErroCadastro, valorCampo, PERM_CANCELAR,
} from '../../utils/cadastro';
import { FolhaCancelar } from './FolhaCancelar';
import { ResultadoCadastro } from './ResultadoCadastro';
import { ehRecusaDePermissao } from '../../utils/acoesRede';
import { linkFicha } from '../../utils/rede';
import { avisar } from '../../utils/toast';

const LIMITE = 100;

function Item({ item, pode, onFeito, onCancelar }) {
  const [confirmando, setConfirmando] = useState(null); // 'aceitar' | 'ignorar'
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const cancelamento = pedeFluxoCancelamento(item);
  const podeAceitar = !cancelamento && pode(permAceitar(item.campo));
  const podeCancelar = cancelamento && pode(PERM_CANCELAR);
  const podeIgn = podeIgnorar(item.campo) && pode('cliente.editar');
  const sgp = valorCampo(item.campo, item.sgp);
  const nosso = valorCampo(item.campo, item.nosso);
  const ligacao = item.campo === 'cobranca_cliente_id';

  const enviar = async (acao) => {
    setEnviando(true);
    setErro('');
    // `valor`: o que a pessoa viu. Se o SGP mudou desde a leitura, o backend
    // recusa (409 valor_mudou) em vez de aceitar um valor que ninguem conferiu.
    const corpo = acao === 'aceitar'
      ? { campo: item.campo, versao: item.versao ?? null, valor: item.sgp ?? null }
      : { campo: item.campo };
    try {
      const r = await api.post(`/api/cadastro/divergencias/${encodeURIComponent(item.contrato_id)}/${acao}`, corpo, 30000);
      const valor = r && Object.prototype.hasOwnProperty.call(r, 'valor') ? valorCampo(item.campo, r.valor) : sgp;
      avisar(acao === 'aceitar' ? `Contrato ${item.contrato_id}: ${rotuloCampo(item.campo)} agora é ${valor}.` : `Contrato ${item.contrato_id}: mantido o nosso.`, 'ok');
      onFeito({ recarregar: true });
    } catch (e) {
      setEnviando(false);
      setConfirmando(null);
      if (ehRecusaDePermissao(e)) return;
      // Qualquer 409: o que esta na tela ficou velho. Recarrega e explica.
      if (e?.status === 409) { onFeito({ recarregar: true, aviso: `Contrato ${item.contrato_id}: ${textoErroCadastro(e)}` }); return; }
      setErro(textoErroCadastro(e));
    }
  };

  return (
    <li className="cad-item">
      <div className="ped-cab">
        <span className="ped-quem">{rotuloCampo(item.campo)}</span>
        <Link className="cad-link" to={linkFicha(item.contrato_id, 'contrato')}>
          Contrato {item.contrato_id} <FiArrowRight aria-hidden="true" />
        </Link>
      </div>
      <dl className="cad-diff">
        <div><dt>{ligacao ? 'Achado na importação' : 'No SGP'}</dt><dd>{sgp}</dd></div>
        <div><dt>{ligacao ? 'Ligação atual' : 'No nosso'}</dt><dd>{nosso}</dd></div>
      </dl>
      <p className="cli-nota">{contextoDivergencia(item)}</p>
      {erro && <div className="aviso aviso-erro mb-2" role="alert">{erro}</div>}
      {confirmando ? (
        <div className="cad-confirma" role="group" aria-label="Confirmar">
          <span className="cad-confirma-frase">
            {confirmando === 'aceitar' ? `O nosso passa a ser: ${sgp}. Confirma?` : `Fica o nosso (${nosso}). Confirma?`}
          </span>
          <button type="button" className="btn btn-fantasma cad-btn" onClick={() => setConfirmando(null)} disabled={enviando}>Voltar</button>
          <button type="button" className="btn btn-primario cad-btn" onClick={() => enviar(confirmando)} disabled={enviando}>
            {enviando ? 'Enviando…' : 'Confirmar'}
          </button>
        </div>
      ) : (podeAceitar || podeIgn || podeCancelar) && (
        <div className="cad-acoes">
          {podeIgn && <button type="button" className="btn btn-fantasma cad-btn" onClick={() => setConfirmando('ignorar')}>Manter o nosso</button>}
          {podeAceitar && <button type="button" className="btn btn-info cad-btn" onClick={() => setConfirmando('aceitar')}>Aceitar o do SGP</button>}
          {podeCancelar && (
            <button type="button" className="acao-btn acao-btn--definitivo" onClick={() => onCancelar(item)}>
              <FiXCircle aria-hidden="true" /> Cancelar pelo fluxo de cancelamento
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export function Divergencias() {
  const pode = usePode();
  const [paginas, setPaginas] = useState(null); // { itens, proximo, lidos, fora_da_copia, truncado }
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [cancelar, setCancelar] = useState(null); // item com status cancelado no SGP
  const [resultado, setResultado] = useState(null); // { n, resposta, contratoId }

  const carregar = useCallback(async (cursor = null) => {
    setErro('');
    const q = new URLSearchParams({ limite: String(LIMITE) });
    if (cursor) q.set('cursor', cursor);
    try {
      const r = await api.get(`/api/cadastro/divergencias?${q.toString()}`, 30000);
      const itens = Array.isArray(r?.itens) ? r.itens : [];
      setPaginas((p) => ({
        itens: cursor && p ? [...p.itens, ...itens] : itens,
        proximo: typeof r?.proximo === 'string' && r.proximo ? r.proximo : null,
        lidos: (cursor && p ? p.lidos : 0) + (Number(r?.lidos) || 0),
        fora: cursor && p ? p.fora : (Number(r?.fora_da_copia) || 0),
        truncado: Boolean(r?.truncado) || (cursor && p ? p.truncado : false),
      }));
    } catch (e) {
      setErro(e?.message || 'Não consegui ler as divergências.');
      setPaginas((p) => p || { itens: [], proximo: null, lidos: 0, fora: 0, truncado: false });
    }
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const mais = async () => {
    setCarregandoMais(true);
    await carregar(paginas.proximo);
    setCarregandoMais(false);
  };

  const aoFeito = ({ aviso: a } = {}) => {
    setAviso(a || '');
    setPaginas(null);
    carregar();
  };

  if (!paginas) return <Spinner />;
  const { itens } = paginas;

  return (
    <div>
      {erro && (
        <div className="aviso aviso-erro mb-3">
          <span className="aviso-corpo">{erro}</span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={() => carregar()}>Tentar de novo</button>
        </div>
      )}
      {aviso && <div className="aviso aviso-alerta mb-3" role="alert"><span className="aviso-corpo">{aviso}</span></div>}
      {resultado && (
        <div className="mb-3">
          <ResultadoCadastro key={resultado.n} resposta={resultado.resposta} contratoId={resultado.contratoId} onFechar={() => setResultado(null)} fixa />
        </div>
      )}
      {cancelar && (
        <FolhaCancelar
          fixa
          contrato={{ id: String(cancelar.contrato_id), versao: cancelar.versao ?? null }}
          onFechar={() => setCancelar(null)}
          onFeito={(r) => {
            const id = String(cancelar.contrato_id);
            setCancelar(null);
            setResultado((a) => ({ n: (a?.n || 0) + 1, resposta: r, contratoId: id }));
            avisar(`Contrato ${id}: cancelado no cadastro.`, 'ok');
            aoFeito({});
          }}
          onConflito={(texto) => { setCancelar(null); aoFeito({ aviso: texto }); }}
        />
      )}
      {paginas.truncado && (
        <div className="aviso aviso-alerta mb-3"><span className="aviso-corpo">A lista veio cortada pelo servidor: resolva estes e recarregue para ver o resto.</span></div>
      )}
      {!erro && itens.length === 0 && (
        <div className="vazio">
          <div className="vazio-emoji">🤝</div>
          <div>Nenhuma divergência{paginas.proximo ? ' nesta página' : ''}.</div>
          <div className="vazio-dica">Quando o SGP mudar algo de um contrato com cadastro nosso, aparece aqui.</div>
        </div>
      )}
      {itens.length > 0 && (
        <ul className="cad-lista">
          {itens.map((it) => <Item key={chaveDivergencia(it)} item={it} pode={pode} onFeito={aoFeito} onCancelar={setCancelar} />)}
        </ul>
      )}
      <p className="cli-nota">
        {paginas.lidos} contrato(s) conferido(s) com a cópia{paginas.fora ? `; ${paginas.fora} fora da cópia do SGP` : ''}.
      </p>
      {paginas.proximo && (
        <button type="button" className="btn btn-fantasma cad-btn" onClick={mais} disabled={carregandoMais}>
          {carregandoMais ? 'Carregando…' : 'Conferir mais contratos'}
        </button>
      )}
    </div>
  );
}
