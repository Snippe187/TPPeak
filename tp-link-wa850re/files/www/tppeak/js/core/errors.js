import { t } from './i18n.js';
const KNOWN = ['auth', 'network', 'backend', 'invalid', 'configured', 'router_only', 'allow_empty', 'last_allowed', 'ip_taken', 'ip_outside', 'ip_reserved', 'not_installed', 'mac_taken', 'subnet_clash', 'no_interface', 'scan_failed'];
export const errorText = (e) => t(`core.err_${KNOWN.includes(e?.code) ? e.code : 'backend'}`);
