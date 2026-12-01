// Anforderung 16: Sicherung von Hand (auch verschlüsselt), Netzwerkziel (SMB) und wöchentlich.
import { h } from '../../core/dom.js';
import { t, getLang } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { readBackupFile } from '../../core/backupfile.js';

const HOST = /^[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/;
const SHARE = /^[A-Za-z0-9][A-Za-z0-9._$-]{0,79}$/;
const DIR = /^([A-Za-z0-9][A-Za-z0-9._-]{0,63})?$/;
const USER = /^[A-Za-z0-9][A-Za-z0-9._@-]{0,63}$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;
const validPassword = (p) => p.length >= 8 && p.length <= 128 && !CONTROL.test(p);

export default {
  id: 'backup', req: 16, group: 'tools', status: 'basic',
  strings: {
    de: {
      title: 'Sicherung', download_title: 'Sicherung herunterladen', download: 'Herunterladen',
      secret: 'Ohne Passwort ist die Datei NICHT verschlüsselt und enthält WLAN- und gegebenenfalls andere Schlüssel. Wie ein Passwort behandeln, nie weitergeben oder in ein Repo legen.',
      content: 'Enthalten: System, Netzwerk, WLAN, DHCP, Firewall und TPPeak-Einstellungen. Nicht enthalten: Admin-Passwort, Zugangsdaten für das Netzwerkziel. Kein Ersatz für die Sicherung der Original-Partitionen.',
      encrypt_file: 'Mit Passwort verschlüsseln', file_password: 'Passwort für die Datei (8–128 Zeichen)',
      encrypt_hint: 'AES-256, der Schlüssel entsteht aus dem Passwort. Ohne das Passwort lässt sich die Sicherung NICHT wiederherstellen. Es wird nirgends gespeichert.',
      err_file_password: 'Das Passwort braucht 8 bis 128 Zeichen ohne Steuerzeichen.',
      downloaded: 'Sicherung erstellt.', restore_title: 'Sicherung einspielen', file: 'Sicherungsdatei',
      restore: 'Einspielen und neu starten', bad_file: 'Das ist keine gültige TPPeak-Sicherung für dieses Gerät.',
      restore_password: 'Passwort der Sicherung', encrypted_file: 'Diese Sicherung ist verschlüsselt.',
      confirm: 'Sicherung vom {date} (Betriebsart: {mode}) einspielen? Die aktuellen Einstellungen werden ersetzt, die Adresse des Geräts kann sich ändern. Nur eigene Sicherungen verwenden.',
      confirm_encrypted: 'Verschlüsselte Sicherung einspielen? Die aktuellen Einstellungen werden ersetzt, die Adresse des Geräts kann sich ändern. Nur eigene Sicherungen verwenden.',
      restored: 'Eingespielt. Das Gerät startet neu. Das Admin-Passwort bleibt unverändert.',
      rejected: 'Abgelehnt: Die Datei ist ungültig, oder ein WLAN-Passwort darin gleicht dem Admin-Passwort.',
      wrong_password: 'Das Passwort der Sicherung stimmt nicht, oder die Datei ist beschädigt.',
      target_title: 'Netzwerkziel (SMB) und wöchentliche Sicherung',
      target_intro: 'Legt Sicherungen auf einer Freigabe im Heimnetz ab, zum Beispiel auf einem NAS. Wöchentlich: sonntags um 03:15 Uhr (Zeit des Geräts, sobald die Uhr per Internet stimmt).',
      no_openssl: 'Das Image enthält kein openssl: Verschlüsseln ist nicht möglich.', no_cifs: 'Das Image enthält keine SMB-Unterstützung (cifsmount): Das Netzwerkziel ist nicht nutzbar.',
      host: 'Server (Name oder IPv4-Adresse)', share: 'Freigabe', dir: 'Unterordner (leer = oberste Ebene)', user: 'Benutzer', smb_password: 'Passwort der Freigabe',
      keep_stored: 'leer lassen = gespeichertes behalten', vers: 'SMB-Version', keep: 'Alte Sicherungen aufbewahren (0 = nie löschen)',
      keep_hint: 'Gelöscht werden nur Dateien, die dieses Gerät selbst angelegt hat (Name tppeak-backup-…json), und nur in dem gewählten Ordner.',
      encrypt_target: 'Sicherungen auf dem Ziel verschlüsseln', key: 'Passwort für die verschlüsselten Sicherungen (8–128 Zeichen)',
      weekly: 'Jede Woche automatisch sichern', save: 'Speichern', run: 'Jetzt sichern', clear: 'Netzwerkziel entfernen',
      secrets_note: 'Die Zugangsdaten und das Passwort liegen in zwei Dateien nur für root auf dem Gerät, nicht in der Sicherung. Nach dem Einspielen einer Sicherung oder dem Neuflashen müssen sie neu eingegeben werden. Ein verschlüsseltes Ziel schützt die Dateien auf dem NAS, nicht vor jemandem mit Zugriff auf dieses Gerät.',
      saved: 'Gespeichert.', started: 'Sicherung gestartet …', running: 'Die Sicherung läuft …', busy: 'Es läuft bereits eine Sicherung.',
      never: 'Noch keine Sicherung auf das Netzwerkziel.', last_ok: 'Letzte Sicherung: {date}, Datei {file}.',
      last_failed: 'Letzte Sicherung fehlgeschlagen ({date}): {reason}',
      err_not_configured: 'Das Ziel ist nicht vollständig eingerichtet.', err_create: 'Die Sicherung konnte nicht erstellt werden (zu groß?).',
      err_encrypt: 'Das Verschlüsseln ist fehlgeschlagen.', err_mount: 'Die Freigabe konnte nicht verbunden werden. Server, Freigabe, Zugangsdaten und SMB-Version prüfen.',
      err_write: 'Auf der Freigabe konnte nicht geschrieben werden.',
      err_host: 'Server: Name oder IPv4-Adresse.', err_share: 'Freigabe: Buchstaben, Ziffern, Punkt, Strich, Unterstrich.', err_dir: 'Unterordner: eine Ebene, keine Sonderzeichen.',
      err_user: 'Benutzer: Buchstaben, Ziffern, Punkt, Strich, Unterstrich, @.', err_smb_password: 'Bitte das Passwort der Freigabe eingeben.',
      err_key: 'Bitte ein Passwort für die verschlüsselten Sicherungen eingeben (8–128 Zeichen).', err_keep: 'Anzahl: 0 bis {max}.',
      confirm_clear: 'Netzwerkziel und die gespeicherten Passwörter von diesem Gerät entfernen? Bereits abgelegte Sicherungen bleiben auf der Freigabe.',
    },
    en: {
      title: 'Backup', download_title: 'Download backup', download: 'Download',
      secret: 'Without a password the file is NOT encrypted and contains Wi-Fi and possibly other keys. Treat it like a password, never share it or put it in a repository.',
      content: 'Included: system, network, Wi-Fi, DHCP, firewall and TPPeak settings. Not included: admin password, credentials for the network target. Not a substitute for backing up the original partitions.',
      encrypt_file: 'Encrypt with a password', file_password: 'Password for the file (8–128 characters)',
      encrypt_hint: 'AES-256, the key is derived from the password. Without the password the backup can NOT be restored. It is not stored anywhere.',
      err_file_password: 'The password needs 8 to 128 characters without control characters.',
      downloaded: 'Backup created.', restore_title: 'Restore backup', file: 'Backup file',
      restore: 'Restore and reboot', bad_file: 'This is not a valid TPPeak backup for this device.',
      restore_password: 'Backup password', encrypted_file: 'This backup is encrypted.',
      confirm: 'Restore backup from {date} (mode: {mode})? Current settings are replaced and the device address may change. Only use your own backups.',
      confirm_encrypted: 'Restore the encrypted backup? Current settings are replaced and the device address may change. Only use your own backups.',
      restored: 'Restored. The device is rebooting. The admin password is unchanged.',
      rejected: 'Rejected: the file is invalid, or a Wi-Fi password in it equals the admin password.',
      wrong_password: 'The backup password is wrong, or the file is damaged.',
      target_title: 'Network target (SMB) and weekly backup',
      target_intro: 'Stores backups on a share in your home network, for example a NAS. Weekly: Sundays at 03:15 (device time, once the clock is correct via internet).',
      no_openssl: 'The image contains no openssl: encryption is not possible.', no_cifs: 'The image has no SMB support (cifsmount): the network target is not usable.',
      host: 'Server (name or IPv4 address)', share: 'Share', dir: 'Subfolder (empty = top level)', user: 'User', smb_password: 'Share password',
      keep_stored: 'leave empty = keep stored one', vers: 'SMB version', keep: 'Keep old backups (0 = never delete)',
      keep_hint: 'Only files this device created itself (name tppeak-backup-…json) are deleted, and only in the chosen folder.',
      encrypt_target: 'Encrypt backups on the target', key: 'Password for the encrypted backups (8–128 characters)',
      weekly: 'Back up automatically every week', save: 'Save', run: 'Back up now', clear: 'Remove network target',
      secrets_note: 'The credentials and the password are stored in two files readable by root only on the device, not in the backup. After restoring a backup or re-flashing they must be entered again. An encrypted target protects the files on the NAS, not against someone with access to this device.',
      saved: 'Saved.', started: 'Backup started …', running: 'The backup is running …', busy: 'A backup is already running.',
      never: 'No backup to the network target yet.', last_ok: 'Last backup: {date}, file {file}.',
      last_failed: 'Last backup failed ({date}): {reason}',
      err_not_configured: 'The target is not completely set up.', err_create: 'The backup could not be created (too large?).',
      err_encrypt: 'Encryption failed.', err_mount: 'The share could not be connected. Check server, share, credentials and SMB version.',
      err_write: 'Could not write to the share.',
      err_host: 'Server: name or IPv4 address.', err_share: 'Share: letters, digits, dot, dash, underscore.', err_dir: 'Subfolder: one level, no special characters.',
      err_user: 'User: letters, digits, dot, dash, underscore, @.', err_smb_password: 'Please enter the share password.',
      err_key: 'Please enter a password for the encrypted backups (8–128 characters).', err_keep: 'Number: 0 to {max}.',
      confirm_clear: 'Remove the network target and the stored passwords from this device? Backups already stored on the share remain.',
    },
  },
  async render(root, { api, info }) {
    const locale = getLang();
    const message = h('p', { role: 'status' });

    // --- Herunterladen
    const encryptFile = h('input', { type: 'checkbox' });
    const filePassword = h('input', { type: 'password', autocomplete: 'new-password', maxLength: 128 });
    const passwordRow = h('label', { hidden: true }, t('backup.file_password'), filePassword);
    encryptFile.addEventListener('change', () => { passwordRow.hidden = !encryptFile.checked; });
    const download = async () => {
      message.textContent = '';
      const password = encryptFile.checked ? filePassword.value : '';
      if (encryptFile.checked && !validPassword(password)) { message.textContent = t('backup.err_file_password'); return; }
      try {
        const { content, encrypted } = await api.call('tppeak.backup', 'create', { password });
        const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
        const date = new Date().toISOString().slice(0, 10);
        h('a', { href: url, download: `tppeak-backup-${date}${encrypted ? '.enc' : ''}.json` }).click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        filePassword.value = '';
        message.textContent = t('backup.downloaded');
      } catch (e) { message.textContent = errorText(e); }
    };

    // --- Einspielen
    const file = h('input', { type: 'file', accept: '.json,application/json' });
    const restorePassword = h('input', { type: 'password', autocomplete: 'off', maxLength: 128 });
    const restoreRow = h('label', { hidden: true }, t('backup.restore_password'), restorePassword);
    let picked = null;
    file.addEventListener('change', async () => {
      picked = await readBackupFile(file.files[0]);
      restoreRow.hidden = !picked?.encrypted;
      message.textContent = picked ? (picked.encrypted ? t('backup.encrypted_file') : '') : t('backup.bad_file');
    });
    const restore = async () => {
      if (!picked) { message.textContent = t('backup.bad_file'); return; }
      const question = picked.encrypted ? t('backup.confirm_encrypted')
        : t('backup.confirm', { date: picked.created ? new Date(picked.created * 1000).toLocaleString(locale) : '?', mode: t(`system.mode_${picked.mode}`) });
      if (!confirm(question)) return;
      try {
        await api.call('tppeak.backup', 'restore', { content: picked.text, admin_password: '', file_password: restorePassword.value });
        if (picked.mode) info.mode = picked.mode;
        message.textContent = t('backup.restored');
      } catch (e) {
        message.textContent = e.code === 'password' ? t('backup.wrong_password') : e.code === 'invalid' ? t('backup.rejected') : errorText(e);
      }
    };

    // --- Netzwerkziel
    let data = await api.call('tppeak.backup', 'get');
    let timer = null;
    const text = (value, max, extra = {}) => h('input', { value, maxLength: max, autocomplete: 'off', spellcheck: false, ...extra });
    const host = text(data.host, 253), share = text(data.share, 80), dir = text(data.dir, 64), user = text(data.user, 64);
    const smbPassword = h('input', { type: 'password', autocomplete: 'new-password', maxLength: 128 });
    const vers = h('select', {}, data.versions.map((v) => h('option', { value: v, selected: v === data.vers }, v)));
    const keep = h('input', { type: 'number', min: 0, max: data.max_keep, value: data.keep });
    const encryptTarget = h('input', { type: 'checkbox', checked: data.encrypt, disabled: !data.openssl });
    const key = h('input', { type: 'password', autocomplete: 'new-password', maxLength: 128 });
    const weekly = h('input', { type: 'checkbox', checked: data.weekly });
    const statusLine = h('p');
    const runButton = h('button', { type: 'button', onclick: () => run() }, t('backup.run'));
    const clearButton = h('button', { type: 'button', onclick: () => clear() }, t('backup.clear'));

    const drawStatus = () => {
      const s = data.status ?? {};
      const when = s.time ? new Date(s.time * 1000).toLocaleString(locale) : '';
      statusLine.replaceChildren(
        data.running ? t('backup.running')
          : !s.time ? t('backup.never')
            : s.error ? t('backup.last_failed', { date: when, reason: t(`backup.err_${s.error}`) })
              : t('backup.last_ok', { date: when, file: s.file }));
      runButton.disabled = data.running || !data.cifs;
      key.placeholder = data.has_key ? t('backup.keep_stored') : '';
      smbPassword.placeholder = data.has_smb_password ? t('backup.keep_stored') : '';
    };
    const refresh = async () => {
      timer = null;
      try { data = await api.call('tppeak.backup', 'get'); drawStatus(); } catch { /* beim nächsten Mal wieder */ }
      if (data.running && root.isConnected) timer = setTimeout(refresh, 3000);
    };

    const payload = () => ({
      weekly: weekly.checked, host: host.value.trim(), share: share.value.trim(), dir: dir.value.trim(), user: user.value.trim(),
      vers: vers.value, keep: Number(keep.value), encrypt: encryptTarget.checked, smb_password: smbPassword.value, key: key.value,
    });
    const problem = (p) => {
      if (!HOST.test(p.host) || /\.\./.test(p.host)) return 'backup.err_host';
      if (!SHARE.test(p.share)) return 'backup.err_share';
      if (!DIR.test(p.dir)) return 'backup.err_dir';
      if (!USER.test(p.user)) return 'backup.err_user';
      if (!Number.isInteger(p.keep) || p.keep < 0 || p.keep > data.max_keep) return 'backup.err_keep';
      if (!p.smb_password && !data.has_smb_password) return 'backup.err_smb_password';
      if (p.smb_password && (p.smb_password.length > 128 || CONTROL.test(p.smb_password))) return 'backup.err_smb_password';
      if (p.encrypt && !p.key && !data.has_key) return 'backup.err_key';
      if (p.key && !validPassword(p.key)) return 'backup.err_key';
      return null;
    };
    const save = async () => {
      const p = payload();
      const bad = problem(p);
      if (bad) { message.textContent = t(bad, { max: data.max_keep }); return; }
      try {
        await api.call('tppeak.backup', 'set', p);
        smbPassword.value = key.value = '';
        message.textContent = t('backup.saved');
        await refresh();
      } catch (e) { message.textContent = errorText(e); }
    };
    const run = async () => {
      try {
        const res = await api.call('tppeak.backup', 'run');
        message.textContent = res.error === 'busy' ? t('backup.busy') : t('backup.started');
        data.running = true;
        drawStatus();
        clearTimeout(timer);
        timer = setTimeout(refresh, 3000);
      } catch (e) { message.textContent = errorText(e); }
    };
    const clear = async () => {
      if (!confirm(t('backup.confirm_clear'))) return;
      try {
        await api.call('tppeak.backup', 'set', { weekly: false, host: '', share: '', dir: '', user: '', vers: '3.0', keep: data.keep, encrypt: false, smb_password: '', key: '' });
        [host, share, dir, user].forEach((i) => { i.value = ''; });
        weekly.checked = encryptTarget.checked = false;
        message.textContent = t('backup.saved');
        await refresh();
      } catch (e) { message.textContent = errorText(e); }
    };

    root.append(message,
      h('section', { class: 'tile' }, h('h2', {}, t('backup.download_title')),
        h('p', { class: 'hint' }, t('backup.content')),
        h('label', { class: 'choice' }, encryptFile, h('span', {}, t('backup.encrypt_file'))), passwordRow,
        h('p', { class: 'hint' }, t('backup.encrypt_hint')),
        h('p', { class: 'tile warn' }, t('backup.secret')),
        h('button', { class: 'primary', onclick: download }, t('backup.download'))),
      h('section', { class: 'tile' }, h('h2', {}, t('backup.restore_title')),
        h('label', {}, t('backup.file'), file), restoreRow,
        h('button', { onclick: restore }, t('backup.restore'))),
      h('section', { class: 'tile' }, h('h2', {}, t('backup.target_title')),
        h('p', { class: 'hint' }, t('backup.target_intro')),
        !data.cifs ? h('p', { class: 'tile warn', role: 'alert' }, t('backup.no_cifs')) : '',
        !data.openssl ? h('p', { class: 'tile warn', role: 'alert' }, t('backup.no_openssl')) : '',
        h('div', { class: 'grid' },
          h('label', {}, t('backup.host'), host), h('label', {}, t('backup.share'), share), h('label', {}, t('backup.dir'), dir),
          h('label', {}, t('backup.user'), user), h('label', {}, t('backup.smb_password'), smbPassword), h('label', {}, t('backup.vers'), vers),
          h('label', {}, t('backup.keep'), keep)),
        h('p', { class: 'hint' }, t('backup.keep_hint')),
        h('label', { class: 'choice' }, encryptTarget, h('span', {}, t('backup.encrypt_target'))),
        h('label', {}, t('backup.key'), key),
        h('label', { class: 'choice' }, weekly, h('span', {}, t('backup.weekly'))),
        h('p', { class: 'hint' }, t('backup.secrets_note')),
        h('div', { class: 'row' }, h('button', { class: 'primary', type: 'button', onclick: save }, t('backup.save')), runButton, clearButton),
        statusLine));
    drawStatus();
    if (data.running) timer = setTimeout(refresh, 3000);
  },
};
