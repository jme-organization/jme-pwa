// src/components/os/OfertasConcluidaOs.jsx — o que aparece depois de concluir a OS:
// sugestao de encerrar a ocorrencia, comodato registrado/falhou, recolhimento
// fechado e ofertas (`registrar_comodato` com "Registrar agora", ativar contrato,
// devolver comodato, editar endereco). Nunca verde (DESIGN.md: verde e dinheiro).
import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import { api } from '../../api/client';
import { linkFicha, linkOcorrencia } from '../../utils/atendimento';
import { ehRecusaDePermissao } from '../../utils/acoesRede';
import { novaChaveA5, textoErroA5, textoItemComodato } from '../../utils/cadastroA5';
import { avisar } from '../../utils/toast';

const norm = (v) => (v ? String(v).trim().toUpperCase() : '');

function mesmaPeca(a, b) {
  const sa = norm(a?.serial);
  const sb = norm(b?.serial);
  if (sa && sb) return sa === sb;
  const ma = norm(a?.mac);
  const mb = norm(b?.mac);
  if (ma && mb) return ma === mb;
  return false;
}

function OfertaRegistrarComodatoItem({ contratoId, item, erroInicial = '' }) {
  const [estado, setEstado] = useState('pendente'); // pendente | enviando | feito
  const [erro, setErro] = useState('');
  const chave = useRef(novaChaveA5('oscmd'));
  const desc = textoItemComodato(item) || 'Equipamento';

  const registrar = async () => {
    if (estado !== 'pendente') return;
    setEstado('enviando');
    setErro('');
    try {
      const corpo = { tipo: item.tipo || 'onu', chave: chave.current };
      if (item.modelo) corpo.modelo = item.modelo;
      if (item.serial) corpo.serial = item.serial;
      if (item.mac) corpo.mac = item.mac;
      if (item.observacao) corpo.observacao = item.observacao;
      const r = await api.post(`/api/cadastro/contratos/${encodeURIComponent(contratoId)}/comodato`, corpo, 30000);
      setEstado('feito');
      avisar(r?.repetido ? 'Este equipamento já estava registrado.' : 'Equipamento registrado no contrato.', 'ok');
    } catch (err) {
      setEstado('pendente');
      if (ehRecusaDePermissao(err)) return;
      if (err?.status === 409 && err?.corpo?.codigo === 'equipamento_em_comodato') {
        const outro = err.corpo.contrato_id;
        setErro(`Este equipamento já está emprestado${outro ? ` no contrato ${outro}` : ' em outro contrato'}: dê baixa lá antes.`);
        return;
      }
      if (err?.status === 409 && err?.corpo?.codigo === 'chave_reusada') {
        chave.current = novaChaveA5('oscmd');
      }
      setErro(textoErroA5(err));
    }
  };

  if (estado === 'feito') {
    return (
      <div className="aviso aviso-info" role="status">
        <span className="aviso-corpo">Comodato registrado: {desc}.</span>
      </div>
    );
  }
  return (
    <div className="aviso aviso-alerta" role={erroInicial ? 'alert' : 'status'}>
      <span className="aviso-corpo">
        {erroInicial ? (
          <>Não consegui registrar <strong>{desc}</strong> no comodato{!erro ? `: ${erroInicial}.` : '.'}</>
        ) : (
          <>Equipamento ainda não registrado no comodato: <strong>{desc}</strong>.</>
        )}
        {erro && <span className="aviso-detalhe">{erro}</span>}
        <span className="cad-acoes mt-1">
          <button type="button" className="btn btn-primario cad-btn" disabled={estado === 'enviando'} onClick={registrar}>
            {estado === 'enviando' ? 'Registrando…' : 'Registrar agora'}
          </button>
          <Link className="cad-link" to={linkFicha(contratoId, 'contrato')}>
            Abrir comodato na ficha <FiArrowRight aria-hidden="true" />
          </Link>
        </span>
      </span>
    </div>
  );
}

