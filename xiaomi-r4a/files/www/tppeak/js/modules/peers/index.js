// Anforderung 18: andere TPPeak-Geräte im Netzwerk finden (mDNS) und sich selbst ankündigen.
import { h } from '../../core/dom.js';
import { t, getLang } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';

// Gefundene Einträge sind fremde Eingaben: Der Link wird nur aus einer geprüften privaten IPv4-Adresse gebaut.
const IPV4 = /^(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/;
export function peerUrl(ip) {
  const m = IPV4.exec(ip ?? '');
  if (!m) return null;
  const o = m.slice(1).map(Number);
  if (o.some((n) => n > 255)) return null;
  const isPrivate = o[0] === 10 || (o[0] === 172 && o[1] >= 16 && o[1] <= 31) || (o[0] === 192 && o[1] === 168) || (o[0] === 169 && o[1] === 254);
  return isPrivate ? `http://${o.join('.')}/` : null;
}

export default {
  id: 'peers', req: 18, group: 'tppeak', status: 'basic',
  strings: {
    de: {
      title: 'TPPeak-Geräte im Netzwerk', intro: 'Findet andere TPPeak-Geräte im selben Netz (mDNS) und kündigt dieses Gerät an. Praktisch für Mesh und Access Points.',
      scan: 'Jetzt suchen', scanning: 'Suche läuft, das dauert einige Sekunden …', never: 'Noch nicht gesucht.', none: 'Keine anderen TPPeak-Geräte gefunden.',
      found: '{n} Gerät(e) gefunden, Stand {date}.', unavailable: 'Das Image enthält keinen mDNS-Dienst (umdns): Suchen und Ankündigen sind nicht möglich.',
      no_umdns: 'Der mDNS-Dienst läuft nicht. Nach dem Start erneut suchen.',
      announce: 'Dieses Gerät im Netz ankündigen', announce_hint: 'Andere TPPeak-Geräte sehen dann Name, Modell und Version dieses Geräts. Die Version ist ohnehin ohne Anmeldung abrufbar.',
      saved: 'Gespeichert.', name: 'Name', address: 'Adresse', model: 'Modell', version: 'Version', mode: 'Betriebsart', open: 'Oberfläche öffnen', busy: 'Es läuft bereits eine Suche.',
      unconfigured: 'noch nicht eingerichtet',
      hostname_note: 'Gib jedem Gerät einen eigenen Namen (Hostname). Bei gleichen Namen kann ein Gerät in der Liste fehlen.',
      verified: 'Die Angaben kommen vom jeweiligen Gerät selbst, nicht aus der Ankündigung.',
    },
    en: {
      title: 'TPPeak devices on the network', intro: 'Finds other TPPeak devices on the same network (mDNS) and announces this device. Handy for mesh and access points.',
      scan: 'Search now', scanning: 'Searching, this takes a few seconds …', never: 'Not searched yet.', none: 'No other TPPeak devices found.',
      found: '{n} device(s) found, as of {date}.', unavailable: 'The image contains no mDNS service (umdns): searching and announcing are not possible.',
      no_umdns: 'The mDNS service is not running. Search again after it has started.',
      announce: 'Announce this device on the network', announce_hint: 'Other TPPeak devices then see this device’s name, model and version. The version is retrievable without login anyway.',
      saved: 'Saved.', name: 'Name', address: 'Address', model: 'Model', version: 'Version', mode: 'Mode', open: 'Open interface', busy: 'A search is already running.',
      unconfigured: 'not set up yet',
      hostname_note: 'Give every device its own name (hostname). With equal names a device may be missing from the list.',
      verified: 'The details come from the device itself, not from the announcement.',
    },
  },
  async render(root, { api }) {
    const locale = getLang();
    let data = await api.call('tppeak.peers', 'get');
    let timer = null;
    const message = h('p', { role: 'status' });
    const announce = h('input', { type: 'checkbox', checked: data.announce, disabled: !data.installed });
    const scan = h('button', { type: 'button', onclick: () => start() }, t('peers.scan'));
    const statusLine = h('p');
    const list = h('div');

    const draw = () => {
      scan.disabled = data.running || !data.installed;
      statusLine.textContent = data.running ? t('peers.scanning')
        : !data.installed ? t('peers.unavailable')
          : data.error ? t(`peers.${data.error}`)
            : !data.updated ? t('peers.never')
              : t('peers.found', { n: data.peers.length, date: new Date(data.updated * 1000).toLocaleString(locale) });
      list.replaceChildren(data.peers.length ? h('div', {},
        h('table', {},
          h('thead', {}, h('tr', {}, ['name', 'address', 'model', 'version', 'mode', ''].map((c) => h('th', {}, c ? t(`peers.${c}`) : '')))),
          h('tbody', {}, data.peers.map((p) => {
            const url = peerUrl(p.ip);
            return h('tr', {},
              h('td', {}, p.name), h('td', {}, p.ip), h('td', {}, p.device), h('td', {}, p.version),
              h('td', {}, t(`system.mode_${p.mode}`), p.configured ? '' : ` (${t('peers.unconfigured')})`),
              h('td', {}, url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, t('peers.open')) : ''));
          }))),
        h('p', { class: 'hint' }, t('peers.verified'))) : '');
    };
    const refresh = async () => {
      timer = null;
      try { data = await api.call('tppeak.peers', 'get'); draw(); } catch { /* beim nächsten Mal wieder */ }
      if (data.running && root.isConnected) timer = setTimeout(refresh, 2000);
    };
    const start = async () => {
      try {
        const res = await api.call('tppeak.peers', 'scan');
        message.textContent = res.error === 'busy' ? t('peers.busy') : '';
        data.running = true;
        draw();
        clearTimeout(timer);
        timer = setTimeout(refresh, 2000);
      } catch (e) { message.textContent = errorText(e); }
    };
    announce.addEventListener('change', async () => {
      try {
        await api.call('tppeak.peers', 'set', { announce: announce.checked });
        message.textContent = t('peers.saved');
      } catch (e) { announce.checked = !announce.checked; message.textContent = errorText(e); }
    });

    root.append(h('section', { class: 'tile' },
      h('p', {}, t('peers.intro')), scan, message, statusLine, list),
    h('section', { class: 'tile' },
      h('label', { class: 'choice' }, announce, h('span', {}, t('peers.announce'))),
      h('p', { class: 'hint' }, t('peers.announce_hint')),
      h('p', { class: 'hint' }, t('peers.hostname_note'))));
    draw();
    if (data.running) timer = setTimeout(refresh, 2000);
  },
};
