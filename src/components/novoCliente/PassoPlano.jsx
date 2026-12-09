// src/components/novoCliente/PassoPlano.jsx — passo ③ Plano e rede.
// Sem campo de senha: a senha PPPoE e definida no SGP (o backend recusa senha
// no corpo). "Ja instalado" so aparece para acesso total.
import React from 'react';
import { Campo, Segmentado, Avancado } from './Campos';
import {
  FORMAS_COBRANCA, contarAvancado, rotuloAvancado, camposAvancados, planosDoPop, rotuloPlano,
} from '../../utils/novoCliente';
import { textoFidelidade } from '../../utils/cadastroA5';

const COBRAR = [{ valor: false, rotulo: 'Não cobrado' }, { valor: true, rotulo: 'Cobrado' }];

const LEGENDA_COBRAR = {
  false: 'Só gerenciado: o bot não manda lembrete nem cobra. Dá para ligar depois, na ficha.',
  true: 'O bot envia lembretes e cobra atraso. Ele só começa a cobrar depois da instalação: até lá o cliente fica na lista de cobrança bloqueado.',
};

function statusLogin(info, login) {
  if (!info || !login || info.login !== login) return undefined;
  if (info.estado === 'conferindo') return { tom: 'neutro', texto: 'Conferindo se o login está livre…' };
  if (info.estado === 'livre') return { tom: 'ok', texto: info.sugerido ? '✓ Sugerido e livre.' : '✓ Login livre.' };
  if (info.estado === 'erro') return { tom: 'neutro', texto: 'Não consegui conferir agora: o último passo confere de novo.' };
  return undefined;
}

function AvisoLista({ lista, frase }) {
  if (lista.estado !== 'erro' && lista.estado !== 'sem_acesso') return null;
  return (
    <div className="aviso aviso-erro mb-3">
      <span className="aviso-corpo">
        {lista.estado === 'sem_acesso'
          ? `${frase} não foi liberada para você: o servidor pede "cadastrar cliente" ou "ver o financeiro". Peça ao dono.`
          : `Não consegui carregar ${frase.toLowerCase()}.`}
      </span>
      {lista.estado === 'erro' && <button type="button" className="btn btn-fantasma btn-pequeno" onClick={lista.tentar}>Tentar de novo</button>}
    </div>
  );
}

// Fatia A5: com modelo de fidelidade cadastrado, so os prazos oferecidos (o backend recusa outro).
function CampoFidelidade({ valor, fidelidades, erro, onMudar }) {
  return (
    <Campo campo="plano.avancado.fidelidade_meses" rotulo="Fidelidade" opcional erro={erro} dica="Os prazos vêm de Cadastro · Configurações.">
      <select className={`entrada ${erro ? 'entrada--erro' : ''}`.trim()} value={String(valor ?? '')} onChange={(e) => onMudar(e.target.value)}>
        <option value="">Sem fidelidade</option>
        {fidelidades.map((f) => <option key={f.id} value={String(f.meses)}>{f.nome} · {textoFidelidade(f)}</option>)}
      </select>
    </Campo>
  );
}

