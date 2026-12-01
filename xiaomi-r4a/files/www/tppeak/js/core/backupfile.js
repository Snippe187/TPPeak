// Vorprüfung einer Sicherungsdatei im Browser. Das Backend prüft vollständig und entscheidet.
export const MAX_BACKUP_SIZE = 48000;
// Verschlüsselt (Base64) wird die Datei größer; die Grenze von uhttpd liegt bei 64 KiB je Anfrage.
export const MAX_ENCRYPTED_SIZE = 65000;

/** Gibt { mode, created, version, encrypted } zurück oder null. Bei verschlüsselten Dateien sind mode und created unbekannt. */
export function inspectBackup(text) {
  if (typeof text !== 'string') return null;
  const size = new TextEncoder().encode(text).length;
  if (size > MAX_ENCRYPTED_SIZE) return null;
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  if (data?.format === 'tppeak-backup-encrypted') {
    return data.schema === 1 && typeof data.data === 'string' && data.data.length > 0 ? { mode: null, created: 0, version: '', encrypted: true } : null;
  }
  if (size > MAX_BACKUP_SIZE) return null;
  if (data?.format !== 'tppeak-backup' || data.schema !== 1 || data.device !== 'xiaomi-r4a') return null;
  if (!['router', 'ap'].includes(data.mode) || typeof data.files !== 'object') return null;
  return { mode: data.mode, created: Number(data.created) || 0, version: String(data.version ?? ''), encrypted: false };
}

export async function readBackupFile(file) {
  if (!file || file.size > MAX_ENCRYPTED_SIZE) return null;
  const text = await file.text();
  const info = inspectBackup(text);
  return info && { text, ...info };
}
