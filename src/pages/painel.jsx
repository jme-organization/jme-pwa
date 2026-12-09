// src/pages/painel.jsx — Painel Cockpit (/painel): 4 faixas, grade assimetrica 8/4.
//
// Regra desta tela: so mostra numero que o backend entrega. Metrica sem
// endpoint vira "—" com legenda "sem dado" (nunca zero, nunca estimativa).
// /api/gestao/metricas entrega online por POP, suspensos, inadimplentes e
// recebido no mes. Com a coleta de rede ligada no backend (Fase B) vem tambem
// online ao vivo (`online_origem`), quedas de hoje, ONUs criticas e a serie
// de 24h; desligada, esses campos nao vem e cada lugar mostra "sem dado".
// Metricas e quedas se atualizam a cada 5 min, so com a aba visivel.
import React from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { FiArrowRight, FiClock, FiAlertTriangle, FiTool, FiMessageCircle, FiCalendar, FiTruck, FiWifiOff } from 'react-icons/fi';
import { useFetch } from '../hooks/useFetch';
import { useSSEData } from '../hooks/useSSEData';
import { useNotifications } from '../contexts/NotificationContext';
import { Spinner } from '../components/Spinner';
import { GraficoOnline } from '../components/cockpit/GraficoOnline';
import { fmtMoeda } from '../utils/formatadores';
import {
  SEM_DADO, filtrarPops, fmtNumero, fmtPct, medidorPop, somarCaixa,
  montarPendencias, resumoRede, juntarMetricas, somarCampo, horaDaFoto,
} from '../utils/painel';
import {
  AUTO_REFRESH_MS, origemOnline, totalRede, filtrarQuedas, pendenciasQuedas, juntarPendencias,
} from '../utils/rede';

// Atualiza sozinho a cada 5 min, so com a aba do navegador visivel.
const AO_VIVO = { intervaloMs: AUTO_REFRESH_MS, intervaloSoVisivel: true };

const ICONE_PENDENCIA = {
  'promessas-hoje': FiClock,
  'promessas-amanha': FiClock,
  inadimplentes: FiAlertTriangle,
  chamados: FiTool,
  conversas: FiMessageCircle,
  agendamentos: FiCalendar,
  instalacoes: FiTruck,
  'efi-alertas': FiAlertTriangle,
  'efi-conciliacao': FiClock,
};
const iconeDe = (item) => (item.tipo === 'queda' ? FiWifiOff : ICONE_PENDENCIA[item.id] || FiAlertTriangle);

const TOM_VALOR = { info: 'val-info', erro: 'val-erro', alerta: '', neutro: '' };

function Numero({ valor, classe = '', pequeno = false }) {
  const sem = valor === SEM_DADO;
  return (
    <span className={`kpi-grande ${pequeno ? 'kpi-grande--sm' : ''} ${sem ? 'kpi-grande--sem' : classe}`}>{valor}</span>
  );
}

function Tile({ rotulo, valor, classe, apoio }) {
  return (
    <div className="tile">
      <span className="tile-rotulo">{rotulo}</span>
      <Numero valor={valor} classe={classe} />
      <span className="tile-apoio">{apoio}</span>
    </div>
  );
}

function Contagem({ rotulo, valor, dica }) {
  const texto = fmtNumero(valor);
  const sem = texto === SEM_DADO;
  return (
    <span className={sem ? 'sem' : ''} title={sem ? 'Sem dado por POP' : dica}>
      {rotulo}: <b className={sem ? 'sem' : ''}>{texto}</b>
    </span>
  );
}

