// Wählbare Funkkanäle: nur solche, die in allen Ländern der Länderliste erlaubt sind. Keine DFS-Kanäle (Radarerkennung,
// Pausen) und keine Kanäle, die nur in manchen Ländern gelten. "auto" überlässt die Wahl dem Gerät.
export const CHANNELS = {
	'2g': [ '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11' ],
	'5g': [ '36', '40', '44', '48' ]
};
