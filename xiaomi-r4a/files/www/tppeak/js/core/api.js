// ubus-JSON-RPC über uhttpd (/ubus). Anmeldung über rpcd-Sitzungen.
const ANONYMOUS = '00000000000000000000000000000000';
let session = ANONYMOUS;
try { session = sessionStorage.getItem('tppeak.session') || ANONYMOUS; } catch { /* egal */ }
let nextId = 1;

export class ApiError extends Error {
  constructor(code, detail) { super(detail ?? code); this.code = code; }
}

function store(value) {
  session = value;
  try { sessionStorage.setItem('tppeak.session', value); } catch { /* egal */ }
}

export async function call(object, method, args = {}) {
  let body;
  try {
    const res = await fetch('/ubus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method: 'call', params: [session, object, method, args] }),
    });
    body = await res.json();
  } catch {
    throw new ApiError('network');
  }
  // -32002 = Zugriff verweigert, ubus-Status 6 = keine Berechtigung
  if (body.error) throw new ApiError(body.error.code === -32002 ? 'auth' : 'backend', body.error.message);
  const [status, data] = body.result ?? [];
  if (status === 6) throw new ApiError('auth');
  if (status !== 0) throw new ApiError('backend', `ubus status ${status}`);
  if (data?.error) throw new ApiError(data.error);
  return data ?? {};
}

export async function login(password) {
  store(ANONYMOUS);
  const data = await call('session', 'login', { username: 'root', password, timeout: 1800 });
  if (!data.ubus_rpc_session) throw new ApiError('auth');
  store(data.ubus_rpc_session);
}

export function logout() { store(ANONYMOUS); }
export const isLoggedIn = () => session !== ANONYMOUS;
