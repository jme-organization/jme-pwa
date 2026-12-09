// src/components/acoes/SenhaPppoe.jsx — "Ver senha PPPoE" para configurar o roteador.
//
// A senha e lida AO VIVO no SGP (POST, Cache-Control: no-store) e fica na tela
// so `mostrarPorS` segundos (30). Depois some da tela E do estado. Nunca vai
// para console, localStorage nem para o texto de erro. A auditoria do backend
// registra quem viu, quando e de qual contrato.
import React, { useEffect, useRef, useState } from 'react';
import { FiCopy, FiEye } from 'react-icons/fi';
import { api } from '../../api/client';
import { avisar } from '../../utils/toast';
import { ehRecusaDePermissao, textoDoErro } from '../../utils/acoesRede';

const PADRAO_S = 30;

// Segundos que faltam ate `expiraEm` (relogio de parede, nao contagem de ticks).
const faltam = (expiraEm) => Math.ceil((expiraEm - Date.now()) / 1000);

export function SenhaPppoe({ contratoId, login, pedir = false, desabilitado = false }) {
  // { valor, expiraEm, restante } | null. O prazo e pelo RELOGIO: celular que
  // dorme ou aba escondida congela o setInterval, e uma contagem por tick
  // deixaria a senha na tela muito alem dos 30 s. Cada tick e cada volta da
  // aba conferem o relogio; vencida, some na hora.
  const [senha, setSenha] = useState(null);
  const [buscando, setBuscando] = useState(false);
  const [erro, setErro] = useState('');
  const buscandoRef = useRef(false);

  const visivel = Boolean(senha);
  useEffect(() => {
    if (!visivel) return undefined;
    const conferir = () => setSenha((s) => {
      if (!s) return null;
      const r = faltam(s.expiraEm);
      return r <= 0 ? null : (r === s.restante ? s : { ...s, restante: r });
    });
    const t = setInterval(conferir, 1000);
    document.addEventListener('visibilitychange', conferir);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', conferir); };
  }, [visivel]);

  const ver = async () => {
    // Toque duplo: o estado so atualiza no proximo render, o ref barra na hora.
    if (buscandoRef.current) return;
    buscandoRef.current = true;
    setBuscando(true);
    setErro('');
    try {
      const r = await api.post('/api/rede/servico/senha', { contratoId, login }, 20000);
      if (typeof r?.senha === 'string' && r.senha) {
        const n = Number(r.mostrarPorS);
        const s = Number.isFinite(n) && n > 0 ? Math.round(n) : PADRAO_S;
        setSenha({ valor: r.senha, expiraEm: Date.now() + s * 1000, restante: s });
      } else {
        setErro('O SGP não devolveu a senha deste serviço.');
      }
    } catch (err) {
      // 403 de permissao: o dialogo "Pedir permissao" ja abriu.
      if (!ehRecusaDePermissao(err)) setErro(textoDoErro(err));
    } finally {
      buscandoRef.current = false;
      setBuscando(false);
    }
  };

  const copiar = async () => {
    if (!senha) return;
    try {
      await navigator.clipboard.writeText(senha.valor);
      avisar('Senha copiada.');
    } catch {
      avisar('Não consegui copiar. Selecione e copie à mão.', 'erro');
    }
  };

  return (
    <div className="acao-senha">
      {!senha && (
        <button type="button" className="acao-btn acao-btn--neutro" onClick={ver} disabled={buscando || desabilitado}>
          <FiEye aria-hidden="true" />
          {buscando ? 'Lendo no SGP…' : 'Ver senha PPPoE'}
          {pedir && <span className="acao-tag">pede permissão</span>}
        </button>
      )}
      {senha && (
        <div className="acao-senha-aberta">
          <div className="senha-tmp">
            <span className="senha-tmp-valor" aria-label="Senha PPPoE">{senha.valor}</span>
            <button type="button" className="btn acao-senha-copiar" onClick={copiar}>
              <FiCopy aria-hidden="true" /> Copiar
            </button>
          </div>
          {/* So a contagem e anunciada: a senha nao vai para o leitor de tela a cada segundo. */}
          <span className="acao-senha-conta" role="status">Login {login} · some em {senha.restante} s</span>
          <button type="button" className="btn btn-fantasma acao-senha-esconder" onClick={() => setSenha(null)}>Esconder agora</button>
        </div>
      )}
      {erro && <div className="aviso aviso-erro mt-1" role="alert">{erro}</div>}
    </div>
  );
}
