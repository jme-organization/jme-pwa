// src/components/cadastro/ResultadoCadastro.jsx — o que a mudanca de status fez.
//
// A resposta de /status e /cancelar diz o efeito em cada camada (cobranca,
// rede/ponte, Efi, ONU, recolhimento). Cada efeito vira uma linha `.aviso`:
// azul = feito, ambar = falta voce fazer algo, vermelho = falhou. Nunca verde
// (verde e dinheiro que entrou). Tarefa em "Aplicar no SGP" vem com o link.
//
// ONU pedida no cancelamento: o backend NAO desautoriza sozinho (decisao 2 do
// dono: pelo fluxo de ONU que ja existe, com a permissao de quem clica). Aqui
// cada ONU ganha o botao que abre a mesma folha de "Desautorizar ONU" da ficha
// (motivo + 4 ultimos do serial). Sem `rede.desautorizar_onu`, o botao vira
// "Pedir para desautorizar": a mesma folha em modo pedido; o 403 do backend
// abre o dialogo "Pedir permissao" ja com o alvo certo (quem monta e ele).
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiSlash } from 'react-icons/fi';
import { avisosDaResposta, onusParaRemover, PERM_DESAUTORIZAR_ONU } from '../../utils/cadastro';
import { usePode } from '../../contexts/AuthContext';
import { FolhaAcao } from '../acoes/FolhaAcao';
import { avisar } from '../../utils/toast';

const CLASSE_TOM = { info: 'aviso-info', alerta: 'aviso-alerta', erro: 'aviso-erro' };

export function ResultadoCadastro({ resposta, contratoId, onFechar, fixa = false }) {
  const podeOnu = usePode()(PERM_DESAUTORIZAR_ONU);
  const [onu, setOnu] = useState(null);
  const [enviadas, setEnviadas] = useState([]);
  const avisos = avisosDaResposta(resposta);
  const onus = onusParaRemover(resposta).filter((o) => !enviadas.includes(o.onuId));
  if (!avisos.length && !onus.length) return null;

  return (
    <div className="cad-resultado" role="status">
      {avisos.map((a, i) => (
        <div key={`${i}-${a.texto}`} className={`aviso ${CLASSE_TOM[a.tom] || 'aviso-info'}`}>
          <span className="aviso-corpo">
            {a.texto}
            {a.link && <Link className="cad-link" to={a.link}>{a.rotuloLink || 'Abrir'}</Link>}
          </span>
        </div>
      ))}
      {onus.map((o) => (
        <button key={o.onuId} type="button" className="acao-btn acao-btn--definitivo" onClick={() => setOnu(o)}>
          <FiSlash aria-hidden="true" /> {podeOnu ? 'Desautorizar' : 'Pedir para desautorizar'} ONU {o.serial}
          {!podeOnu && <span className="acao-tag">pede permissão</span>}
        </button>
      ))}
      <button type="button" className="btn btn-fantasma cad-resultado-ok" onClick={onFechar}>Entendi</button>

      {onu && (
        <FolhaAcao
          tipo="desautorizar"
          pedir={!podeOnu}
          fixa={fixa}
          previa={{ onu: { onuId: onu.onuId, serial: onu.serial }, contrato: { id: contratoId } }}
          preset={{ motivo: `Cancelamento do contrato ${contratoId}` }}
          onFechar={() => setOnu(null)}
          onEnviado={() => {
            setEnviadas((l) => [...l, onu.onuId]);
            setOnu(null);
            avisar(`Desautorizar ONU ${onu.serial}: enviado. Acompanhe na tela de ONUs.`, 'info');
          }}
        />
      )}
    </div>
  );
}
