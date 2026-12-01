// Kindersicherung: Profile mit Geräten, gesperrten Webseiten/Kategorien und Pausen nach Zeitplan.
//
// Internet-Pause: fw4-Regel lehnt alles Richtung Internet ab (nur für die Geräte des Profils).
// Webseiten: dnsmasq-full trägt die Adressen gesperrter Domains in nft-Mengen der Firewall ein; eine
// Regel lehnt Verbindungen der Geräte zu diesen Adressen ab. Das sperrt ADRESSEN, nicht Webseiten:
// Seiten mit gemeinsamen Adressen können mitgesperrt werden, und DNS-over-HTTPS oder ein eigener
// DNS-Server des Geräts umgehen die Sperre. Nur im Router-Modus.
import { popen } from 'fs';
import * as v from 'tppeak.validate';
import * as adblock from 'tppeak.adblock';
import * as timewindow from 'tppeak.timewindow';

export const MAX_PROFILES = 4;
export const MAX_MACS = 20;
export const MAX_DOMAINS = 100;
export const MAX_WINDOWS = 4;
const PREFIX = 'tppeak_kids_';
// Adressen bleiben so lange in der Menge, bis sie neu aufgelöst werden (6 Stunden)
const SET_TIMEOUT = '21600';

// Kleine Beispiellisten. Anbieter ändern ihre Domains; bei Bedarf unter "eigene Domains" ergänzen.
export const CATEGORIES = {
	social: [ 'facebook.com', 'fbcdn.net', 'instagram.com', 'cdninstagram.com', 'tiktok.com', 'tiktokcdn.com', 'snapchat.com', 'x.com', 'twitter.com', 'twimg.com', 'reddit.com', 'pinterest.com' ],
	video: [ 'youtube.com', 'youtu.be', 'googlevideo.com', 'ytimg.com', 'netflix.com', 'nflxvideo.net', 'twitch.tv', 'disneyplus.com', 'primevideo.com' ],
	games: [ 'steampowered.com', 'steamcommunity.com', 'epicgames.com', 'roblox.com', 'riotgames.com', 'ea.com', 'battle.net', 'minecraft.net' ],
	chat: [ 'discord.com', 'discord.gg', 'discordapp.com', 'telegram.org', 't.me', 'whatsapp.com', 'whatsapp.net', 'signal.org' ]
};

// Familien-DNS: Anfragen der Geräte im Profil werden dorthin umgeleitet. Adressen aus den Anleitungen der
// Anbieter (Stand 2026-12-01): developers.cloudflare.com/1.1.1.1/setup/ ("Block malware and adult content")
// und cleanbrowsing.org/filters/ ("Adult Filter"). Es wird nur die erste Adresse je Familie genutzt.
// Fällt der Anbieter aus, haben die Geräte kein DNS (kein Rückfall auf ungefiltertes DNS).
export const ADULT = {
	cloudflare: { v4: '1.1.1.3', v6: '2606:4700:4700::1113' },
	cleanbrowsing: { v4: '185.228.168.10', v6: '2a0d:2a00:1::1' }
};

export function installed() {
	// dnsmasq-full nennt "nftset" in seinen Funktionen
	let p = popen('dnsmasq --version 2>/dev/null', 'r');
	if (!p)
		return false;
	let text = p.read('all') ?? '';
	p.close();
	return !!match(text, /Compile time options:.* nftset/);
};

export function profile_ids(uci) {
	let ids = [];
	uci.foreach('tppeak', 'profile', (s) => { push(ids, s['.name']); });
	return ids;
};

export function read_profile(uci, id) {
	return {
		id, name: uci.get('tppeak', id, 'name') ?? '', enabled: uci.get('tppeak', id, 'enabled') == '1',
		macs: uci.get('tppeak', id, 'mac') ?? [], categories: uci.get('tppeak', id, 'category') ?? [],
		domains: uci.get('tppeak', id, 'domain') ?? [], pause: uci.get('tppeak', id, 'pause') ?? [],
		adult: uci.get('tppeak', id, 'adult') ?? '',
		paused: uci.get('tppeak', id, 'paused') == '1', manual: uci.get('tppeak', id, 'manual') == '1'
	};
};

export function profiles(uci) {
	return map(profile_ids(uci), (id) => read_profile(uci, id));
};

// Alle gesperrten Domains eines Profils (Kategorien plus eigene), ohne Doppelte
export function blocked_domains(profile) {
	let seen = {}, list = [];
	for (let category in profile.categories)
		for (let d in CATEGORIES[category] ?? [])
			if (!seen[d]) { seen[d] = true; push(list, d); }
	for (let d in profile.domains)
		if (!seen[d]) { seen[d] = true; push(list, d); }
	return list;
};

