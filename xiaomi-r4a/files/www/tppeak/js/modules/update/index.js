// Anforderung 19: Update-Hinweis. Prüft nur, ob es eine neuere Version gibt; installiert wird nichts.
import { h } from '../../core/dom.js';
import { t, getLang } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';

// Der Link kommt aus einer Datei im Netz und wird nur angezeigt, wenn er auf das TPPeak-Repo zeigt.
const REPO_URL = /^https:\/\/github\.com\/Snippe187\/TPPeak(\/[A-Za-z0-9._~%/+=?&#-]{0,200})?$/;
export const safeReleaseUrl = (url) => (typeof url === 'string' && REPO_URL.test(url) ? url : null);

export default {
  id: 'update', req: 19, group: 'tppeak', status: 'basic',
  strings: {
    de: {
      title: 'Updates', intro: 'Prüft, ob es eine neuere TPPeak-Version gibt. Es wird nichts automatisch installiert; ein Image spielst du selbst ein.',
      current: 'Installierte Version', latest: 'Neueste Version', checked: 'Zuletzt geprüft', never: 'Noch nicht geprüft.',
      check: 'Jetzt prüfen', checking: 'Prüfung läuft …', busy: 'Es läuft bereits eine Prüfung.',
      available: 'Neue Version verfügbar: {version} (veröffentlicht am {date}).', up_to_date: 'Du hast die neueste Version.',
      unknown: 'Die installierte Version ({current}) lässt sich nicht vergleichen. Neueste Version: {version}.',
      open: 'Zur Release-Seite', notes: 'Hinweise',
      notice: 'Update verfügbar: {version}',
      err_download: 'Die Prüfung ist fehlgeschlagen. Ist das Gerät mit dem Internet verbunden?', err_invalid: 'Die Antwort war nicht gültig und wurde verworfen.',
      auto: 'Automatisch prüfen und ein Symbol in der Kopfzeile zeigen', saved: 'Gespeichert.',
      freq: 'Wie oft', freq_daily: 'täglich', freq_weekly: 'wöchentlich', weekday: 'Wochentag', hour: 'Uhrzeit (Gerätezeit)', hour_value: '{h}:00 Uhr',
      schedule_note: 'Das Gerät prüft zur gewählten Stunde, aber erst, wenn seine Uhr per Internet bestätigt ist.',
      privacy: 'Quelle: {source}. Dorthin geht nur die Anfrage mit der Adresse deines Anschlusses, keine Daten von diesem Gerät. Ausgeschaltet prüft das Gerät nie von selbst.',
      no_install: 'Ein Image wird hier bewusst nicht installiert: Dafür fehlen noch Signaturprüfung und veröffentlichte Images.',
    },
    en: {
      title: 'Updates', intro: 'Checks whether a newer TPPeak version exists. Nothing is installed automatically; you flash an image yourself.',
      current: 'Installed version', latest: 'Latest version', checked: 'Last checked', never: 'Not checked yet.',
      check: 'Check now', checking: 'Checking …', busy: 'A check is already running.',
      available: 'New version available: {version} (released {date}).', up_to_date: 'You have the latest version.',
      unknown: 'The installed version ({current}) cannot be compared. Latest version: {version}.',
      open: 'Open release page', notes: 'Notes',
      notice: 'Update available: {version}',
      err_download: 'The check failed. Is the device connected to the internet?', err_invalid: 'The response was not valid and was discarded.',
      auto: 'Check automatically and show an icon in the header', saved: 'Saved.',
      freq: 'How often', freq_daily: 'daily', freq_weekly: 'weekly', weekday: 'Weekday', hour: 'Time (device time)', hour_value: '{h}:00',
      schedule_note: 'The device checks at the chosen hour, but only once its clock is confirmed over the internet.',
      privacy: 'Source: {source}. Only the request with your connection’s address goes there, no data from this device. When switched off, the device never checks on its own.',
      no_install: 'An image is deliberately not installed here: signature verification and published images are still missing.',
    },
  },
  async render(root, { api }) {
    const locale = getLang();
    let data = await api.call('tppeak.update', 'get');
    let timer = null;
    const message = h('p', { role: 'status' });
    const auto = h('input', { type: 'checkbox', checked: data.auto });
    const check = h('button', { type: 'button', onclick: () => start() }, t('update.check'));
    const result = h('div');

    const draw = () => {
      check.disabled = data.running;
      const link = safeReleaseUrl(data.url);
      const parts = [];
      if (data.running) parts.push(h('p', {}, t('update.checking')));
      else if (!data.checked) parts.push(h('p', {}, t('update.never')));
      else {
        if (data.state === 'available') parts.push(h('p', { class: 'tile warn' }, t('update.available', { version: data.latest, date: data.released })));
        else if (data.state === 'current') parts.push(h('p', {}, t('update.up_to_date')));
        else if (data.state === 'unknown') parts.push(h('p', {}, t('update.unknown', { current: data.current, version: data.latest })));
        if (data.error) parts.push(h('p', { class: 'error', role: 'alert' }, t(`update.err_${data.error}`)));
        if (data.state === 'available' && data.notes) parts.push(h('p', {}, `${t('update.notes')}: `, data.notes));
        if (data.state === 'available' && link) parts.push(h('p', {}, h('a', { href: link, target: '_blank', rel: 'noopener noreferrer' }, t('update.open'))));
        parts.push(h('p', { class: 'hint' }, `${t('update.checked')}: ${new Date(data.checked * 1000).toLocaleString(locale)}`));
      }
      result.replaceChildren(h('p', {}, `${t('update.current')}: `, h('strong', {}, data.current)), ...parts);
    };
    const refresh = async () => {
      timer = null;
      try { data = await api.call('tppeak.update', 'get'); draw(); } catch { /* beim nächsten Mal wieder */ }
      if (data.running && root.isConnected) timer = setTimeout(refresh, 2000);
    };
    const start = async () => {
      try {
        await api.call('tppeak.update', 'check');
        message.textContent = '';
        data.running = true;
        draw();
        clearTimeout(timer);
        timer = setTimeout(refresh, 2000);
      } catch (e) { message.textContent = e.code === 'busy' ? t('update.busy') : errorText(e); }
    };
    const freq = h('select', {}, ['daily', 'weekly'].map((f) => h('option', { value: f, selected: f === data.freq }, t(`update.freq_${f}`))));
    const day = h('select', {}, [1, 2, 3, 4, 5, 6, 7].map((d) => h('option', { value: d, selected: d === data.day }, t(`windows.day${d}`))));
    const hour = h('select', {}, Array.from({ length: 24 }, (_, i) => h('option', { value: i, selected: i === data.hour }, t('update.hour_value', { h: String(i).padStart(2, '0') }))));
    const dayRow = h('label', {}, t('update.weekday'), day);
    const detail = h('div', {},
      h('label', {}, t('update.freq'), freq), dayRow, h('label', {}, t('update.hour'), hour), h('p', { class: 'hint' }, t('update.schedule_note')));
    const showDetail = () => { detail.hidden = !auto.checked; dayRow.hidden = freq.value !== 'weekly'; };
    const save = async () => {
      showDetail();
      try {
        await api.call('tppeak.update', 'set', { auto: auto.checked, freq: freq.value, day: Number(day.value), hour: Number(hour.value) });
        message.textContent = t('update.saved');
      } catch (e) { message.textContent = errorText(e); }
    };
    for (const control of [auto, freq, day, hour]) control.addEventListener('change', save);
    showDetail();

    root.append(h('section', { class: 'tile' }, h('p', {}, t('update.intro')), result, check, message),
      h('section', { class: 'tile' },
        h('label', { class: 'choice' }, auto, h('span', {}, t('update.auto'))), detail,
        h('p', { class: 'hint' }, t('update.privacy', { source: data.source })),
        h('p', { class: 'hint' }, t('update.no_install'))));
    draw();
    if (data.running) timer = setTimeout(refresh, 2000);
  },
};
