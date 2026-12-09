// src/components/efi/AbaCarneEfi.jsx — carnes Efi e boletos de instalacao do cliente.
import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { Spinner } from '../Spinner';
import { ModalGerarCarne } from './ModalGerarCarne';
import { ModalBoasVindasEfi } from './ModalBoasVindasEfi';
import { ModalSubstituirCarne } from './ModalSubstituirCarne';
import { ModalCancelarParcelas } from './ModalCancelarParcelas';
import { badgeCarne, badgeParcela, fmtCentavos, fmtDataISO, linhasCarne } from '../../utils/efi';

export function AbaCarneEfi({ cliente, onGerado }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState(null);
  const [modal, setModal] = useState(null); // { tipo, carne? }

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      setDados(await api.get(`/api/efi/cliente/${cliente.id}/carnes`));
    } catch (e) {
      setErro(e.message || 'Não consegui carregar os carnês.');
    }
  }, [cliente.id]);

  useEffect(() => { carregar(); }, [carregar]);

  const fechar = () => setModal(null);
  const fecharERecarregar = () => { setModal(null); carregar(); };

  const carnes = Array.isArray(dados?.carnes) ? dados.carnes : [];
  const cobrancas = Array.isArray(dados?.cobrancas) ? dados.cobrancas : [];
  const temAtivo = carnes.some(c => (c.status || 'ativo') === 'ativo');

  return (
    <div>
      <div className="linha mb-3">
        <button type="button" className="btn btn-primario" onClick={() => setModal({ tipo: 'gerar' })}>Gerar carnê</button>
        {temAtivo && (
          <>
            <button type="button" className="btn" onClick={() => setModal({ tipo: 'boasvindas' })}>Ver boas-vindas</button>
            <button type="button" className="btn btn-perigo" onClick={() => setModal({ tipo: 'cancelar' })}>Cancelar parcelas futuras</button>
          </>
        )}
      </div>

      {erro ? (
        <div className="aviso aviso-erro">
          <span className="aviso-corpo">{erro}</span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={carregar}>Tentar de novo</button>
        </div>
      ) : !dados ? (
        <Spinner />
      ) : carnes.length === 0 && cobrancas.length === 0 ? (
        <div className="vazio vazio-curto">
          <span className="vazio-emoji">📒</span>
          Nenhum carnê Efí
          <span className="vazio-dica">Use o botão Gerar carnê para criar o primeiro.</span>
        </div>
      ) : (
        <>
          {carnes.map(c => {
            const b = badgeCarne(c.status);
            const ativo = (c.status || 'ativo') === 'ativo';
            return (
              <div key={c.id} className="card card-pad mb-3">
                <div className="linha mb-2">
                  <span className="card-titulo">Carnê de {fmtCentavos(c.valor_centavos)} por parcela</span>
                  <span className={`badge ${b.classe}`}>{b.rotulo}</span>
                  <span className="dica linha-fim">Criado em {fmtDataISO(c.criado_em)}</span>
                </div>
                <div className="tabela-scroll">
                  <table className="tabela">
                    <thead><tr><th>Parcela</th><th>Competência</th><th>Vencimento</th><th>Valor</th><th>Situação</th><th /></tr></thead>
                    <tbody>
                      {linhasCarne(c).map(l => (
                        <tr key={l.chave}>
                          <td className="td-mono">{l.numero}</td>
                          <td>{l.competencia}</td>
                          <td>{l.vencimento}</td>
                          <td className="td-mono">{l.valor}</td>
                          <td><span className={`badge ${l.badge.classe}`}>{l.badge.rotulo}</span></td>
                          <td className="td-fim">{l.link && <a href={l.link} target="_blank" rel="noreferrer">Boleto</a>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="linha mt-3">
                  {c.link && <a className="btn btn-info btn-pequeno" href={c.link} target="_blank" rel="noreferrer">Abrir carnê</a>}
                  {c.pdf && <a className="btn btn-pequeno" href={c.pdf} target="_blank" rel="noreferrer">PDF</a>}
                  {ativo && <button type="button" className="btn btn-alerta btn-pequeno" onClick={() => setModal({ tipo: 'trocar', carne: c })}>Trocar plano/vencimento</button>}
                </div>
              </div>
            );
          })}

          {cobrancas.length > 0 && (
            <>
              <span className="rotulo">Boletos de instalação</span>
              <div className="pilha-fina">
                {cobrancas.map(c => {
                  const b = badgeParcela(c.status);
                  return (
                    <div key={c.id} className="fatura-linha">
                      <span className="fatura-ref">{fmtDataISO(c.vencimento)}</span>
                      <span className="fatura-meio">{fmtCentavos(c.valor_centavos)}{c.descricao ? ` · ${c.descricao}` : ''}</span>
                      <span className={`badge ${b.classe}`}>{b.rotulo}</span>
                      {c.link && <a href={c.link} target="_blank" rel="noreferrer">Boleto</a>}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {modal?.tipo === 'gerar' && <ModalGerarCarne cliente={cliente} onClose={fecharERecarregar} onGerado={() => { carregar(); onGerado?.(); }} />}
      {modal?.tipo === 'boasvindas' && <ModalBoasVindasEfi cliente={cliente} onClose={fechar} />}
      {modal?.tipo === 'trocar' && <ModalSubstituirCarne carne={modal.carne} cliente={cliente} onClose={fecharERecarregar} onTrocado={carregar} />}
      {modal?.tipo === 'cancelar' && <ModalCancelarParcelas cliente={cliente} onClose={fecharERecarregar} onCancelado={carregar} />}
    </div>
  );
}
