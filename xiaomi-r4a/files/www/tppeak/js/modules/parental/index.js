// Anforderung 11: Kindersicherung. Profile mit Geräten, gesperrten Webseiten/Kategorien und Internet-Pause nach Zeitplan.
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { windowEditor } from '../../core/windows.js';
import { decodeWindow } from '../../core/schedule.js';

const NAME_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const lines = (text) => text.split('\n').map((l) => l.trim().toLowerCase()).filter(Boolean);

export default {
  id: 'parental', req: 11, group: 'protect', status: 'basic',
  strings: {
    de: {
      title: 'Kindersicherung',
      intro: 'Ein Profil fasst Geräte zusammen und legt fest, wann sie offline sind und welche Webseiten gesperrt bleiben.',
      ap_mode: 'Im Access-Point-Modus ist dieses Gerät nicht das Gateway. Die Kindersicherung gehört dann auf den vorgeschalteten Router.',
      limits: 'Grenzen: Webseiten werden über ihre Adressen gesperrt. Seiten, die sich eine Adresse mit anderen teilen, können mitgesperrt werden, und die Domains der Anbieter ändern sich. Geräte mit eigenem DNS oder DNS-over-HTTPS (z. B. manche Browser) und VPNs umgehen die Sperre, ebenso ein Gerät, das seine MAC-Adresse ändert. Für Erwachseneninhalte gibt es den Familien-DNS (siehe Profil).',
      no_sites: 'Das Paket für Webseiten-Sperren (dnsmasq-full) ist in diesem Image nicht eingebaut. Internet-Pausen funktionieren trotzdem.',
      none: 'Noch kein Profil.', add: 'Profil hinzufügen', edit: 'Bearbeiten', remove: 'Löschen', confirm_delete: 'Profil „{name}“ löschen?',
      name: 'Name des Profils', enabled: 'Profil aktiv', devices: 'Geräte', no_devices: 'Keine Geräte gefunden.', in_other: '(in anderem Profil)',
      adult: 'Pornografie sperren (Familien-DNS)', adult_none: 'Aus', adult_cloudflare: 'Cloudflare für Familien (Schadsoftware und Erwachseneninhalte)', adult_cleanbrowsing: 'CleanBrowsing Adult Filter (Erwachsene, pornografische und explizite Seiten)',
      adult_help: 'Die Namensanfragen dieser Geräte gehen an den gewählten Anbieter, der Erwachsenenseiten nicht auflöst. Verschlüsseltes DNS (DNS-over-TLS) wird für diese Geräte gesperrt. Bleibt der Anbieter aus, haben die Geräte kein DNS. Namen aus dem eigenen Netz (z. B. des Routers) lösen sie dann nicht mehr auf.',
      adult_limits: 'Grenzen: VPNs, Proxys und Browser mit DNS-over-HTTPS umgehen den Filter. Kein Filter ist vollständig. CleanBrowsing sperrt laut Anbieter keine Proxys oder VPNs und lässt Seiten mit gemischten Inhalten durch.',
      adult_badge: 'Erwachsenenfilter', categories: 'Gesperrte Kategorien', cat_social: 'Soziale Netzwerke', cat_video: 'Video und Streaming', cat_games: 'Spiele', cat_chat: 'Chat und Messenger',
      cat_domains: 'Enthaltene Domains', domains: 'Zusätzlich gesperrte Domains (eine pro Zeile, gilt auch für Unterdomains)',
      pause: 'Internet-Pause nach Zeitplan', pause_help: 'In diesen Zeitfenstern haben die Geräte kein Internet. Das lokale Netz bleibt erreichbar.',
      pause_from: 'Offline ab', pause_to: 'Wieder online um',
      save: 'Speichern', cancel: 'Abbrechen', saved: 'Gespeichert. Firewall und DNS werden neu geladen.',
      pause_now: 'Jetzt pausieren', resume: 'Pause beenden', paused: 'pausiert', active: 'aktiv', off: 'ausgeschaltet',
      sites_count: '{n} Domains gesperrt', devices_count: '{n} Gerät(e)', pause_count: '{n} Zeitfenster',
      err_name: 'Bitte einen Namen eintragen.', err_window: 'Jedes Zeitfenster braucht mindestens einen Tag und zwei verschiedene Uhrzeiten.',
      err_domain: 'Ungültige Domain „{v}“.', err_mac_taken: 'Eines der Geräte gehört schon zu einem anderen Profil.',
      err_not_installed: 'Webseiten-Sperren brauchen das Paket dnsmasq-full, das in diesem Image fehlt.',
      clock: 'Uhrzeit auf dem Gerät: {time}', not_synced: 'Die Uhrzeit wurde noch nicht über das Internet abgeglichen. Bis dahin schalten die Zeitfenster nicht.',
      max_profiles: 'Es sind höchstens {n} Profile möglich.',
    },
    en: {
      title: 'Parental controls',
      intro: 'A profile groups devices and sets when they are offline and which websites stay blocked.',
      ap_mode: 'In access point mode this device is not the gateway. Parental controls belong on the upstream router then.',
      limits: 'Limits: websites are blocked by their addresses. Sites that share an address with others may be blocked too, and providers change their domains. Devices with their own DNS or DNS over HTTPS (e.g. some browsers) and VPNs bypass the block, as does a device that changes its MAC address. For adult content there is the family DNS (see profile).',
      no_sites: 'The package for website blocking (dnsmasq-full) is not included in this image. Internet pauses still work.',
      none: 'No profile yet.', add: 'Add profile', edit: 'Edit', remove: 'Delete', confirm_delete: 'Delete profile “{name}”?',
      name: 'Profile name', enabled: 'Profile active', devices: 'Devices', no_devices: 'No devices found.', in_other: '(in another profile)',
      adult: 'Block pornography (family DNS)', adult_none: 'Off', adult_cloudflare: 'Cloudflare for Families (malware and adult content)', adult_cleanbrowsing: 'CleanBrowsing Adult Filter (adult, pornographic and explicit sites)',
      adult_help: 'The name requests of these devices go to the chosen provider, which does not resolve adult sites. Encrypted DNS (DNS over TLS) is blocked for these devices. If the provider is down, the devices have no DNS. They can then no longer resolve names from your own network (e.g. the router).',
      adult_limits: 'Limits: VPNs, proxies and browsers using DNS over HTTPS bypass the filter. No filter is complete. According to the provider CleanBrowsing does not block proxies or VPNs and lets mixed-content sites through.',
      adult_badge: 'adult filter', categories: 'Blocked categories', cat_social: 'Social networks', cat_video: 'Video and streaming', cat_games: 'Games', cat_chat: 'Chat and messengers',
      cat_domains: 'Included domains', domains: 'Additionally blocked domains (one per line, includes subdomains)',
      pause: 'Internet pause by schedule', pause_help: 'During these windows the devices have no internet. The local network stays reachable.',
      pause_from: 'Offline from', pause_to: 'Online again at',
      save: 'Save', cancel: 'Cancel', saved: 'Saved. Firewall and DNS are reloading.',
      pause_now: 'Pause now', resume: 'End pause', paused: 'paused', active: 'active', off: 'turned off',
      sites_count: '{n} domains blocked', devices_count: '{n} device(s)', pause_count: '{n} window(s)',
      err_name: 'Please enter a name.', err_window: 'Every window needs at least one day and two different times.',
      err_domain: 'Invalid domain “{v}”.', err_mac_taken: 'One of the devices already belongs to another profile.',
      err_not_installed: 'Website blocking needs the package dnsmasq-full, which is missing in this image.',
      clock: 'Device time: {time}', not_synced: 'The clock has not been synchronised over the internet yet. Until then the time windows do nothing.',
      max_profiles: 'At most {n} profiles are possible.',
    },
  },
  async render(root, { api }) {
    const message = h('p', { role: 'status' });
    const list = h('div');
    const editorBox = h('div');
    let data;
    let devices = [];
    const label = (d) => d.alias || d.hostname || d.mac;

    const fail = (e) => {
      const known = { mac_taken: 'parental.err_mac_taken', not_installed: 'parental.err_not_installed' };
      message.textContent = known[e.code] ? t(known[e.code]) : errorText(e);
    };

    const load = async () => {
      data = await api.call('tppeak.parental', 'get');
      if (data.mode !== 'router') { root.replaceChildren(h('p', { class: 'tile warn' }, t('parental.ap_mode'))); return false; }
      try { devices = (await api.call('tppeak.devices', 'list')).devices ?? []; } catch { devices = []; }
      draw();
      return true;
    };

    const editor = (profile) => {
      const name = h('input', { value: profile?.name ?? '', maxLength: 32 });
      const enabled = h('input', { type: 'checkbox', checked: profile?.enabled ?? true });
      const takenElsewhere = new Set(data.profiles.filter((p) => p.id !== profile?.id).flatMap((p) => p.macs));
      const chosen = new Set(profile?.macs ?? []);
      const deviceBoxes = devices.map((d) => {
        const box = h('input', { type: 'checkbox', checked: chosen.has(d.mac), disabled: takenElsewhere.has(d.mac) });
        box.addEventListener('change', () => (box.checked ? chosen.add(d.mac) : chosen.delete(d.mac)));
        return h('label', { class: 'choice' }, box, h('span', {}, `${label(d)} (${d.ip || d.mac}) ${takenElsewhere.has(d.mac) ? t('parental.in_other') : ''}`));
      });
      // Gespeicherte Geräte, die gerade nicht in der Geräteliste stehen, bleiben erhalten
      const known = new Set(devices.map((d) => d.mac));
      const hidden = (profile?.macs ?? []).filter((m) => !known.has(m));
      const categoryBoxes = data.categories.map((c) => {
        const box = h('input', { type: 'checkbox', value: c.id, checked: profile?.categories.includes(c.id) ?? false, disabled: !data.sites_supported });
        return h('label', { class: 'choice' }, box,
          h('span', {}, t(`parental.cat_${c.id}`), ' ', h('span', { class: 'hint' }, `(${c.domains.length}: ${c.domains.slice(0, 4).join(', ')}, …)`)));
      });
      const adult = h('select', {}, ['', 'cloudflare', 'cleanbrowsing'].map((v) => h('option', { value: v, selected: v === (profile?.adult ?? '') }, t(`parental.adult_${v || 'none'}`))));
      const domains = h('textarea', { rows: 3, spellcheck: false, value: (profile?.domains ?? []).join('\n'), disabled: !data.sites_supported });
      const pause = windowEditor({ windows: profile?.pause ?? [], max: data.max_windows, firstLabel: 'parental.pause_from', secondLabel: 'parental.pause_to' });

      return h('form', {
        class: 'tile',
        onsubmit: async (e) => {
          e.preventDefault();
          if (!name.value.trim()) { message.textContent = t('parental.err_name'); return; }
          const extra = lines(domains.value);
          const bad = extra.find((d) => !NAME_PATTERN.test(d));
          if (bad) { message.textContent = t('parental.err_domain', { v: bad }); return; }
          const windows = pause.read();
          if (windows === null) { message.textContent = t('parental.err_window'); return; }
          try {
            await api.call('tppeak.parental', 'set_profile', {
              id: profile?.id ?? '', name: name.value.trim(), enabled: enabled.checked, adult: adult.value,
              macs: [...chosen, ...hidden.filter((m) => !chosen.has(m))],
              categories: categoryBoxes.map((l) => l.querySelector('input')).filter((b) => b.checked).map((b) => b.value),
              domains: extra, pause: windows,
            });
            editorBox.replaceChildren();
            await load();
            message.textContent = t('parental.saved');
          } catch (err) { fail(err); }
        },
      },
      h('label', {}, t('parental.name'), name),
      h('label', { class: 'choice' }, enabled, h('span', {}, t('parental.enabled'))),
      h('h3', { class: 'section-title' }, t('parental.devices')),
      ...(deviceBoxes.length ? deviceBoxes : [h('p', {}, t('parental.no_devices'))]),
      h('h3', { class: 'section-title' }, t('parental.adult')),
      h('label', {}, t('parental.adult'), adult),
      h('p', { class: 'hint' }, t('parental.adult_help')), h('p', { class: 'hint' }, t('parental.adult_limits')),
      h('h3', { class: 'section-title' }, t('parental.categories')),
      !data.sites_supported && h('p', { class: 'hint' }, t('parental.no_sites')),
      ...categoryBoxes,
      h('label', {}, t('parental.domains'), domains),
      h('h3', { class: 'section-title' }, t('parental.pause')),
      h('p', { class: 'hint' }, t('parental.pause_help')),
      pause.element,
      h('div', { class: 'row' }, h('button', { class: 'primary' }, t('parental.save')),
        h('button', { type: 'button', onclick: () => editorBox.replaceChildren() }, t('parental.cancel'))));
    };

    const card = (p) => {
      const stateText = !p.enabled ? t('parental.off') : (p.paused || p.manual) ? t('parental.paused') : t('parental.active');
      const sites = new Set([...p.categories.flatMap((id) => data.categories.find((c) => c.id === id)?.domains ?? []), ...p.domains]).size;
      return h('article', { class: 'device' }, h('div', { class: 'device-head static' },
        h('span', { class: `dot${p.enabled && !(p.paused || p.manual) ? ' online' : ''}` }),
        h('span', { class: 'device-main' }, h('strong', {}, p.name),
          h('span', { class: 'hint' }, [t('parental.devices_count', { n: p.macs.length }), t('parental.sites_count', { n: sites }), t('parental.pause_count', { n: p.pause.filter((w) => decodeWindow(w)).length })].join('  ·  '))),
        h('span', { class: 'device-tags' },
          p.adult && h('span', { class: 'badge' }, t('parental.adult_badge')),
          h('span', { class: `badge${p.paused || p.manual ? ' tag-block' : ''}` }, stateText),
          h('button', {
            type: 'button', disabled: !p.enabled,
            onclick: async () => {
              try { await api.call('tppeak.parental', 'set_pause', { id: p.id, paused: !p.manual }); await load(); } catch (e) { fail(e); }
            },
          }, t(p.manual ? 'parental.resume' : 'parental.pause_now')),
          h('button', { type: 'button', onclick: () => editorBox.replaceChildren(editor(p)) }, t('parental.edit')),
          h('button', {
            type: 'button',
            onclick: async () => {
              if (!confirm(t('parental.confirm_delete', { name: p.name }))) return;
              try { await api.call('tppeak.parental', 'delete_profile', { id: p.id }); await load(); } catch (e) { fail(e); }
            },
          }, t('parental.remove')))));
    };

    const draw = () => {
      list.replaceChildren(...(data.profiles.length ? data.profiles.map(card) : [h('p', {}, t('parental.none'))]));
      addButton.disabled = data.profiles.length >= data.max_profiles;
    };

    const addButton = h('button', { class: 'primary', type: 'button', onclick: () => editorBox.replaceChildren(editor(null)) }, t('parental.add'));
    root.append(h('div', { class: 'devices' },
      h('p', {}, t('parental.intro')), h('p', { class: 'hint' }, t('parental.limits')), message, list,
      h('div', { class: 'row' }, addButton), editorBox));
    if (await load()) {
      if (!data.time_synced) root.querySelector('.devices').prepend(h('p', { class: 'tile warn' }, t('parental.not_synced')));
      root.querySelector('.devices').append(h('p', { class: 'hint' }, t('parental.clock', { time: data.time || '–' })));
      if (!data.sites_supported) root.querySelector('.devices').prepend(h('p', { class: 'tile warn' }, t('parental.no_sites')));
    }
  },
};
