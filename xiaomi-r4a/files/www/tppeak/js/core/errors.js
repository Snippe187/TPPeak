import { t } from './i18n.js';
const KNOWN = ['auth', 'network', 'backend', 'invalid', 'configured', 'router_only'];
export const errorText = (e) => t(`core.err_${KNOWN.includes(e?.code) ? e.code : 'backend'}`);
