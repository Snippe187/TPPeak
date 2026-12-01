// Anforderung 7: feste IP-Adressen. Die Liste startet absichtlich leer, nichts wird vorab eingetragen.
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { validIpv4, validMac, validHostname } from '../../core/validate.js';

export default {
  id: 'leases', req: 7, group: 'network', status: 'basic',
  strings: {
    de: {
      title: 'Feste IP-Adressen', ap_mode: 'Im Access-Point-Modus vergibt dein vorhandener Router die Adressen. Feste Adressen stellst du dort ein.',
      intro: 'Ein Gerät bekommt immer dieselbe Adresse. Die Liste ist leer, bis du selbst etwas einträgst.',
      empty: 'Noch keine festen Adressen.', add: 'Zuweisung hinzufügen', edit: 'Ändern', remove: 'Löschen',
      device: 'Gerät aus der Liste', manual: 'MAC-Adresse selbst eingeben', mac: 'MAC-Adresse (z. B. 00:00:5e:00:53:01)',
      ip: 'IP-Adresse', name: 'Gerätename (optional)', save: 'Speichern', cancel: 'Abbrechen',
      saved: 'Gespeichert. Das Gerät übernimmt die Adresse bei der nächsten Erneuerung seiner Verbindung, spätestens nach einem Neustart oder wenn es sich neu verbindet.',
      deleted: 'Gelöscht.', confirm_delete: 'Zuweisung für {mac} löschen?',
      err_mac: 'Ungültige MAC-Adresse (Kleinbuchstaben mit Doppelpunkten).', err_ip: 'Ungültige IP-Adresse.',
      err_name: 'Name: Buchstaben, Ziffern und Bindestrich, höchstens 32 Zeichen.',
      network: 'Netz des Geräts: {router} / {mask}',
    },
    en: {
      title: 'Static IP addresses', ap_mode: 'In access point mode your existing router assigns the addresses. Set static addresses there.',
      intro: 'A device always gets the same address. The list stays empty until you add something yourself.',
      empty: 'No static addresses yet.', add: 'Add assignment', edit: 'Edit', remove: 'Delete',
      device: 'Device from the list', manual: 'Enter MAC address myself', mac: 'MAC address (e.g. 00:00:5e:00:53:01)',
      ip: 'IP address', name: 'Device name (optional)', save: 'Save', cancel: 'Cancel',
      saved: 'Saved. The device takes the address when it next renews its connection, at the latest after a reboot or when it reconnects.',
      deleted: 'Deleted.', confirm_delete: 'Delete the assignment for {mac}?',
      err_mac: 'Invalid MAC address (lowercase with colons).', err_ip: 'Invalid IP address.',
      err_name: 'Name: letters, digits and hyphen, 32 characters max.',
      network: 'Device network: {router} / {mask}',
    },
  },
  async render(root, { api }) {
    const message = h('p', { role: 'status', class: 'hint' });
    const list = h('div');
    const editor = h('div');
    let data = { leases: [], mode: 'router' };
    let known = [];

    const load = async () => {
      data = await api.call('tppeak.leases', 'list');
      if (data.mode !== 'router') { root.replaceChildren(h('p', { class: 'tile warn' }, t('leases.ap_mode'))); return false; }
      try { known = (await api.call('tppeak.devices', 'list')).devices ?? []; } catch { known = []; }
      draw();
      return true;
    };
    const fail = (e) => { message.textContent = errorText(e); };

    const form = (lease) => {
      const editing = !!lease;
      const free = known.filter((d) => !data.leases.some((l) => l.mac === d.mac) || d.mac === lease?.mac);
      const pick = h('select', {}, [h('option', { value: '' }, t('leases.manual')),
        ...free.map((d) => h('option', { value: d.mac, selected: d.mac === lease?.mac },
          `${d.alias || d.hostname || d.mac}${d.ip ? ` (${d.ip})` : ''}`))]);
      const mac = h('input', { value: lease?.mac ?? '', placeholder: '00:00:5e:00:53:01', maxLength: 17, readOnly: editing });
      const ip = h('input', { value: lease?.ip ?? '', placeholder: '192.168.1.50', maxLength: 15, inputMode: 'decimal' });
      const name = h('input', { value: lease?.name ?? '', maxLength: 32 });
      pick.addEventListener('change', () => {
        if (pick.value) { mac.value = pick.value; mac.readOnly = true; } else { mac.value = ''; mac.readOnly = false; }
      });
      return h('form', {
        class: 'tile',
        onsubmit: async (e) => {
          e.preventDefault();
          if (!validMac(mac.value)) { message.textContent = t('leases.err_mac'); return; }
          if (!validIpv4(ip.value)) { message.textContent = t('leases.err_ip'); return; }
          if (name.value && !validHostname(name.value)) { message.textContent = t('leases.err_name'); return; }
          try {
            await api.call('tppeak.leases', 'set', { mac: mac.value, ip: ip.value, name: name.value });
            editor.replaceChildren();
            await load();
            message.textContent = t('leases.saved');
          } catch (err) { fail(err); }
        },
      },
      !editing && h('label', {}, t('leases.device'), pick),
      h('label', {}, t('leases.mac'), mac), h('label', {}, t('leases.ip'), ip), h('label', {}, t('leases.name'), name),
      h('div', { class: 'row' }, h('button', { class: 'primary' }, t('leases.save')),
        h('button', { type: 'button', onclick: () => editor.replaceChildren() }, t('leases.cancel'))));
    };

    const draw = () => {
      list.replaceChildren(...(data.leases.length ? data.leases.map((l) => h('article', { class: 'device' },
        h('div', { class: 'device-head static' },
          h('span'),
          h('span', { class: 'device-main' }, h('strong', {}, l.ip), h('span', { class: 'hint' }, [l.name, l.mac].filter(Boolean).join('  ·  '))),
          h('span', { class: 'device-tags' },
            h('button', { type: 'button', onclick: () => editor.replaceChildren(form(l)) }, t('leases.edit')),
            h('button', {
              type: 'button',
              onclick: async () => {
                if (!confirm(t('leases.confirm_delete', { mac: l.mac }))) return;
                try { await api.call('tppeak.leases', 'delete', { mac: l.mac }); await load(); message.textContent = t('leases.deleted'); } catch (e) { fail(e); }
              },
            }, t('leases.remove'))))))
        : [h('p', {}, t('leases.empty'))]));
    };

    root.append(h('div', { class: 'devices' },
      h('p', { class: 'hint' }, t('leases.intro')), message, list,
      h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => editor.replaceChildren(form(null)) }, t('leases.add'))),
      editor));
    if (await load()) {
      root.querySelector('.devices').prepend(h('p', { class: 'hint' }, t('leases.network', { router: data.router, mask: data.netmask })));
    }
  },
};
