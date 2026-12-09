// src/components/edicao/BlocoServico.jsx — bloco Servico/Rede de cada servico do contrato (fatia A3).
//
// PATCH /api/cadastro/servicos/:id. Login, MAC, IP fixo e serial da ONU pedem
// `servico.rede_editar`; CTO e porta, `cliente.editar` (a porta do backend
// escolhe pela presenca dos campos de rede). Enquanto a rede do servico e do
// SGP, mudar a rede aqui vira tarefa "Aplicar no SGP" — a tela diz isso ANTES
// do Salvar. Senha nunca passa por aqui (o backend recusa).
import React, { useCallback, useMemo } from 'react';
import { api } from '../../api/client';
import { useEdicaoBloco } from '../../hooks/useEdicaoBloco';
import {
  formServico, corpoServico, validarServico, linhasServico, regraBloco, ROTULOS_SERVICO, CAMPOS_REDE, PERM_REDE, PERM_EDITAR,
} from '../../utils/edicaoCadastro';
import { avisar } from '../../utils/toast';
import { Campo } from '../novoCliente/Campos';
import { BlocoEditavel, LinhasLeitura } from './BlocoEditavel';

export function notaRedeServico(autoridade) {
  if (autoridade === 'nosso') return 'A rede deste serviço é nossa, mas o RADIUS próprio ainda não existe: mudar login, MAC, IP ou ONU aqui não mexe na conexão ainda.';
  return 'A rede deste serviço ainda é do SGP: mudar login, MAC, IP ou ONU aqui vira tarefa em “Aplicar no SGP”, e a conexão só muda quando aplicarem lá.';
}

const DICAS = { login: 'Minúsculas, números e . _ -', mac: 'AA:BB:CC:DD:EE:FF', onu_serial: '8 a 16 letras e números', ip_fixo: 'Vazio = IP do pool' };

function FormServico({ sessao, idBase, podeRede, podeCto, autoridade }) {
  const f = sessao.form;
  const er = sessao.errosCampo;
  const mudar = (k) => (v) => sessao.mudarForm((x) => ({ ...x, [k]: v }));
  return (
    <>
      {podeRede ? (
        <>
          <p className="cli-nota ed-nota-rede">{notaRedeServico(autoridade)}</p>
          {CAMPOS_REDE.map((k) => (
            <Campo key={k} campo={`${idBase}.${k}`} rotulo={ROTULOS_SERVICO[k]} opcional={k !== 'login'} valor={f[k]} onMudar={mudar(k)} erro={er[k]}
              dica={DICAS[k]} autoCapitalize={k === 'login' ? 'none' : 'characters'} autoComplete="off" className="ed-campo-mono" />
          ))}
        </>
      ) : (
        <p className="cli-nota">Login, MAC, IP e ONU pedem a permissão de rede: aqui só CTO e porta.</p>
      )}
      {podeCto && (
        <div className="wiz-grade">
          <Campo campo={`${idBase}.cto`} rotulo={ROTULOS_SERVICO.cto} opcional valor={f.cto} onMudar={mudar('cto')} erro={er.cto} />
          <Campo campo={`${idBase}.cto_porta`} rotulo={ROTULOS_SERVICO.cto_porta} opcional valor={f.cto_porta} onMudar={mudar('cto_porta')} erro={er.cto_porta} inputMode="numeric" />
        </div>
      )}
    </>
  );
}

function BlocoUmServico({ cad, servico, indice, total, pode, onMudou }) {
  const podeRede = pode(PERM_REDE);
  const podeCto = pode(PERM_EDITAR);
  const pecas = useMemo(() => ({
    formDe: formServico, linhas: linhasServico,
    montar: (form, base) => corpoServico(form, base, { podeRede, podeCto }),
    validar: (form, base) => validarServico(form, { podeRede, podeCto }, base),
  }), [podeRede, podeCto]);
  const onSalvo = useCallback(() => { avisar('Serviço: salvo.', 'ok'); cad.recarregar(); onMudou?.(); }, [cad, onMudou]);
  const enviar = useCallback((corpo) => api.patch(`/api/cadastro/servicos/${encodeURIComponent(servico.id)}`, corpo), [servico.id]);
  const onAtual = useCallback((atual) => cad.atualizarServico(servico.id, atual), [cad, servico.id]);
  const sessao = useEdicaoBloco({ registro: servico, ...pecas, enviar, onSalvo, onAtual, onRecarregar: cad.recarregar });
  const login = formServico(servico).login;
  const titulo = total > 1 ? `Serviço ${indice + 1}${login ? ` · ${login}` : ''}` : 'Serviço e rede';
  const idBase = `ed-servico-${indice}`;
  return (
    <BlocoEditavel
      id={idBase} titulo={titulo} sessao={sessao}
      regra={regraBloco('servico', { contrato: cad.contrato, servico, pode })}
      leitura={(
        <>
          <LinhasLeitura linhas={linhasServico(servico)} soPreenchidas={false} />
          {servico.ativo !== false && cad.contrato?.autoridade_registro === 'nosso' && (
            <p className="cli-nota">{notaRedeServico(servico.autoridade_rede)}</p>
          )}
        </>
      )}
      formulario={sessao.aberto && <FormServico sessao={sessao} idBase={idBase} podeRede={podeRede} podeCto={podeCto} autoridade={servico.autoridade_rede} />}
    />
  );
}

export function BlocosServico({ cad, pode, onMudou }) {
  const servicos = Array.isArray(cad.contrato?.servicos) ? cad.contrato.servicos : [];
  if (!servicos.length) return <p className="cli-indisponivel">Nenhum serviço neste contrato no nosso cadastro.</p>;
  return servicos.map((s, i) => (
    <BlocoUmServico key={s.id} cad={cad} servico={s} indice={i} total={servicos.length} pode={pode} onMudou={onMudou} />
  ));
}
