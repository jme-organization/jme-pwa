// src/components/edicao/AbasEdicao.jsx — o que as abas Dados, Contrato e Conexao da ficha
// mostram com o cadastro proprio (fatia A3).
//
// Com o nosso registro ao alcance (`cad.estado === 'ok'`), os blocos editaveis
// entram; sem ele (cadastro desligado, backend antigo, fora do acesso), a aba
// fica exatamente como era: a copia do SGP, so leitura. Ficha de contrato que so
// existe no nosso cadastro (`origem: 'cadastro_proprio'`) nao mostra as secoes
// da copia do SGP (nao ha copia).
import React from 'react';
import { Spinner } from '../Spinner';
import { ContratoCadastro } from '../cadastro/ContratoCadastro';
import { SecaoContato, SecaoContrato, SecaoConexao, Secao } from '../clientes/FichaSecoes';
import { BlocoDados, BlocoContatos, BlocoEndereco } from './BlocosCliente';
import { BlocoContrato } from './BlocoContrato';
import { BlocoFinanceiro } from './BlocoFinanceiro';
import { BlocosServico } from './BlocoServico';
import { BlocoAnotacoes } from './Anotacoes';
import { BlocoDocumentos } from '../cadastroA5/Documentos';
import { BlocoComodato } from '../cadastroA5/Comodato';
import { BlocoTitular } from '../cadastroA5/TrocarTitular';
import { AvisoRemovido } from '../cadastroA5/RemoverCliente';

export const ehCadastroProprio = (ficha) => ficha?.origem === 'cadastro_proprio';

function ErroCadastro({ cad }) {
  if (!cad.erro) return null;
  return (
    <div className="aviso aviso-erro ed-erro-cad">
      <span className="aviso-corpo">Não consegui ler o nosso cadastro deste cliente.<span className="aviso-detalhe">{cad.erro}</span></span>
      <button type="button" className="btn btn-fantasma cad-btn" onClick={cad.recarregar}>Tentar de novo</button>
    </div>
  );
}

export function AbaDadosEdicao({ ficha, cad, anot, pode, acessoTotal, remocao }) {
  if (cad.estado === 'carregando') return <Spinner />;
  const ok = cad.estado === 'ok';
  const clienteId = ok ? (cad.cliente?.id ?? cad.contrato?.cliente_id ?? null) : null;
  return (
    <>
      <ErroCadastro cad={cad} />
      {ok && cad.cliente && <AvisoRemovido removido={cad.cliente.removido} resposta={remocao} />}
      {ok && cad.cliente ? (
        <Secao titulo="Cliente no nosso cadastro">
          <BlocoDados cad={cad} pode={pode} acessoTotal={acessoTotal} />
          <BlocoContatos cad={cad} pode={pode} />
          <BlocoEndereco cad={cad} pode={pode} />
          {/* Fatia A5: documentos do cliente (lista com clientes.ver; abrir/enviar/remover com cliente.editar). */}
          <BlocoDocumentos
            key={cad.cliente.id} clienteId={String(cad.cliente.id)} contratoId={cad.contrato?.id ? String(cad.contrato.id) : null}
            editavel={cad.cliente.registro_editavel !== false} removido={Boolean(cad.cliente.removido)} pode={pode}
          />
        </Secao>
      ) : !ehCadastroProprio(ficha) && <SecaoContato ficha={ficha} />}
      {clienteId !== null && <BlocoAnotacoes clienteId={String(clienteId)} contratoId={cad.contrato?.id ? String(cad.contrato.id) : null} anot={anot} pode={pode} />}
    </>
  );
}

export function AbaContratoEdicao({ ficha, cad, pode, rodadaA1, onMudouA1, onMudouA3 }) {
  const contratoId = ficha.contrato?.id ?? null;
  const ok = cad.estado === 'ok' && cad.contrato;
  return (
    <>
      {contratoId !== null && <ContratoCadastro key={contratoId} contratoId={String(contratoId)} rodada={rodadaA1} onMudou={onMudouA1} />}
      <ErroCadastro cad={cad} />
      {ok && (
        <Secao titulo="Contrato no nosso cadastro">
          <BlocoContrato cad={cad} pode={pode} onMudou={onMudouA3} />
          <BlocoFinanceiro cad={cad} pode={pode} onMudou={onMudouA3} />
          {/* Fatia A5: titular (troca com previa) e equipamento emprestado. */}
          <BlocoTitular cad={cad} pode={pode} onMudou={onMudouA3} />
          <BlocoComodato key={cad.contrato.id} contrato={cad.contrato} pode={pode} />
        </Secao>
      )}
      {!ehCadastroProprio(ficha) && <SecaoContrato ficha={ficha} />}
    </>
  );
}

export function AbaConexaoEdicao({ ficha, cad, pode, onMudouA3 }) {
  const ok = cad.estado === 'ok' && cad.contrato;
  return (
    <>
      <ErroCadastro cad={cad} />
      {ok && (
        <Secao titulo="Serviço e rede no nosso cadastro">
          <BlocosServico cad={cad} pode={pode} onMudou={onMudouA3} />
        </Secao>
      )}
      {ehCadastroProprio(ficha)
        ? <p className="cli-nota">Contrato do nosso cadastro: o SGP ainda não tem este login, então não há sessão nem histórico de conexão para mostrar.</p>
        : <SecaoConexao conexao={ficha.conexao} />}
    </>
  );
}
