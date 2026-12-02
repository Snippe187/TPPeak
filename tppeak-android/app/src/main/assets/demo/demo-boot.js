// Demo-Modus: Die Oberfläche läuft ohne Gerät. Anfragen an /ubus beantwortet das Mock-Backend (erfundene Daten) direkt im Browser.
// Diese Datei und js/demo/mock-api.mjs werden nur im Demo-Modus geladen; es geht nichts ins Netz.
const { rpc } = await import('./js/demo/mock-api.mjs');
const realFetch = window.fetch.bind(window);
window.fetch = async (url, options = {}) => {
  if (String(url).endsWith('/ubus') && options.body) {
    const message = JSON.parse(options.body);
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: message.id, result: rpc(message.params) }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }
  return realFetch(url, options);
};
await import('./js/app.js');
