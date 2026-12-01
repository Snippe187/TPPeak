// Spiegelt die Prüfungen im Backend (usr/share/ucode/tppeak/validate.uc). Das Backend entscheidet.
const bytes = (s) => new TextEncoder().encode(s).length;
const noControl = (s) => !/[\u0000-\u001f\u007f]/.test(s);

export const validSsid = (s) => noControl(s) && bytes(s) >= 1 && bytes(s) <= 32;
export const validWifiKey = (s) => /^[\x20-\x7e]{8,63}$/.test(s);
export const validAdminPassword = (s) => noControl(s) && s.length >= 10 && s.length <= 128;
export const validHostname = (s) => /^[A-Za-z0-9]([A-Za-z0-9-]{0,30}[A-Za-z0-9])?$/.test(s);

/** Gibt den i18n-Schlüssel des ersten Fehlers zurück oder null. */
export function checkSetup(c) {
  if (!['router', 'ap'].includes(c.mode)) return 'setup.err_mode';
  if (!validHostname(c.hostname)) return 'setup.err_hostname';
  if (!/^[A-Z]{2}$/.test(c.country)) return 'setup.err_country';
  if (!validSsid(c.ssid)) return 'setup.err_ssid';
  if (!validWifiKey(c.wifi_key)) return 'setup.err_wifi_key';
  if (!validAdminPassword(c.admin_password)) return 'setup.err_admin';
  if (c.admin_password === c.wifi_key) return 'setup.err_same';
  return null;
}
