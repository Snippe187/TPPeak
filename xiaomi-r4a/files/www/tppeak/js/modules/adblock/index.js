// Anforderung 10: Werbe-/Tracker-Blocker auf DNS-Ebene (Hosts-Listen, wie bei Pi-hole).
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';

const URL_PATTERN = /^https:\/\/[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}(\/[A-Za-z0-9._~%/+=-]*)?(\?[A-Za-z0-9._~%&=+/-]*)?$/;
const NAME_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const lines = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean);

export default {
  id: 'adblock', req: 10, group: 'protect', status: 'basic',
  strings: {
    de: {
      title: 'Werbeblocker',
      intro: 'Blockiert Werbe- und Tracker-Domains für das ganze Netz: Das Gerät antwortet auf deren Namensanfragen nicht mit der echten Adresse.',
      limits: 'Wirkt nur bei Geräten, die dieses Gerät als DNS-Server nutzen (Router-Modus: alle, Access-Point-Modus: nur Gäste). Geräte mit eigenem DNS oder DNS-over-HTTPS (z. B. manche Browser) umgehen den Blocker. Die Liste liegt im Arbeitsspeicher und wird nach einem Neustart neu geladen. Eine zu strenge Liste kann Webseiten kaputt machen: dafür gibt es die Ausnahmen.',
      ap_note: 'Im Access-Point-Modus nutzen deine Geräte meist den DNS-Server deines Routers: der Blocker erreicht dann nur Gäste.',
      enable: 'Werbeblocker einschalten', lists: 'Listen', preset_stevenblack: 'StevenBlack Hosts (ca. 80 000 Domains, MIT-Lizenz, braucht etwa 10 bis 15 MB Arbeitsspeicher)',
      custom: 'Eigene Listen (https, eine pro Zeile, Hosts-Format)', own: 'Zusätzlich blockieren (eine Domain pro Zeile)',
      allow: 'Ausnahmen: nie blockieren (eine Domain pro Zeile, gilt auch für Unterdomains)',
      save: 'Speichern', saved: 'Gespeichert. Die Liste wird im Hintergrund geladen.', update: 'Jetzt aktualisieren', started: 'Aktualisierung gestartet.',
      status: 'Stand', entries: '{n} Domains blockiert', updated: 'Zuletzt geladen: {date}', never: 'Noch nicht geladen.', running: 'Wird gerade geladen …',
      off: 'ausgeschaltet', err_download: 'Das Laden der Liste ist fehlgeschlagen. Die bisherige Liste bleibt aktiv.',
      err_url: 'Eine gespeicherte Adresse ist ungültig.', err_write: 'Die Liste konnte nicht gespeichert werden.',
      bad_url: 'Ungültige Adresse „{v}“. Erlaubt ist nur https, ohne Port und ohne IP-Adresse.',
      bad_name: 'Ungültige Domain „{v}“.', too_many: 'Zu viele Einträge (höchstens {n}).', need_source: 'Wähle eine Liste oder trage eigene Domains ein.',
      stats_note: 'Eine Statistik, wie oft etwas blockiert wurde, gibt es noch nicht.',
    },
    en: {
      title: 'Ad blocker',
      intro: 'Blocks ad and tracker domains for the whole network: the device does not answer their name requests with the real address.',
      limits: 'Only works for devices that use this device as DNS server (router mode: all, access point mode: guests only). Devices with their own DNS or DNS over HTTPS (e.g. some browsers) bypass the blocker. The list lives in memory and is reloaded after a reboot. A list that is too strict can break websites: that is what the exceptions are for.',
      ap_note: 'In access point mode your devices mostly use your router’s DNS server: the blocker then only reaches guests.',
      enable: 'Turn on ad blocker', lists: 'Lists', preset_stevenblack: 'StevenBlack Hosts (about 80,000 domains, MIT licence, needs about 10 to 15 MB of memory)',
      custom: 'Own lists (https, one per line, hosts format)', own: 'Additionally block (one domain per line)',
      allow: 'Exceptions: never block (one domain per line, includes subdomains)',
      save: 'Save', saved: 'Saved. The list is being loaded in the background.', update: 'Update now', started: 'Update started.',
      status: 'Status', entries: '{n} domains blocked', updated: 'Last loaded: {date}', never: 'Not loaded yet.', running: 'Loading …',
      off: 'turned off', err_download: 'Loading the list failed. The previous list stays active.',
      err_url: 'A stored address is invalid.', err_write: 'The list could not be saved.',
      bad_url: 'Invalid address “{v}”. Only https, no port and no IP address.',
      bad_name: 'Invalid domain “{v}”.', too_many: 'Too many entries (at most {n}).', need_source: 'Choose a list or enter your own domains.',
      stats_note: 'There are no statistics yet on how often something was blocked.',
    },
  },
  async render(root, { api }) {
    const message = h('p', { role: 'status' });
    const fail = (e) => { message.textContent = errorText(e); };
    let data = await api.call('tppeak.adblock', 'get');
    const preset = data.presets[0];
    const customUrls = data.sources.filter((u) => u !== preset.url);

    const enable = h('input', { type: 'checkbox', checked: data.enabled });
    const useSteven = h('input', { type: 'checkbox', checked: data.sources.includes(preset.url) });
    const custom = h('textarea', { rows: 2, spellcheck: false, value: customUrls.join('\n') });
    const own = h('textarea', { rows: 4, spellcheck: false, value: data.own.join('\n') });
    const allow = h('textarea', { rows: 3, spellcheck: false, value: data.allow.join('\n') });
    const statusLine = h('p');
    let timer = null;

    const drawStatus = () => {
      const bits = [];
      if (data.running) bits.push(t('adblock.running'));
      else if (!data.enabled) bits.push(t('adblock.off'));
      else if (data.updated) bits.push(t('adblock.entries', { n: data.count.toLocaleString() }), t('adblock.updated', { date: new Date(data.updated * 1000).toLocaleString() }));
      else bits.push(t('adblock.never'));
      statusLine.replaceChildren(bits.join(' · '),
        data.error && !data.running && data.error !== 'disabled' ? h('span', { class: 'error' }, ` ${t(`adblock.err_${data.error}`)}`) : '');
    };
    const refresh = async () => {
      try { data = await api.call('tppeak.adblock', 'get'); drawStatus(); } catch { /* beim nächsten Mal wieder */ }
      timer = data.running ? setTimeout(refresh, 3000) : null;
    };

    const collect = () => {
      const urls = [...(useSteven.checked ? [preset.url] : []), ...lines(custom.value)];
      const names = { own: lines(own.value).map((n) => n.toLowerCase()), allow: lines(allow.value).map((n) => n.toLowerCase()) };
      const badUrl = urls.find((u) => !URL_PATTERN.test(u));
      if (badUrl) return t('adblock.bad_url', { v: badUrl });
      for (const list of Object.values(names)) {
        if (list.length > data.max_names) return t('adblock.too_many', { n: data.max_names });
        const bad = list.find((n) => !NAME_PATTERN.test(n));
        if (bad) return t('adblock.bad_name', { v: bad });
      }
      if (urls.length > data.max_sources) return t('adblock.too_many', { n: data.max_sources });
      if (enable.checked && urls.length === 0 && names.own.length === 0) return t('adblock.need_source');
      return { enabled: enable.checked, sources: urls, own: names.own, allow: names.allow };
    };

    const form = h('form', {
      class: 'tile',
      onsubmit: async (e) => {
        e.preventDefault();
        const payload = collect();
        if (typeof payload === 'string') { message.textContent = payload; return; }
        try {
          await api.call('tppeak.adblock', 'set', payload);
          message.textContent = t('adblock.saved');
          data.running = payload.enabled;
          drawStatus();
          setTimeout(refresh, 1500);
        } catch (err) { fail(err); }
      },
    },
    h('label', { class: 'choice' }, enable, h('span', {}, t('adblock.enable'))),
    h('h3', { class: 'section-title' }, t('adblock.lists')),
    h('label', { class: 'choice' }, useSteven, h('span', {}, t('adblock.preset_stevenblack'))),
    h('label', {}, t('adblock.custom'), custom),
    h('label', {}, t('adblock.own'), own),
    h('label', {}, t('adblock.allow'), allow),
    h('div', { class: 'row' }, h('button', { class: 'primary' }, t('adblock.save')),
      h('button', {
        type: 'button',
        onclick: async () => {
          try { await api.call('tppeak.adblock', 'update'); message.textContent = t('adblock.started'); data.running = true; drawStatus(); setTimeout(refresh, 1500); } catch (e) { fail(e); }
        },
      }, t('adblock.update'))));

    root.append(h('div', { class: 'devices' },
      h('p', {}, t('adblock.intro')),
      data.mode === 'ap' && h('p', { class: 'tile warn' }, t('adblock.ap_note')),
      h('p', { class: 'hint' }, t('adblock.limits')),
      message, form,
      h('h3', { class: 'section-title' }, t('adblock.status')), statusLine,
      h('p', { class: 'hint' }, t('adblock.stats_note'))));
    drawStatus();
    if (data.running) timer = setTimeout(refresh, 3000);
    return () => clearTimeout(timer);
  },
};
