// Anforderung 16: manuelle Sicherung. Wöchentlich, SMB-Ziel und Verschlüsselung folgen.
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { errorText } from '../../core/errors.js';
import { readBackupFile } from '../../core/backupfile.js';

export default {
  id: 'backup', req: 16, group: 'tools', status: 'basic',
  strings: {
    de: {
      title: 'Sicherung', download_title: 'Sicherung herunterladen', download: 'Herunterladen',
      secret: 'Die Datei ist NICHT verschlüsselt und enthält WLAN- und gegebenenfalls andere Schlüssel. Wie ein Passwort behandeln, nie weitergeben oder in ein Repo legen.',
      content: 'Enthalten: System, Netzwerk, WLAN, DHCP, Firewall und TPPeak-Einstellungen. Nicht enthalten: Admin-Passwort. Kein Ersatz für die Sicherung der Original-Partitionen.',
      downloaded: 'Sicherung erstellt.', restore_title: 'Sicherung einspielen', file: 'Sicherungsdatei',
      restore: 'Einspielen und neu starten', bad_file: 'Das ist keine gültige TPPeak-Sicherung für dieses Gerät.',
      confirm: 'Sicherung vom {date} (Betriebsart: {mode}) einspielen? Die aktuellen Einstellungen werden ersetzt, die Adresse des Geräts kann sich ändern. Nur eigene Sicherungen verwenden.',
      restored: 'Eingespielt. Das Gerät startet neu. Das Admin-Passwort bleibt unverändert.',
      rejected: 'Abgelehnt: Die Datei ist ungültig, oder ein WLAN-Passwort darin gleicht dem Admin-Passwort.',
      later: 'Wöchentliche Sicherung, Netzwerkziel (SMB) und Verschlüsselung folgen.',
    },
    en: {
      title: 'Backup', download_title: 'Download backup', download: 'Download',
      secret: 'The file is NOT encrypted and contains Wi-Fi and possibly other keys. Treat it like a password, never share it or put it in a repository.',
      content: 'Included: system, network, Wi-Fi, DHCP, firewall and TPPeak settings. Not included: admin password. Not a substitute for backing up the original partitions.',
      downloaded: 'Backup created.', restore_title: 'Restore backup', file: 'Backup file',
      restore: 'Restore and reboot', bad_file: 'This is not a valid TPPeak backup for this device.',
      confirm: 'Restore backup from {date} (mode: {mode})? Current settings are replaced and the device address may change. Only use your own backups.',
      restored: 'Restored. The device is rebooting. The admin password is unchanged.',
      rejected: 'Rejected: the file is invalid, or a Wi-Fi password in it equals the admin password.',
      later: 'Weekly backup, network target (SMB) and encryption to follow.',
    },
  },
  render(root, { api, info }) {
    const message = h('p', { role: 'status' });

    const download = async () => {
      try {
        const { content } = await api.call('tppeak.backup', 'create');
        const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
        const date = new Date().toISOString().slice(0, 10);
        h('a', { href: url, download: `tppeak-backup-${date}.json` }).click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        message.textContent = t('backup.downloaded');
      } catch (e) { message.textContent = errorText(e); }
    };

    const file = h('input', { type: 'file', accept: '.json,application/json' });
    const restore = async () => {
      const backup = await readBackupFile(file.files[0]);
      if (!backup) { message.textContent = t('backup.bad_file'); return; }
      const date = backup.created ? new Date(backup.created * 1000).toLocaleString() : '?';
      if (!confirm(t('backup.confirm', { date, mode: t(`system.mode_${backup.mode}`) }))) return;
      try {
        await api.call('tppeak.backup', 'restore', { content: backup.text, admin_password: '' });
        info.mode = backup.mode;
        message.textContent = t('backup.restored');
      } catch (e) { message.textContent = e.code === 'invalid' ? t('backup.rejected') : errorText(e); }
    };

    root.append(message,
      h('section', { class: 'tile' }, h('h2', {}, t('backup.download_title')),
        h('p', { class: 'hint' }, t('backup.content')),
        h('p', { class: 'tile warn' }, t('backup.secret')),
        h('button', { class: 'primary', onclick: download }, t('backup.download'))),
      h('section', { class: 'tile' }, h('h2', {}, t('backup.restore_title')),
        h('label', {}, t('backup.file'), file),
        h('button', { onclick: restore }, t('backup.restore'))),
      h('p', { class: 'hint' }, t('backup.later')));
  },
};
