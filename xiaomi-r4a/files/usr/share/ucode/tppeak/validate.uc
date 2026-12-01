// Eingabeprüfung. Alles aus dem Browser gilt als nicht vertrauenswürdig.
function text(v, min, max) {
	// \x00 ist in ucode-Mustern ungültig, daher [:cntrl:]. Das Nullbyte kann den Mustervergleich
	// beenden und wird deshalb getrennt geprüft.
	return type(v) == 'string' && length(v) >= min && length(v) <= max &&
	       index(v, chr(0)) == -1 && !match(v, /[[:cntrl:]]/);
}

export function ssid(v) { return text(v, 1, 32); };
export function wifi_key(v) { return text(v, 8, 63) && !!match(v, /^[ -~]+$/); };
export function admin_password(v) { return text(v, 10, 128); };
export function hostname(v) { return text(v, 1, 32) && !!match(v, /^[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?$/); };
export function country(v) { return text(v, 2, 2) && !!match(v, /^[A-Z][A-Z]$/); };
export function mode(v) { return v == 'router' || v == 'ap'; };
export function mac(v) { return text(v, 17, 17) && !!match(v, /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/); };
export function alias(v) { return text(v, 0, 48); };
export function category(v) { return v in [ 'none', 'computer', 'phone', 'tv', 'console', 'iot', 'network', 'other' ]; };
export function policy(v) { return v in [ 'none', 'allow', 'block' ]; };

// IPv4 als Zahl (0 bis 4294967295) oder null. Keine führenden Nullen, keine Leerzeichen.
export function ipv4(v) {
	if (type(v) != 'string' || length(v) > 15)
		return null;
	let m = match(v, /^([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$/);
	if (!m)
		return null;
	let result = 0;
	for (let i = 1; i <= 4; i++) {
		if (length(m[i]) > 1 && substr(m[i], 0, 1) == '0')
			return null;
		let part = int(m[i], 10);
		if (part > 255)
			return null;
		result = result * 256 + part;
	}
	return result;
};

// Gerätename im DHCP-Eintrag: leer oder ein gültiger Hostname
export function lease_name(v) { return v == '' || hostname(v); };
