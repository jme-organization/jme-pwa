// src/components/edicao/BlocoContrato.jsx — bloco Contrato da aba Contrato (fatia A3):
// enderecos de instalacao e de cobranca; atras do "Avancado", fidelidade,
// vendedor, etiquetas, midia, SMS e observacao. PATCH /api/cadastro/contratos/:id
// (`cliente.editar`). Mudou o endereco de instalacao de um contrato que o SGP
// conhece: vira tarefa em "Aplicar no SGP" (a resposta diz).
import React, { useCallback } from 'react';
import { api } from '../../api/client';
import { useEdicaoBloco } from '../../hooks/useEdicaoBloco';
import {
  formContrato, corpoContrato, validarContrato, linhasContrato, regraBloco, mesclarContrato, marcarContrato,
} from '../../utils/edicaoCadastro';
import { escrever, rotuloAvancado } from '../../utils/novoCliente';
import { avisar } from '../../utils/toast';
import { Campo, Avancado } from '../novoCliente/Campos';
import { BlocoEditavel, LinhasLeitura } from './BlocoEditavel';
import { CamposEndereco } from './CamposEndereco';

const PECAS = { formDe: formContrato, linhas: linhasContrato, montar: corpoContrato, validar: validarContrato, mesclar: mesclarContrato, marcar: marcarContrato };

const CAMPOS_AVANCADO = ['fidelidade.meses', 'fidelidade.inicio', 'fidelidade.fim', 'fidelidade.multa', 'vendedor.nome', 'vendedor.comissao_pct', 'tags', 'midia', 'observacao'];

function FormContrato({ sessao }) {
  const f = sessao.form;
  const er = sessao.errosCampo;
  const mudar = (caminho) => (v) => sessao.mudarForm((x) => escrever(x, caminho, v));
  const preenchidos = CAMPOS_AVANCADO.filter((k) => String(k.split('.').reduce((o, p) => o?.[p], f) ?? '').trim()).length + (f.sms_desativado ? 1 : 0);
  const comErro = Object.keys(er).some((k) => /^(fidelidade|vendedor|tags|midia|observacao|sms)/.test(k));
  return (
    <>
      <h5 className="cli-sub">Endereço de instalação</h5>
      <p className="cli-nota">Onde a internet está. Se o SGP conhece este contrato, a mudança vira tarefa em “Aplicar no SGP”.</p>
      <CamposEndereco form={f.instalacao} prefixo="endereco_instalacao" idBase="ed-instalacao" erros={er}
        onMudar={(k, v) => mudar(`instalacao.${k}`)(v)} />

      <label className="marcavel wiz-marcavel">
        <input type="checkbox" checked={f.cobranca_diferente} onChange={(e) => mudar('cobranca_diferente')(e.target.checked)} />
        <span>Cobrança em outro endereço</span>
      </label>
      {f.cobranca_diferente && (
        <fieldset className="wiz-sub">
          <legend className="wiz-rotulo">Endereço de cobrança</legend>
          <CamposEndereco form={f.cobranca} prefixo="endereco_cobranca" idBase="ed-cobranca" erros={er}
            onMudar={(k, v) => mudar(`cobranca.${k}`)(v)} />
        </fieldset>
      )}

      <Avancado id="ed-contrato-avancado" contagem={{ total: CAMPOS_AVANCADO.length + 1, preenchidos }} rotulo={rotuloAvancado} forcarAberto={comErro}>
        <fieldset className="wiz-sub">
          <legend className="wiz-rotulo">Fidelidade</legend>
          <div className="wiz-grade">
            <Campo campo="ed-contrato.fidelidade.meses" rotulo="Meses" opcional valor={f.fidelidade.meses} onMudar={mudar('fidelidade.meses')} erro={er['fidelidade.meses']} inputMode="numeric" />
            <Campo campo="ed-contrato.fidelidade.multa" rotulo="Multa (R$)" opcional valor={f.fidelidade.multa} onMudar={mudar('fidelidade.multa')} erro={er['fidelidade.multa']} inputMode="decimal" />
          </div>
          <div className="wiz-grade">
            <Campo campo="ed-contrato.fidelidade.inicio" rotulo="Início" opcional tipo="date" valor={f.fidelidade.inicio} onMudar={mudar('fidelidade.inicio')} erro={er['fidelidade.inicio']} />
            <Campo campo="ed-contrato.fidelidade.fim" rotulo="Fim" opcional tipo="date" valor={f.fidelidade.fim} onMudar={mudar('fidelidade.fim')} erro={er['fidelidade.fim']} />
          </div>
        </fieldset>
        <div className="wiz-grade">
          <Campo campo="ed-contrato.vendedor.nome" rotulo="Vendedor" opcional valor={f.vendedor.nome} onMudar={mudar('vendedor.nome')} erro={er['vendedor.nome'] || er.vendedor} />
          <Campo campo="ed-contrato.vendedor.comissao_pct" rotulo="Comissão (%)" opcional valor={f.vendedor.comissao_pct} onMudar={mudar('vendedor.comissao_pct')} erro={er['vendedor.comissao_pct']} inputMode="decimal" />
        </div>
        <Campo campo="ed-contrato.tags" rotulo="Etiquetas" opcional valor={f.tags} onMudar={mudar('tags')} erro={er.tags} dica="Separe por vírgula. Até 10." />
        <Campo campo="ed-contrato.midia" rotulo="Como conheceu (mídia)" opcional valor={f.midia} onMudar={mudar('midia')} erro={er.midia} />
        <label className="marcavel wiz-marcavel">
          <input type="checkbox" checked={f.sms_desativado} onChange={(e) => mudar('sms_desativado')(e.target.checked)} />
          <span>Não mandar SMS para este contrato</span>
        </label>
        <Campo campo="ed-contrato.observacao" rotulo="Observação" opcional erro={er.observacao}>
          <textarea className="entrada" value={f.observacao} onChange={(e) => mudar('observacao')(e.target.value)} maxLength={500} rows={3} />
        </Campo>
      </Avancado>
    </>
  );
}

export function BlocoContrato({ cad, pode, onMudou }) {
  const { contrato } = cad;
  const onSalvo = useCallback(() => { avisar('Contrato: salvo.', 'ok'); cad.recarregar(); onMudou?.(); }, [cad, onMudou]);
  const enviar = useCallback((corpo) => api.patch(`/api/cadastro/contratos/${encodeURIComponent(contrato.id)}`, corpo), [contrato.id]);
  const sessao = useEdicaoBloco({
    registro: contrato, ...PECAS, enviar, onSalvo, onAtual: cad.atualizarContrato, onRecarregar: cad.recarregar,
  });
  return (
    <BlocoEditavel
      id="ed-contrato" titulo="Contrato" sessao={sessao}
      regra={regraBloco('contrato', { contrato, pode })}
      leitura={<LinhasLeitura linhas={linhasContrato(contrato)} />}
      formulario={sessao.aberto && <FormContrato sessao={sessao} />}
    />
  );
}
