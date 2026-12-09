// src/components/fttx/NaoAutorizadas.jsx
// As ONUs plugadas esperando autorizacao.
//
// So busca quando o dono pede. A consulta custa ~13 segundos porque vai
// perguntar pra OLT na hora, e um poll automatico bateria nela o dia inteiro —
// candidato a ser justamente uma das causas da lentidao que motivou esta tela.
import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { FormAutorizar } from './FormAutorizar';
import { usePode } from '../../contexts/AuthContext';

// Na tela Rede a busca abre numa gaveta: `autoProcurar` pergunta a OLT ao abrir
// (o clique que abriu a gaveta e o pedido explicito do dono — nunca um timer),
// `listaInicial` reaproveita a ultima resposta e `onResultado` devolve a lista
// pra tela mostrar o aviso "N ONUs esperando autorizacao".
export function NaoAutorizadas({
  escritaHabilitada: escritaServidor, onAutorizar, ocupado, clienteFixo = null,
  autoProcurar = false, listaInicial = null, onResultado = null,
}) {
  // Sem `rede.autorizar_onu` a lista continua visivel (e leitura), so nao sobe.
  // Vinda da ficha (clienteFixo), quem decidiu foi a previa do backend: pode
  // ser 'pedir', e ai o 403 abre o dialogo de permissao.
  const podeAutorizar = usePode()('rede.autorizar_onu');
  const escritaHabilitada = escritaServidor && (podeAutorizar || Boolean(clienteFixo));
  const [escolhida, setEscolhida] = useState(null);
  const [lista, setLista] = useState(listaInicial);
  const [buscando, setBuscando] = useState(false);
  const [erro, setErro] = useState(null);
  const [ms, setMs] = useState(null);
  const avisar = useRef(onResultado);
  avisar.current = onResultado;

  const procurar = async () => {
    setBuscando(true);
    setErro(null);
    setEscolhida(null);
    try {
      // 30s de teto: a chamada leva ~13s e o padrao do cliente e 10s.
      const r = await api.post('/api/fttx/nao-autorizadas', {}, 30000);
      setLista(r.onus || []);
      avisar.current?.(r.onus || []);
      setMs(r.ms ?? null);
    } catch (e) {
      setErro(e.message);
    } finally {
      setBuscando(false);
    }
  };

  const procurarRef = useRef(procurar);
  procurarRef.current = procurar;
  useEffect(() => { if (autoProcurar) procurarRef.current(); }, [autoProcurar]);

  return (
    <div className="card card-pad mb-3">
      <div className="card-cab">
        <div className="card-titulo">ONUs esperando autorização</div>
        <button className="btn btn-info btn-pequeno" onClick={procurar} disabled={buscando}>
          {buscando ? 'Perguntando à OLT…' : 'Procurar ONU nova'}
        </button>
      </div>

      {erro && <div className="aviso aviso-erro mt-2">{erro}</div>}

      {buscando && <div className="dica mt-2">A OLT leva uns 13 segundos para responder isso.</div>}

      {!buscando && lista?.length === 0 && (
        <div className="vazio mt-2">
          <div className="vazio-emoji">🔌</div>
          <div>Nenhuma ONU esperando.</div>
          <div className="vazio-dica">
            Peça pro técnico plugar a ONU na casa do cliente e procure de novo.
            {ms !== null ? ` (consulta levou ${Math.round(ms / 1000)}s)` : ''}
          </div>
        </div>
      )}

      {lista?.length > 0 && (
        <div className="tabela-scroll mt-2">
          <table className="tabela">
            <thead>
              <tr>
                <th>Serial</th>
                <th className="td-centro">Slot</th>
                <th className="td-centro">PON</th>
                <th>Tipo</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((o, i) => (
                <tr
                  key={o.phy_addr || i}
                  className={escritaHabilitada ? 'linha-clicavel' : undefined}
                  onClick={() => escritaHabilitada && setEscolhida(o)}
                >
                  <td className="td-mono">{o.phy_addr || o.phyAddr || '—'}</td>
                  <td className="td-centro td-mono">{o.slot ?? '—'}</td>
                  <td className="td-centro td-mono">{o.pon ?? '—'}</td>
                  <td>{o.type || o.tipo || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="dica mt-1">
            {escritaHabilitada
              ? 'Clique na linha da ONU para subir.'
              : !escritaServidor
                ? 'A operação de ONU está desligada no servidor — só dá para consultar.'
                : 'Autorizar ONU não está no seu acesso — só dá para consultar.'}
          </div>
        </div>
      )}
      {escolhida && (
        <FormAutorizar
          key={escolhida.phy_addr || escolhida.phyAddr}
          onu={escolhida}
          ocupado={ocupado}
          clienteFixo={clienteFixo}
          onCancelar={() => setEscolhida(null)}
          onAutorizar={async (dados) => {
            // Fecha so no sucesso: falhou, o form fica e o retry usa a mesma chave.
            const r = await onAutorizar(dados);
            if (r?.ok !== false) {
              setEscolhida(null);
              // A que subiu sai da lista (e do aviso da tela Rede): senao o
              // aviso seguiria contando uma ONU que ja nao esta esperando.
              const serial = String(dados?.serial || escolhida.phy_addr || escolhida.phyAddr || '');
              const resto = (lista || []).filter(o => String(o.phy_addr || o.phyAddr || '') !== serial);
              setLista(resto);
              avisar.current?.(resto);
            }
            return r;
          }}
        />
      )}
    </div>
  );
}
