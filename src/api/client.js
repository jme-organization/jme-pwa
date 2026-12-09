// src/api/client.js — cliente HTTP centralizado com auth e timeout

const API = import.meta.env.VITE_API_URL || '';
const TIMEOUT_MS = 10000;
const CHAVE_TOKEN = 'jme_token';

// O token fica no localStorage e vai no Authorization. Antes daqui saia um
// header x-api-key com a VITE_ADMIN_API_KEY, e como Vite injeta a variavel no
// bundle, qualquer pessoa que abrisse o painel lia a chave de admin no
// JavaScript — sem login nenhum, direto no devtools. O token do login vale 7
// dias, e por sessao de navegador, e o backend pode invalidar trocando o
// JWT_SECRET.
export function getToken() {
    try { return localStorage.getItem(CHAVE_TOKEN); } catch (_) { return null; }
}

export function setToken(token) {
    try {
        if (token) localStorage.setItem(CHAVE_TOKEN, token);
        else localStorage.removeItem(CHAVE_TOKEN);
    } catch (_) {}
}

// Quem escuta isto e o AuthContext: token expirado ou revogado derruba pra tela
// de login em vez de deixar a pagina cheia de erro sem explicacao.
function avisarSessaoExpirada() {
    try { window.dispatchEvent(new CustomEvent('jme:sessao-expirada')); } catch (_) {}
}

function headers(extra = {}) {
    const h = { 'Content-Type': 'application/json', ...extra };
    const token = getToken();
    if (token) h['Authorization'] = `Bearer ${token}`;
    return h;
}

// O timeout precisa do signal DENTRO do fetch. Antes daqui o AbortController
// era criado e jogado fora: `withTimeout` recebia a promise ja disparada, o
// abort nao chegava em ninguem e uma rota lenta ficava girando pra sempre.
// Por isso `fazer` e uma funcao que recebe o signal, e nao uma promise pronta.
function comTimeout(fazer, ms = TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    return fazer(controller.signal)
        .catch((e) => {
            if (e?.name === 'AbortError') throw new Error('O servidor demorou demais para responder.');
            throw e;
        })
        .finally(() => clearTimeout(timer));
}

// 403 NAO derruba a sessao (so o 401): a pessoa continua logada e o painel
// explica o que faltou. Dois avisos por evento, para o AuthContext e o dialogo
// de "Pedir permissao" escutarem sem cada tela saber deles:
//   - trocar_senha: senha temporaria ainda nao trocada -> tela de troca;
//   - precisa_permissao/sem_permissao em ESCRITA -> dialogo. Em leitura (GET)
//     nao: uma tela que carrega 5 rotas abriria 5 dialogos sem ninguem clicar.
export const EVENTO_PERMISSAO = 'jme:precisa-permissao';
export const EVENTO_TROCAR_SENHA = 'jme:trocar-senha';

function avisar(nome, detalhe) {
    try { window.dispatchEvent(new CustomEvent(nome, { detail: detalhe })); } catch (_) {}
}

function avisarRecusa(status, body, metodo, silenciarPermissao) {
    if (status !== 403 || !body) return;
    if (body.codigo === 'trocar_senha') { avisar(EVENTO_TROCAR_SENHA, body); return; }
    if (metodo === 'GET' || silenciarPermissao) return;
    if (body.codigo === 'precisa_permissao' || body.codigo === 'sem_permissao') avisar(EVENTO_PERMISSAO, body);
}

async function check(resp, metodo = 'GET', silenciarPermissao = false) {
    if (resp.status === 401) {
        setToken(null);
        avisarSessaoExpirada();
        throw new Error('Sessão expirada. Entre de novo.');
    }
    if (!resp.ok) {
        const ct = resp.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
            const body = await resp.json();
            // status e corpo seguem no erro: as telas do carne Efi decidem pelo
            // codigo (409 ja_enviada, 502 incerto...), nao so pela mensagem.
            const err = new Error(body.erro || body.error || body.aviso || 'Erro na requisição');
            err.status = resp.status;
            err.corpo = body;
            avisarRecusa(resp.status, body, metodo, silenciarPermissao);
            throw err;
        }
        const err = new Error(`HTTP ${resp.status}: ${resp.statusText}`);
        err.status = resp.status;
        throw err;
    }
    const ct = resp.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    return resp.json();
}

// opcoes.silenciarPermissao: escrita de fundo (ninguem clicou) nao abre o dialogo de 403.
const comCorpo = (metodo) => (url, body, ms, opcoes = {}) => comTimeout(
    (signal) => fetch(API + url, { method: metodo, headers: headers(), body: JSON.stringify(body ?? {}), signal }).then((r) => check(r, metodo, Boolean(opcoes?.silenciarPermissao))),
    ms,
);