function CardPop({ pop }) {
  const m = medidorPop(pop);
  return (
    <div className="pop-card">
      <div className="pop-cab">
        <span className="pop-nome">{pop.nome}</span>
        <span className="pop-numeros">
          <strong>{fmtNumero(m.valor)} / {fmtNumero(m.base)}</strong> ({fmtPct(m.pct)})
        </span>
      </div>
      <div
        className="pop-medidor"
        role="progressbar"
        aria-label={`${pop.nome}: ${m.modo === 'online' ? 'online sobre ativos' : 'ativos sobre contratos'}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={m.pct === null ? undefined : Math.round(m.pct)}
      >
        {m.pct !== null && (
          <div className={`pop-medidor-preench modo-${m.modo}`} style={{ width: `${m.pct}%` }} />
        )}
      </div>
      <div className="pop-rodape">
        <span className="cobrados">Cobrados: <b>{fmtNumero(pop.cobrados)}</b></span>
        <Contagem rotulo="Suspensos" valor={pop.suspensos} dica="Contratos suspensos no SGP" />
        <Contagem rotulo="Inadimpl." valor={pop.inadimplentes} dica="Contratos com boleto do SGP vencido há mais de 5 dias" />
        <Contagem rotulo="Quedas hoje" valor={pop.quedas_hoje} dica="Quedas confirmadas hoje neste POP" />
        <Contagem rotulo="ONUs críticas" valor={pop.onus_criticas} dica="ONUs com sinal abaixo de −27 dBm na última coleta" />
      </div>
    </div>
  );
}

function ListaPops({ pop, estado }) {
  const { data, loading, error, refetch, lista } = estado;
  if (loading && !data) return <Spinner />;
  if (error && !data) {
    return (
      <div className="aviso aviso-erro">
        <span className="aviso-corpo">
          Não consegui carregar os POPs agora.
          <span className="aviso-detalhe">{error}</span>
        </span>
        <button type="button" className="btn btn-fantasma btn-pequeno" onClick={refetch}>Tentar de novo</button>
      </div>
    );
  }
  if (lista.length === 0) {
    return (
      <div className="vazio vazio-curto">
        Nenhum POP para mostrar
        <span className="vazio-dica">{pop === 'Todos' ? 'A base ainda não tem POPs.' : `Não achei o POP ${pop} na base.`}</span>
      </div>
    );
  }
  return <div className="pops">{lista.map(p => <CardPop key={p.id || p.nome} pop={p} />)}</div>;
}

// POPs do backend (/api/gestao/pops) com as metricas (/api/gestao/metricas)
// juntadas por nome, ja filtrados pelo seletor do topo. Metrica que falha nao
// derruba a lista: os numeros dela viram "—".
function usePops(pop, metricas) {
  const busca = useFetch('/api/gestao/pops');
  const lista = filtrarPops(juntarMetricas(busca.data?.pops, metricas), pop);
  const modo = lista.some(p => medidorPop(p).modo === 'online') ? 'online' : 'ativos';
  const totalAtivos = lista.reduce((soma, p) => soma + (p.ativos || 0), 0);
  return {
    ...busca, lista, modo, totalAtivos, carregado: Boolean(busca.data),
    online: somarCampo(lista, 'online'),
    recebidoMes: somarCampo(lista, 'recebido_mes'),
    pagamentosMes: somarCampo(lista, 'pagamentos_mes'),
    fotoSessoes: horaDaFoto(metricas?.sessoes_em),
    origem: origemOnline(metricas),
  };
}

// A legenda diz de onde vem o numero: "ao vivo · HH:MM" (coleta de 5 em 5
// min) ou "foto das HH:MM" (copia da madrugada) — ninguem le foto como agora.
function apoioOnline(pops) {
  if (!pops.carregado) return 'Carregando…';
  const ativos = `de ${fmtNumero(pops.totalAtivos)} ativos`;
  if (pops.online === null) return `${ativos} · sem dado de conexão`;
  return pops.origem.texto ? `${ativos} · ${pops.origem.texto}` : ativos;
}

function apoioQuedas(valor, quedas) {
  if (valor === null) return 'Sem dado de quedas';
  const abertos = quedas ? quedas.abertos : null;
  return typeof abertos === 'number' && abertos > 0
    ? `confirmadas hoje · ${fmtNumero(abertos)} ainda fora`
    : 'confirmadas hoje';
}

function apoioCriticas(valor, em) {
  if (valor === null) return 'Sem dado de sinal no painel';
  const hora = horaDaFoto(em);
  return `abaixo de −27 dBm${hora ? ` · leitura das ${hora}` : ''}`;
}

export function PagePainel() {
  const { pop, status } = useOutletContext();
  const { alertasData: alertas } = useNotifications();
  const { data: caixaLinhas } = useFetch('/api/dashboard/caixa-hoje');
  const { data: metricas } = useSSEData('/api/gestao/metricas', null, AO_VIVO);
  const { data: quedasDia } = useSSEData('/api/gestao/rede/quedas', null, AO_VIVO);
  const pops = usePops(pop, metricas);
  const quedas = filtrarQuedas(quedasDia, pop);
  const quedasHoje = totalRede(metricas, 'quedas_hoje', pop);
  const criticas = totalRede(metricas, 'onus_criticas', pop);
  // Efi desligada responde 503: sem dado, sem item (nunca inventa pendencia).
  const { data: efiStatus } = useFetch('/api/efi/conciliacao/status', 5 * 60 * 1000);

  const rede = resumoRede(status);
  const caixa = somarCaixa(caixaLinhas);
  const pendencias = juntarPendencias(pendenciasQuedas(quedasDia, pop), montarPendencias(alertas, efiStatus));
  const inadimplentes = alertas ? fmtNumero(alertas.inadimplentes) : SEM_DADO;
  const promessas = alertas ? fmtNumero(alertas.promessasHoje) : SEM_DADO;

  return (
    <div className="cockpit-grade">
      <div className="cockpit-coluna">
        <section className="cockpit-bloco" aria-label="Saúde da rede">
          <div className="cockpit-bloco-cab">
            <h2 className="cockpit-bloco-titulo">Saúde da rede</h2>
            <Link to="/painel/rede" className="cli-link">Abrir Rede <FiArrowRight aria-hidden="true" /></Link>
          </div>
          <div className="tiles">
            <Tile rotulo="Status geral" valor={rede.texto} classe={TOM_VALOR[rede.tom]} apoio="Estado da rede que o bot informa ao cliente" />
            <Tile
              rotulo="Online"
              valor={fmtNumero(pops.online)}
              classe="val-info"
              apoio={apoioOnline(pops)}
            />
            <Tile rotulo="Quedas hoje" valor={fmtNumero(quedasHoje)} classe={quedasHoje > 0 ? 'val-erro' : ''} apoio={apoioQuedas(quedasHoje, quedas)} />
            <Tile rotulo="ONUs com sinal crítico" valor={fmtNumero(criticas)} classe={criticas > 0 ? 'val-erro' : ''} apoio={apoioCriticas(criticas, metricas?.onus_criticas_em)} />
          </div>
          <GraficoOnline serie={metricas?.serie_online_24h} pop={pop} />
        </section>

        <section className="cockpit-bloco" aria-label="Por POP">
          <div className="cockpit-bloco-cab">
            <h2 className="cockpit-bloco-titulo sem-ponto">Por POP</h2>
            <span className="cockpit-bloco-nota">{pops.modo === 'online' ? 'Online / Ativos' : 'Ativos / Contratos'}</span>
          </div>
          <ListaPops pop={pop} estado={pops} />
        </section>

        <section className="cockpit-bloco" aria-label="Dinheiro">
          <div className="cockpit-bloco-cab">
            <h2 className="cockpit-bloco-titulo sem-ponto">Dinheiro</h2>
            {pop !== 'Todos' && <span className="cockpit-bloco-nota">Só o recebido no mês segue o POP</span>}
          </div>
          <div className="dinheiro">
            <div className="dinheiro-item">
              <span className="tile-rotulo">Caixa do dia</span>
              <Numero valor={caixa.total === null ? SEM_DADO : fmtMoeda(caixa.total)} classe="val-ok" pequeno />
              <span className="tile-apoio">
                {caixaLinhas ? `${fmtNumero(caixa.baixas)} ${caixa.baixas === 1 ? 'baixa' : 'baixas'} hoje` : 'Carregando…'}
              </span>
            </div>
            <div className="dinheiro-item">
              <span className="tile-rotulo">Recebido no mês</span>
              <Numero valor={pops.recebidoMes === null ? SEM_DADO : fmtMoeda(pops.recebidoMes)} classe="val-ok" pequeno />
              <span className="tile-apoio">
                {pops.recebidoMes === null
                  ? 'Sem dado do mês'
                  : `${fmtNumero(pops.pagamentosMes)} ${pops.pagamentosMes === 1 ? 'boleto pago' : 'boletos pagos'} pelo SGP`}
              </span>
            </div>
            <div className="dinheiro-item">
              <span className="tile-rotulo">Inadimplência (cobrados)</span>
              <Numero valor={inadimplentes} classe="val-erro" pequeno />
              <span className="tile-apoio">clientes há mais de 5 dias · sem valor em R$</span>
            </div>
            <div className="dinheiro-item">
              <span className="tile-rotulo">Promessas pra hoje</span>
              <Numero valor={promessas} classe="val-promessa" pequeno />
              <span className="tile-apoio">Acordos com vencimento hoje</span>
            </div>
          </div>
        </section>
      </div>

      <aside className="cockpit-bloco" aria-label="Precisa de você">
        <div className="cockpit-bloco-cab">
          <h2 className={`cockpit-bloco-titulo ${pendencias.length ? 'tom-erro' : ''}`}>Precisa de você</h2>
          {pendencias.length > 0 && (
            <span className="badge badge-inadimplente">{pendencias.length} {pendencias.length === 1 ? 'pendente' : 'pendentes'}</span>
          )}
        </div>
        {!alertas && pendencias.length === 0 ? (
          <Spinner />
        ) : pendencias.length === 0 ? (
          <div className="vazio vazio-curto">
            <span className="vazio-emoji">✅</span>
            Nada pendente
            <span className="vazio-dica">Quando algo precisar de você, aparece aqui.</span>
          </div>
        ) : (
          <ul className="precisa-lista">
            {pendencias.map(item => {
              const Icone = iconeDe(item);
              return (
                <li key={item.id} className={`precisa-item tom-${item.tom}`}>
                  <span className="precisa-texto"><Icone className="precisa-icone" aria-hidden="true" />{item.texto}</span>
                  <Link to={item.destino} className="btn btn-info precisa-acao">
                    {item.botao} <FiArrowRight aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
}