export function uniq(list) {
	let seen = {}, result = [];
	for (let item in list)
		if (!seen[item]) { seen[item] = true; push(result, item); }
	return result;
};

// Prüft eine Profilvorgabe aus dem Browser. Ergebnis: bereinigtes Objekt oder null.
export function check_profile(a) {
	if (type(a.name) != 'string' || !v.alias(a.name) || length(a.name) < 1 || length(a.name) > 32 || type(a.enabled) != 'bool' ||
	    type(a.macs) != 'array' || length(a.macs) > MAX_MACS || length(filter(a.macs, (m) => !v.mac(m))) ||
	    !(a.adult == null || a.adult == '' || a.adult in ADULT) ||
	    type(a.categories) != 'array' || length(filter(a.categories, (c) => !(c in CATEGORIES))) ||
	    type(a.pause) != 'array' || length(a.pause) > MAX_WINDOWS || length(filter(a.pause, (w) => !timewindow.parse(w))))
		return null;
	let domains = adblock.clean_names(a.domains);
	if (!domains || length(domains) > MAX_DOMAINS)
		return null;
	return { name: a.name, enabled: a.enabled, adult: a.adult ?? '', macs: uniq(a.macs), categories: uniq(a.categories), domains, pause: a.pause };
};

function section(uci, config, name, type, values) {
	uci.set(config, name, type);
	for (let key, value in values)
		uci.set(config, name, key, value);
}

// Baut Firewall-Mengen und -Regeln sowie die dnsmasq-Abschnitte aus den Profilen neu auf.
// Ändert nur den Cursor; speichern und neu laden macht der Aufrufer.
export function apply(uci) {
	for (let config in [ 'firewall', 'dhcp' ]) {
		let old = [];
		uci.foreach(config, null, (s) => { if (index(s['.name'], PREFIX) == 0) push(old, s['.name']); });
		for (let name in old)
			uci.delete(config, name);
	}
	if (uci.get('tppeak', 'main', 'mode') != 'router')
		return;

	let can_sites = installed();
	let n = 0;
	for (let p in profiles(uci)) {
		n++;
		if (!p.enabled || !length(p.macs))
			continue;
		let tag = `${PREFIX}p${n}`;

		if (p.paused || p.manual)
			section(uci, 'firewall', `${tag}_pause`, 'rule',
				{ name: 'TPPeak-Kids-Pause', src: 'lan', dest: 'wan', src_mac: p.macs, proto: 'all', target: 'REJECT' });

		// Erwachsenenfilter: DNS an den Familien-DNS umleiten (IPv4 und IPv6), verschlüsseltes DNS (853) sperren
		if (p.adult in ADULT) {
			for (let family in [ 'v4', 'v6' ])
				section(uci, 'firewall', `${tag}_dns${family}`, 'redirect',
					{ name: 'TPPeak-Kids-DNS-' + family, src: 'lan', src_mac: p.macs, proto: [ 'tcp', 'udp' ], src_dport: '53',
					  dest: 'wan', dest_ip: ADULT[p.adult][family], dest_port: '53', target: 'DNAT', family: family == 'v4' ? 'ipv4' : 'ipv6' });
			section(uci, 'firewall', `${tag}_dot`, 'rule',
				{ name: 'TPPeak-Kids-DoT', src: 'lan', dest: 'wan', src_mac: p.macs, proto: [ 'tcp', 'udp' ], dest_port: '853', target: 'REJECT' });
		}

		let domains = blocked_domains(p);
		if (!can_sites || !length(domains))
			continue;
		for (let family in [ '4', '6' ]) {
			let set = `${tag}_${family}`;
			section(uci, 'firewall', `${set}_set`, 'ipset',
				{ name: set, family: family == '4' ? 'ipv4' : 'ipv6', match: [ 'dest_ip' ], timeout: SET_TIMEOUT });
			section(uci, 'firewall', `${set}_rule`, 'rule',
				{ name: 'TPPeak-Kids-Sites', src: 'lan', dest: 'wan', src_mac: p.macs, proto: 'all',
				  family: family == '4' ? 'ipv4' : 'ipv6', ipset: `${set} dest`, target: 'REJECT' });
			// dnsmasq: Adressen dieser Domains (mit Unterdomains) in die Menge eintragen
			section(uci, 'dhcp', `${set}_dns`, 'ipset', { name: [ set ], domain: domains, family });
		}
	}
};

// Zeitfenster auswerten. Ergebnis: true, wenn sich der Zustand eines Profils geändert hat.
export function step(uci, day, minute) {
	let changed = false;
	for (let p in profiles(uci)) {
		let want = p.enabled && length(p.pause) > 0 && timewindow.active(p.pause, day, minute);
		if (want != p.paused) {
			uci.set('tppeak', p.id, 'paused', want ? '1' : '0');
			changed = true;
		}
	}
	return changed;
};
