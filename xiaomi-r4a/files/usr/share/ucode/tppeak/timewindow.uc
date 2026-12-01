// Zeitfenster, gemeinsam nutzbar (WLAN-Bänder, später Kindersicherung).
// Schreibweise: "<Tage> HH:MM-HH:MM", Tage 1 (Montag) bis 7, aufsteigend, z. B. "12345 23:00-06:00".
// Liegt das Ende vor dem Anfang, reicht das Fenster in den Folgetag; die Tage nennen den Beginn.

export function parse(text) {
	if (type(text) != 'string')
		return null;
	let m = match(text, /^([1-7]{1,7}) ([01][0-9]|2[0-3]):([0-5][0-9])-([01][0-9]|2[0-3]):([0-5][0-9])$/);
	if (!m)
		return null;
	let days = [], previous = 0;
	for (let i = 0; i < length(m[1]); i++) {
		let day = +substr(m[1], i, 1);
		if (day <= previous)
			return null;
		previous = day;
		push(days, day);
	}
	// +'08' wäre in manchen Sprachen eine Oktalzahl, daher int() mit Basis 10
	let from = int(m[2], 10) * 60 + int(m[3], 10), to = int(m[4], 10) * 60 + int(m[5], 10);
	return from == to ? null : { days, from, to };
};

// day: 1..7, minute: Minuten seit Mitternacht
export function active(windows, day, minute) {
	let yesterday = day == 1 ? 7 : day - 1;
	for (let text in windows) {
		let w = parse(text);
		if (!w)
			continue;
		if (w.from < w.to) {
			if (day in w.days && minute >= w.from && minute < w.to)
				return true;
		}
		else if ((day in w.days && minute >= w.from) || (yesterday in w.days && minute < w.to)) {
			return true;
		}
	}
	return false;
};