export function PassoPlano({ form, set, erros, planos, bases, vencimentos, fidelidades = null, loginInfo, onConferirLogin, podeInstalado }) {
  const p = form.plano;
  const av = p.avancado;
  const doPop = planosDoPop(planos.itens, form.onde.pop_id);
  const contagem = contarAvancado('plano', form);
  const erroAvancado = camposAvancados('plano', form).some((c) => erros[c]);
  const campoAv = (k, rotulo, extra = {}) => (
    <Campo key={k} campo={`plano.avancado.${k}`} rotulo={rotulo} opcional valor={av[k]} onMudar={(v) => set(`plano.avancado.${k}`, v)} erro={erros[`plano.avancado.${k}`]} {...extra} />
  );

  return (
    <>
      <Campo campo="plano.plano_id" rotulo="Plano" erro={erros['plano.plano_id']} dica={planos.estado === 'ok' && !doPop.length ? 'Nenhum plano ativo é vendido neste POP.' : undefined}>
        <select className={`entrada ${erros['plano.plano_id'] ? 'entrada--erro' : ''}`.trim()} value={p.plano_id} onChange={(e) => set('plano.plano_id', e.target.value)} disabled={planos.estado !== 'ok'}>
          <option value="">{planos.estado === 'carregando' ? 'Carregando planos…' : 'Escolha o plano'}</option>
          {doPop.map((pl) => <option key={pl.id} value={String(pl.id)}>{rotuloPlano(pl)}</option>)}
        </select>
      </Campo>
      <AvisoLista lista={planos} frase="A lista de planos" />

      <div className="wiz-campo">
        <span className="wiz-rotulo" id="nc-plano-vencimento_dia-rotulo">Dia de vencimento</span>
        <Segmentado
          rotuloId="nc-plano-vencimento_dia-rotulo" id="nc-plano-vencimento_dia" grade obrigatorio
          opcoes={vencimentos.map((d) => ({ valor: d, rotulo: `Dia ${d}` }))}
          valor={Number(p.vencimento_dia)} onEscolher={(v) => set('plano.vencimento_dia', v)}
          erro={erros['plano.vencimento_dia']}
        />
      </div>

      <div className="wiz-campo">
        <span className="wiz-rotulo" id="nc-plano-forma_cobranca-rotulo">Forma de cobrança</span>
        <Segmentado
          rotuloId="nc-plano-forma_cobranca-rotulo" id="nc-plano-forma_cobranca" grade obrigatorio
          opcoes={FORMAS_COBRANCA} valor={p.forma_cobranca} onEscolher={(v) => set('plano.forma_cobranca', v)}
          erro={erros['plano.forma_cobranca']}
        />
      </div>

      <div className="wiz-campo">
        <span className="wiz-rotulo" id="nc-plano-cobrar_pelo_painel-rotulo">Cobrar pelo painel?</span>
        <Segmentado
          rotuloId="nc-plano-cobrar_pelo_painel-rotulo" id="nc-plano-cobrar_pelo_painel" obrigatorio
          opcoes={COBRAR} valor={Boolean(p.cobrar_pelo_painel)} onEscolher={(v) => set('plano.cobrar_pelo_painel', v)}
          legendaId="nc-plano-cobrar-legenda" erro={erros['plano.cobrar_pelo_painel']}
        />
        <div className="wiz-legenda" id="nc-plano-cobrar-legenda">{LEGENDA_COBRAR[Boolean(p.cobrar_pelo_painel)]}</div>
      </div>

      {p.cobrar_pelo_painel && (
        <>
          <Campo campo="plano.base_id" rotulo="Lista de cobrança" erro={erros['plano.base_id']} dica="A lista do painel em que o cliente entra (a régua do bot).">
            <select className={`entrada ${erros['plano.base_id'] ? 'entrada--erro' : ''}`.trim()} value={String(p.base_id ?? '')} onChange={(e) => set('plano.base_id', e.target.value)} disabled={bases.estado !== 'ok'}>
              <option value="">{bases.estado === 'carregando' ? 'Carregando listas…' : 'Escolha a lista'}</option>
              {bases.itens.map((b) => <option key={b.id} value={String(b.id)}>{b.nome || `Lista ${b.id}`}</option>)}
            </select>
          </Campo>
          <AvisoLista lista={bases} frase="A lista de cobrança" />
        </>
      )}

      <Campo
        campo="plano.login"
        rotulo="Login PPPoE"
        valor={p.login}
        onMudar={(v) => set('plano.login', v.toLowerCase().replace(/\s/g, ''))}
        onBlur={onConferirLogin}
        erro={erros['plano.login']}
        autoComplete="off"
        maxLength={64}
        dica="Sugerido pelo nome (nome.sobrenome). A senha é definida no SGP, não aqui."
        status={statusLogin(loginInfo, (p.login || '').trim())}
      />

      {podeInstalado && (
        <label className="marcavel wiz-marcavel">
          <input
            type="checkbox" id="nc-plano-instalado" checked={p.instalado} onChange={(e) => set('plano.instalado', e.target.checked)}
            aria-invalid={erros['plano.instalado'] ? true : undefined} aria-describedby={erros['plano.instalado'] ? 'nc-plano-instalado-erro' : undefined}
          />
          Já instalado (o contrato nasce ativo)
        </label>
      )}
      {podeInstalado && erros['plano.instalado'] && <div className="wiz-erro" id="nc-plano-instalado-erro">{erros['plano.instalado']}</div>}

      <Avancado contagem={contagem} rotulo={rotuloAvancado} forcarAberto={erroAvancado} id="nc-av-plano">
        <Campo campo="plano.onu_serial" rotulo="Serial da ONU" opcional valor={p.onu_serial} onMudar={(v) => set('plano.onu_serial', v.toUpperCase())} erro={erros['plano.onu_serial']} maxLength={16} />
        <div className="wiz-grade">
          {campoAv('ip_fixo', 'IP fixo', { inputMode: 'decimal' })}
          {campoAv('pool', 'Pool')}
        </div>
        <div className="wiz-grade">
          {campoAv('mac', 'MAC', { placeholder: 'AA:BB:CC:DD:EE:FF', maxLength: 17 })}
          {campoAv('wifi_ssid', 'Nome do Wi-Fi', { maxLength: 32 })}
        </div>
        <div className="wiz-grade">
          {campoAv('cto', 'CTO / splitter')}
          {campoAv('cto_porta', 'Porta', { inputMode: 'numeric' })}
        </div>
        <div className="wiz-grade">
          {fidelidades && fidelidades.length
            ? <CampoFidelidade valor={av.fidelidade_meses} fidelidades={fidelidades} erro={erros['plano.avancado.fidelidade_meses']} onMudar={(v) => set('plano.avancado.fidelidade_meses', v)} />
            : campoAv('fidelidade_meses', 'Fidelidade (meses)', { inputMode: 'numeric' })}
          {campoAv('isento_pct', 'Isenção (%)', { inputMode: 'numeric' })}
        </div>
        <div className="wiz-grade">
          {campoAv('vendedor', 'Vendedor')}
          {campoAv('vendedor_comissao_pct', 'Comissão (%)', { inputMode: 'numeric' })}
        </div>
        {campoAv('midia', 'Como conheceu (mídia)')}
        {campoAv('tags', 'Etiquetas', { dica: 'Separe por vírgula. Até 10.' })}
        <label className="marcavel wiz-marcavel">
          <input type="checkbox" checked={av.autocobranca} onChange={(e) => set('plano.avancado.autocobranca', e.target.checked)} />
          Autocobrança
        </label>
        <Campo campo="plano.avancado.observacao" rotulo="Observação do contrato" opcional erro={erros['plano.avancado.observacao']}>
          <textarea className="entrada" value={av.observacao} maxLength={500} onChange={(e) => set('plano.avancado.observacao', e.target.value)} />
        </Campo>
      </Avancado>
    </>
  );
}