/** Resultado completo do concluir OS (gaveta e Minhas OS). */
export function OfertasConcluidaOs({ resultado, podeEncerrar }) {
  if (!resultado) return null;
  const oc = resultado.ocorrencia;
  const comodatos = Array.isArray(resultado.comodato) ? resultado.comodato : [];
  const registrados = comodatos.filter((c) => c?.ok && c.item);
  const falhos = comodatos.filter((c) => c && c.ok === false);
  const rec = resultado.recolhimento;
  const ofertas = resultado.ofertas && typeof resultado.ofertas === 'object' ? resultado.ofertas : {};
  const ofertaCmd = ofertas.registrar_comodato;
  const itensOferta = ofertaCmd?.contrato_id && Array.isArray(ofertaCmd.itens) ? ofertaCmd.itens : [];

  // Junta o item que falhou com a oferta "Registrar agora" para nao duplicar na tela.
  const falhosUsados = new Set();
  const ofertasComErro = itensOferta.map((it) => {
    const idx = falhos.findIndex((f, i) => !falhosUsados.has(i) && mesmaPeca(f, it));
    if (idx >= 0) {
      falhosUsados.add(idx);
      return { item: it, erroInicial: falhos[idx].erro || 'recusado pelo servidor' };
    }
    return { item: it, erroInicial: '' };
  });
  const falhosSemOferta = falhos.filter((_, i) => !falhosUsados.has(i));

  const temAlgo = Boolean(oc?.id || registrados.length || falhos.length || rec || Object.keys(ofertas).length);
  if (!temAlgo) return null;

  const dev = Array.isArray(rec?.comodato_devolvidos) ? rec.comodato_devolvidos.length : 0;
  return (
    <div className="cad-resultado mb-2">
      {oc?.id && (
        <div className="aviso aviso-info" role="status">
          <span className="aviso-corpo">
            {oc.sugerir_encerrar ? (
              <>
                OS concluída. Era a última OS da ocorrência:{' '}
                {podeEncerrar
                  ? <Link className="cad-link" to={linkOcorrencia(oc.id)}>encerrar a ocorrência <FiArrowRight aria-hidden="true" /></Link>
                  : 'avise o escritório para encerrar a ocorrência.'}
              </>
            ) : (
              `OS concluída. A ocorrência ainda tem ${oc.os_em_aberto} OS em aberto.`
            )}
          </span>
        </div>
      )}

      {registrados.map((c, i) => (
        <div key={c.item.id || i} className="aviso aviso-info" role="status">
          <span className="aviso-corpo">
            Comodato registrado: {textoItemComodato(c.item)}.
          </span>
        </div>
      ))}

      {falhosSemOferta.map((c, i) => (
        <div key={`${c.serial || c.mac || i}`} className="aviso aviso-alerta" role="alert">
          <span className="aviso-corpo">
            Não consegui registrar {c.serial || c.mac || 'o equipamento'} no comodato: {c.erro || 'recusado pelo servidor'}.
          </span>
        </div>
      ))}

      {rec && (
        <div className="aviso aviso-info" role="status">
          <span className="aviso-corpo">
            {rec.ja_estava
              ? 'O recolhimento desta OS já estava concluído.'
              : `Recolhimento concluído${dev ? ` · ${dev === 1 ? '1 equipamento devolvido' : `${dev} equipamentos devolvidos`} no comodato` : ''}.`}
          </span>
        </div>
      )}

      {ofertasComErro.map(({ item: it, erroInicial }, i) => (
        <OfertaRegistrarComodatoItem
          key={`${it.tipo}-${it.serial || it.mac || i}`}
          contratoId={ofertaCmd.contrato_id}
          item={it}
          erroInicial={erroInicial}
        />
      ))}

      {ofertas.ativar_contrato?.contrato_id && (
        <div className="aviso aviso-info" role="status">
          <span className="aviso-corpo">
            O contrato ainda está como novo (aguardando instalação).{' '}
            <Link className="cad-link" to={linkFicha(ofertas.ativar_contrato.contrato_id, 'contrato')}>
              Abrir ficha para ativar <FiArrowRight aria-hidden="true" />
            </Link>
          </span>
        </div>
      )}

      {ofertas.devolver_comodato?.contrato_id && (
        <div className="aviso aviso-alerta" role="status">
          <span className="aviso-corpo">
            Equipamento retirado ({ofertas.devolver_comodato.serial}) pode estar em comodato no contrato.{' '}
            <Link className="cad-link" to={linkFicha(ofertas.devolver_comodato.contrato_id, 'contrato')}>
              Dar baixa na ficha <FiArrowRight aria-hidden="true" />
            </Link>
          </span>
        </div>
      )}

      {ofertas.editar_endereco?.contrato_id && (
        <div className="aviso aviso-info" role="status">
          <span className="aviso-corpo">
            Lembre de atualizar o endereço no contrato.{' '}
            <Link className="cad-link" to={linkFicha(ofertas.editar_endereco.contrato_id, 'dados')}>
              Abrir endereço na ficha <FiArrowRight aria-hidden="true" />
            </Link>
          </span>
        </div>
      )}
    </div>
  );
}
