// Vorprüfung einer Sicherungsdatei im Browser. Das Backend prüft vollständig und entscheidet.
export const MAX_BACKUP_SIZE = 48000;

/** Gibt { mode, created, version } zurück oder null. */
export function inspectBackup(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_BACKUP_SIZE) return null;
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  if (data?.format !== 'tppeak-backup' || data.schema !== 1 || data.device !== 'xiaomi-r4a') return null;
  if (!['router', 'ap'].includes(data.mode) || typeof data.files !== 'object') return null;
  return { mode: data.mode, created: Number(data.created) || 0, version: String(data.version ?? '') };
}

export async function readBackupFile(file) {
  if (!file || file.size > MAX_BACKUP_SIZE) return null;
  const text = await file.text();
  const info = inspectBackup(text);
  return info && { text, ...info };
}
