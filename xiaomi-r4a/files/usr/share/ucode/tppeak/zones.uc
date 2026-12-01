// Feste Auswahl an Zeitzonen: so gelangt keine freie Zeichenkette in die Zeitzonen-Einstellung.
// Muss zur Liste in js/core/zones.js passen (ein Test vergleicht beide).
export const ZONES = {
	'Europe/Berlin': 'CET-1CEST,M3.5.0,M10.5.0/3',
	'Europe/London': 'GMT0BST,M3.5.0/1,M10.5.0',
	'Europe/Athens': 'EET-2EEST,M3.5.0/3,M10.5.0/4',
	'UTC': 'UTC0'
};