// Arquivo binario de rota autenticada (hoje: a midia do atendimento).
//
// `<img src>` e `<audio src>` NAO mandam header Authorization — foi o mesmo
// problema do QR, que por isso vivia numa <img src="/qr?k=CHAVE"> com a chave
// de admin no bundle. Aqui o arquivo e buscado com o Bearer e a tela usa
// URL.createObjectURL no blob.
//
// 410 tem significado proprio: a midia foi apagada pela retencao de 180 dias e
// a mensagem continua valendo. Quem chama desenha "(expirado)", nao um erro.
async function paraBlob(resp) {
    if (resp.status === 401) {
        setToken(null);
        avisarSessaoExpirada();
        throw new Error('Sessão expirada. Entre de novo.');
    }
    if (resp.status === 410) {
        const e = new Error('Mídia expirada');
        e.expirada = true;
        throw e;
    }
    if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
    return resp.blob();
}

export const api = {
    get:    (url, ms)       => comTimeout((signal) => fetch(API + url, { headers: headers(), signal }).then(check), ms),
    blob:   (url, ms)       => comTimeout((signal) => fetch(API + url, { headers: headers(), signal }).then(paraBlob), ms),
    post:   comCorpo('POST'),
    put:    comCorpo('PUT'),
    patch:  comCorpo('PATCH'),
    delete: (url, ms)       => comTimeout((signal) => fetch(API + url, { method: 'DELETE', headers: headers(), signal }).then((r) => check(r, 'DELETE')), ms),
    API,
};

// Login nao passa pelo check() porque 401 aqui e senha errada, nao sessao
// expirada — mandar o usuario pra tela de login que ele ja esta olhando seria
// engolir o erro.
//
// Duas entradas: pessoa ({ login, senha }) e emergencia ({ senha } = a senha
// unica de antes). O backend antigo so conhece a segunda; por isso o corpo de
// emergencia continua exatamente o que o painel sempre mandou.
// Devolve o corpo inteiro: { token, expiraEm, trocar_senha?, usuario?, emergencia? }.
export async function login(credenciais) {
    const { login: usuario, senha } = typeof credenciais === 'string' ? { senha: credenciais } : (credenciais || {});
    const corpoEnvio = usuario ? { login: String(usuario).trim().toLowerCase(), senha } : { senha };
    const resp = await fetch(API + '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpoEnvio),
    });
    let corpo = {};
    try { corpo = await resp.json(); } catch (_) {}
    if (!resp.ok) {
        // 429: travado por tentativas (por login+IP, ou a emergencia inteira).
        // A frase do backend diz quanto esperar; sem ela, a nossa.
        const padrao = resp.status === 429 ? 'Muitas tentativas. Espere 15 minutos e tente de novo.' : 'Não foi possível entrar';
        const err = new Error(corpo.erro || padrao);
        err.status = resp.status;
        err.codigo = corpo.codigo;
        throw err;
    }
    setToken(corpo.token);
    return corpo;
}

export async function verificarSessao() {
    if (!getToken()) return false;
    try {
        const resp = await fetch(API + '/api/auth/verificar', { headers: headers() });
        if (resp.ok) return true;
        if (resp.status === 401) setToken(null);
        return false;
    } catch (_) {
        // Backend fora do ar nao e sessao invalida: mantem o token e deixa o
        // app abrir, que as telas ja sabem mostrar erro de rede.
        return true;
    }
}

/**
 * Quem esta logado. Tres respostas:
 *   { estado:'ok', eu }        backend novo;
 *   { estado:'antigo' }        backend sem /api/auth/eu (404) -> dono de sempre;
 *   { estado:'sem_sessao' }    401 (token vencido/revogado);
 *   { estado:'fora' }          rede/servidor fora: o app abre e as telas mostram o erro.
 */
export async function buscarEu() {
    if (!getToken()) return { estado: 'sem_sessao' };
    let resp;
    try {
        resp = await fetch(API + '/api/auth/eu', { headers: headers() });
    } catch (_) {
        return { estado: 'fora' };
    }
    if (resp.status === 401) { setToken(null); return { estado: 'sem_sessao' }; }
    if (resp.status === 404) return { estado: 'antigo' };
    if (!resp.ok) return { estado: 'fora' };
    try {
        return { estado: 'ok', eu: await resp.json() };
    } catch (_) {
        // 200 sem JSON = SPA/proxy respondendo index.html: rota nao existe.
        return { estado: 'antigo' };
    }
}

// Troca a senha e guarda o token novo (o backend soma versao_token: os outros
// aparelhos caem, este continua).
export async function trocarSenha(senhaAtual, senhaNova) {
    const r = await api.post('/api/auth/trocar-senha', { senha_atual: senhaAtual, senha_nova: senhaNova });
    if (r?.token) setToken(r.token);
    return r;
}
