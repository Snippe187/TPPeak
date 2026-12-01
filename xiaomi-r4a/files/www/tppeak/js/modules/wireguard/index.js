// Anforderung 8: Fernzugriff per WireGuard (VPN-Server auf diesem Gerät).
import { h } from '../../core/dom.js';
import { t, getLang } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { loadLibrary, buildMatrix, qrSvg } from '../../core/qr.js';

const ENDPOINT_HOST = /^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/;
const ENDPOINT_V6 = /^[0-9a-fA-F:]+:[0-9a-fA-F:]*$/;

const bytes = (n) => {
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = n; let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toLocaleString(getLang(), { maximumFractionDigits: v < 10 && i ? 1 : 0 })} ${units[i]}`;
};

const mod = {
  id: 'wireguard', req: 8, group: 'protect', status: 'basic',
  strings: {
    de: {
      title: 'Fernzugriff (WireGuard)',
      intro: 'Von unterwegs sicher ins Heimnetz: Dieses Gerät ist der VPN-Server, deine Handys und Laptops verbinden sich als Clients. Die Schlüssel entstehen auf diesem Gerät.',
      ap_mode: 'Im Access-Point-Modus gehört der VPN-Server auf den vorgeschalteten Router.',
      missing: 'Das Paket für WireGuard (wireguard-tools) ist in diesem Image nicht eingebaut.',
      needs: 'Voraussetzungen: Von außen muss dieses Gerät erreichbar sein. Hängt es hinter einem anderen Router, leite dort den UDP-Port auf dieses Gerät weiter. Außerdem brauchst du eine feste Adresse oder einen DynDNS-Namen. Wer die Konfiguration eines Clients besitzt, kommt in dein Heimnetz: behandle sie wie ein Passwort.',
      enable: 'Fernzugriff einschalten', port: 'UDP-Port', endpoint: 'Adresse von außen (DynDNS-Name oder öffentliche IP)',
      mgmt: 'Clients dürfen auch die Verwaltung dieses Geräts erreichen (sonst nur DNS und das Heimnetz)',
      save: 'Speichern', saved: 'Gespeichert. Netzwerk und Firewall werden neu geladen.',
      server_key: 'Öffentlicher Schlüssel des Servers', networks: 'VPN-Netz {subnet}, Heimnetz {lan}',
      peers: 'Clients', none: 'Noch kein Client.', add: 'Client hinzufügen', name: 'Name des Clients (z. B. Handy)',
      full: 'Gesamten Internetverkehr über das Heimnetz leiten (statt nur das Heimnetz)',
      create: 'Client erstellen', remove: 'Löschen', confirm_remove: 'Client „{name}“ löschen? Er kann sich danach nicht mehr verbinden.',
      handshake: 'Letzte Verbindung: {when}', never: 'noch nie', transfer: 'Empfangen {rx}, gesendet {tx}',
      config_title: 'Konfiguration für „{name}“', config_note: 'Diese Konfiguration enthält den privaten Schlüssel des Clients und wird NUR JETZT angezeigt. Sie wird nicht gespeichert. Importiere sie in der WireGuard-App (Datei oder Text einfügen) und schließe dieses Fenster erst danach.',
      download: 'Als Datei speichern', copy: 'Kopieren', copied: 'Kopiert.', close: 'Schließen',
      err_endpoint: 'Bitte eine gültige Adresse eintragen (Name oder IP, ohne Leerzeichen).', err_port: 'Port von 1 bis 65535.', err_name: 'Bitte einen Namen eintragen (höchstens 32 Zeichen).',
      err_subnet: 'Nicht möglich: Dein Heimnetz nutzt denselben Adressbereich wie das VPN-Netz (10.200.200.x).',
      need_enable: 'Schalte zuerst den Fernzugriff ein.', max: 'Es sind höchstens {n} Clients möglich.',
      qr_title: 'QR-Code zum Scannen', qr_hint: 'In der WireGuard-App: „+“ und „QR-Code scannen“. Der Code enthält den privaten Schlüssel des Clients: scanne ihn nur mit dem eigenen Gerät und lass niemanden mitlesen.',
      qr_too_long: 'Die Konfiguration ist zu lang für einen QR-Code. Nutze die Datei oder den Text.', qr_failed: 'Der QR-Code konnte nicht erzeugt werden. Nutze die Datei oder den Text.',
    },
    en: {
      title: 'Remote access (WireGuard)',
      intro: 'Reach your home network securely from anywhere: this device is the VPN server, your phones and laptops connect as clients. The keys are created on this device.',
      ap_mode: 'In access point mode the VPN server belongs on the upstream router.',
      missing: 'The package for WireGuard (wireguard-tools) is not included in this image.',
      needs: 'Requirements: this device must be reachable from outside. If it sits behind another router, forward the UDP port to this device there. You also need a fixed address or a DynDNS name. Whoever has a client’s configuration gets into your home network: treat it like a password.',
      enable: 'Turn on remote access', port: 'UDP port', endpoint: 'Address from outside (DynDNS name or public IP)',
      mgmt: 'Clients may also reach this device’s administration (otherwise only DNS and the home network)',
      save: 'Save', saved: 'Saved. Network and firewall are reloading.',
      server_key: 'Server public key', networks: 'VPN network {subnet}, home network {lan}',
      peers: 'Clients', none: 'No client yet.', add: 'Add client', name: 'Client name (e.g. phone)',
      full: 'Route all internet traffic through the home network (instead of only the home network)',
      create: 'Create client', remove: 'Delete', confirm_remove: 'Delete client “{name}”? It can no longer connect afterwards.',
      handshake: 'Last connection: {when}', never: 'never', transfer: 'Received {rx}, sent {tx}',
      config_title: 'Configuration for “{name}”', config_note: 'This configuration contains the client’s private key and is shown ONLY NOW. It is not stored. Import it in the WireGuard app (file or paste text) and close this panel only afterwards.',
      download: 'Save as file', copy: 'Copy', copied: 'Copied.', close: 'Close',
      err_endpoint: 'Please enter a valid address (name or IP, no spaces).', err_port: 'Port from 1 to 65535.', err_name: 'Please enter a name (at most 32 characters).',
      err_subnet: 'Not possible: your home network uses the same address range as the VPN network (10.200.200.x).',
      need_enable: 'Turn on remote access first.', max: 'At most {n} clients are possible.',
      qr_title: 'QR code to scan', qr_hint: 'In the WireGuard app: “+” and “Scan QR code”. The code contains the client’s private key: scan it only with your own device and do not let anyone watch.',
      qr_too_long: 'The configuration is too long for a QR code. Use the file or the text.', qr_failed: 'The QR code could not be created. Use the file or the text.',
    },
  },
  async render(root, { api }) {
    const message = h('p', { role: 'status' });
    const fail = (e) => { message.textContent = e.code === 'subnet_clash' ? t('wireguard.err_subnet') : errorText(e); };
    const data = await api.call('tppeak.wireguard', 'get');
    if (data.mode !== 'router') { root.append(h('p', { class: 'tile warn' }, t('wireguard.ap_mode'))); return; }
    const usable = data.installed;

    const enable = h('input', { type: 'checkbox', checked: data.enabled, disabled: !usable });
    const port = h('input', { type: 'number', min: 1, max: 65535, step: 1, value: data.port, disabled: !usable });
    const endpoint = h('input', { value: data.endpoint, maxLength: 253, autocomplete: 'off', placeholder: 'mein-heimnetz.example.org', disabled: !usable });
    const mgmt = h('input', { type: 'checkbox', checked: data.mgmt, disabled: !usable });

    const refresh = async () => { root.replaceChildren(); await mod.render(root, { api }); };

    const server = h('form', {
      class: 'tile',
      onsubmit: async (e) => {
        e.preventDefault();
        const p = Number(port.value);
        if (!Number.isInteger(p) || p < 1 || p > 65535) { message.textContent = t('wireguard.err_port'); return; }
        const host = endpoint.value.trim();
        if (enable.checked && !(ENDPOINT_HOST.test(host) || ENDPOINT_V6.test(host))) { message.textContent = t('wireguard.err_endpoint'); return; }
        try {
          await api.call('tppeak.wireguard', 'set', { enabled: enable.checked, port: p, endpoint: host, mgmt: mgmt.checked });
          await refresh();
          root.querySelector('[role=status]').textContent = t('wireguard.saved');
        } catch (err) { fail(err); }
      },
    },
    h('label', { class: 'choice' }, enable, h('span', {}, t('wireguard.enable'))),
    h('label', {}, t('wireguard.port'), port), h('label', {}, t('wireguard.endpoint'), endpoint),
    h('label', { class: 'choice' }, mgmt, h('span', {}, t('wireguard.mgmt'))),
    data.public_key && h('p', { class: 'hint' }, `${t('wireguard.server_key')}: ${data.public_key}`),
    data.enabled && h('p', { class: 'hint' }, t('wireguard.networks', { subnet: data.subnet, lan: data.lan ?? '?' })),
    h('button', { class: 'primary', disabled: !usable }, t('wireguard.save')));

    const configBox = h('div');
    const showConfig = (name, text) => {
      const area = h('textarea', { readOnly: true, rows: 12, spellcheck: false, value: text });
      // Der QR-Code entsteht im Browser; die Bibliothek wird erst jetzt nachgeladen
      const qrBox = h('div', { class: 'qr' });
      loadLibrary()
        .then((lib) => {
          const picture = qrSvg(buildMatrix(lib, text));
          qrBox.replaceChildren(picture ?? h('p', { class: 'hint' }, t('wireguard.qr_too_long')));
        })
        .catch(() => qrBox.replaceChildren(h('p', { class: 'hint' }, t('wireguard.qr_failed'))));
      configBox.replaceChildren(h('section', { class: 'tile warn' },
        h('h3', {}, t('wireguard.config_title', { name })), h('p', {}, t('wireguard.config_note')),
        h('h4', {}, t('wireguard.qr_title')), qrBox, h('p', { class: 'hint' }, t('wireguard.qr_hint')), area,
        h('div', { class: 'row' },
          h('button', {
            type: 'button',
            onclick: () => {
              const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
              h('a', { href: url, download: `${name.replace(/[^A-Za-z0-9._-]+/g, '_') || 'client'}.conf` }).click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            },
          }, t('wireguard.download')),
          h('button', {
            type: 'button',
            onclick: async () => { try { await navigator.clipboard.writeText(text); message.textContent = t('wireguard.copied'); } catch { area.select(); } },
          }, t('wireguard.copy')),
          h('button', { type: 'button', onclick: () => configBox.replaceChildren() }, t('wireguard.close'))),
      ));
      configBox.scrollIntoView?.({ block: 'nearest' });
    };

    const newName = h('input', { maxLength: 32, autocomplete: 'off', disabled: !data.enabled });
    const newFull = h('input', { type: 'checkbox', disabled: !data.enabled });
    const addForm = h('form', {
      class: 'tile',
      onsubmit: async (e) => {
        e.preventDefault();
        const name = newName.value.trim();
        if (!name || name.length > 32) { message.textContent = t('wireguard.err_name'); return; }
        try {
          const { config } = await api.call('tppeak.wireguard', 'add_peer', { name, full: newFull.checked });
          newName.value = '';
          showConfig(name, config);
          const fresh = await api.call('tppeak.wireguard', 'get');
          data.peers = fresh.peers;
          drawPeers();
        } catch (err) { fail(err); }
      },
    },
    h('label', {}, t('wireguard.name'), newName),
    h('label', { class: 'choice' }, newFull, h('span', {}, t('wireguard.full'))),
    !data.enabled && h('p', { class: 'hint' }, t('wireguard.need_enable')),
    h('button', { class: 'primary', disabled: !data.enabled || data.peers.length >= data.max_peers }, t('wireguard.create')));

    const peerList = h('div');
    const when = (s) => {
      if (!s) return t('wireguard.never');
      const minutes = Math.max(0, Math.round((Date.now() / 1000 - s) / 60));
      return minutes < 1 ? '<1 min' : minutes < 120 ? `${minutes} min` : new Date(s * 1000).toLocaleString();
    };
    function drawPeers() {
      peerList.replaceChildren(...(data.peers.length ? data.peers.map((p) => h('article', { class: 'device' }, h('div', { class: 'device-head static' },
        h('span', { class: `dot${p.handshake && Date.now() / 1000 - p.handshake < 180 ? ' online' : ''}` }),
        h('span', { class: 'device-main' }, h('strong', {}, p.name),
          h('span', { class: 'hint' }, `${p.ip}${p.full ? ' · ' + t('wireguard.full').split(' (')[0] : ''}`),
          h('span', { class: 'hint' }, `${t('wireguard.handshake', { when: when(p.handshake) })} · ${t('wireguard.transfer', { rx: bytes(p.rx), tx: bytes(p.tx) })}`)),
        h('span', { class: 'device-tags' }, h('button', {
          type: 'button',
          onclick: async () => {
            if (!confirm(t('wireguard.confirm_remove', { name: p.name }))) return;
            try { await api.call('tppeak.wireguard', 'remove_peer', { id: p.id }); data.peers = data.peers.filter((x) => x.id !== p.id); drawPeers(); } catch (e) { fail(e); }
          },
        }, t('wireguard.remove')))))) : [h('p', {}, t('wireguard.none'))]));
    }
    drawPeers();

    root.append(h('div', { class: 'devices' },
      h('p', {}, t('wireguard.intro')), !usable && h('p', { class: 'tile warn' }, t('wireguard.missing')),
      h('p', { class: 'hint' }, t('wireguard.needs')), message, server,
      h('h3', { class: 'section-title' }, t('wireguard.peers')), peerList, configBox, addForm));
  },
};

export default mod;
