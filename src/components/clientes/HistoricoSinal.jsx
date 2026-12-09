// src/components/clientes/HistoricoSinal.jsx — sinal da ONU nas ultimas 14
// coletas (7 dias, 11h e 23h), na aba ONU da ficha.
//
// Sparkline (DESIGN.md, "Rede ao vivo"): linha --text-secondary, ponto na cor
// do nivel (.sinal-*), referencia vermelha hairline no limite critico. A
// tabela das coletas fica num <details> (a versao acessivel). Sem animacao.
import React from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ReferenceLine, ResponsiveContainer } from 'recharts';
import { useLeitura } from '../../hooks/useLeitura';
import { useCorTokens } from '../../hooks/useCorTokens';
import { horaDaFoto } from '../../utils/painel';
import { pontosSinal, nivelSinal, fmtDbm, textoMotivoSinal } from '../../utils/rede';

const COR_NIVEL = { critico: 'red', degradou: 'amber', atencao: 'amber', ok: 'green' };

function Dica({ active, payload }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="grafico-dica">
      <span className="grafico-dica-valor">{fmtDbm(p.v)}</span>
      <span className="grafico-dica-hora">{nivelSinal(p.nivel).rotulo} · {horaDaFoto(new Date(p.t).toISOString())}</span>
    </div>
  );
}

// Ponto na cor do nivel, com anel da cor do fundo (separa do traco).
function desenharPonto(cor) {
  return function PontoSinal({ cx, cy, payload, index }) {
    if (payload?.v === null || payload?.v === undefined || !Number.isFinite(cx) || !Number.isFinite(cy)) return <g key={index} />;
    return <circle key={index} cx={cx} cy={cy} r={4} fill={cor[COR_NIVEL[payload.nivel]] || cor['text-muted']} stroke={cor['bg-card']} strokeWidth={2} />;
  };
}

export function HistoricoSinal({ id }) {
  const { data, error, loading } = useLeitura(id ? `/api/gestao/cliente/${encodeURIComponent(id)}/sinal` : null);
  const cor = useCorTokens();

  if (loading) return <p className="cli-indisponivel">Carregando o histórico…</p>;
  if (error) return <p className="cli-indisponivel">Não consegui ler o histórico de sinal agora.</p>;
  const pontos = pontosSinal(data);
  if (!pontos.length) return <p className="cli-indisponivel">{textoMotivoSinal(data?.motivo)}</p>;

  const critico = data?.limites?.critico_min ?? -27;

  return (
    <div className="sinal-hist">
      {pontos.length >= 2 && (
        <div className="sinal-hist-chart" role="img" aria-label={`Sinal da ONU nas últimas ${pontos.length} coletas, a mais recente ${fmtDbm(pontos[pontos.length - 1].v)}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={pontos} margin={{ top: 8, right: 8, left: 8, bottom: 4 }}>
              <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} hide />
              <YAxis domain={[(min) => Math.min(min, critico) - 1, (max) => Math.max(max, critico) + 1]} hide />
              <ReferenceLine y={critico} stroke={cor.red} strokeWidth={1} />
              <Tooltip content={<Dica />} cursor={{ stroke: cor['text-secondary'], strokeWidth: 1 }} isAnimationActive={false} />
              <Line
                type="monotone"
                dataKey="v"
                stroke={cor['text-secondary']}
                strokeWidth={2}
                connectNulls={false}
                dot={desenharPonto(cor)}
                activeDot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      <details className="grafico-tabela">
        <summary>Ver as {pontos.length} coletas (linha vermelha = {critico} dBm)</summary>
        <div className="tabela-scroll">
          <table className="tabela">
            <thead><tr><th>Coleta</th><th className="td-fim">Rx</th><th className="td-fim">Tx</th><th>Nível</th></tr></thead>
            <tbody>
              {[...pontos].reverse().map((p) => {
                const n = nivelSinal(p.nivel);
                return (
                  <tr key={p.t}>
                    <td className="td-mono">{horaDaFoto(new Date(p.t).toISOString())}</td>
                    <td className="td-mono td-fim"><span className={n.classe}>{fmtDbm(p.v)}</span></td>
                    <td className="td-mono td-fim">{fmtDbm(p.tx)}</td>
                    <td><span className={`rede-nivel ${n.classe}`}>{n.rotulo}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
