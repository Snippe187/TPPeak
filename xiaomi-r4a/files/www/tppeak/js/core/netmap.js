// Reine Layout-Logik der Netzwerkkarte (ohne DOM, testbar).
export const GROUP_ORDER = ['lan', '2g', '5g', 'guest'];

/** Verbindungsart eines Geräts. Ohne Funkangabe gilt: per Kabel. */
export function groupOf(device) {
  if (device.guest) return 'guest';
  return device.link === '2g' || device.link === '5g' ? device.link : 'lan';
}

/** Gruppiert Geräte; leere Gruppen entfallen. Innerhalb: online zuerst, dann nach Name. */
export function groupDevices(devices, label, showOffline = false) {
  return GROUP_ORDER
    .map((key) => ({
      key,
      devices: devices
        .filter((d) => groupOf(d) === key && (showOffline || d.online))
        .sort((a, b) => Number(b.online) - Number(a.online) || label(a).localeCompare(label(b))),
    }))
    .filter((g) => g.devices.length > 0);
}

export const NODE = { groupWidth: 124, groupHeight: 34, pillHeight: 36, pillGap: 10, topGap: 56 };

/**
 * Koordinaten für die Karte. width: verfügbare Breite in Pixeln.
 * Ergebnis: { width, height, uplink, center, groups: [{ key, x, y, devices: [{ device, x, y, width }], hidden }] }
 */
export function layout(groups, width, maxPerGroup = 8) {
  const columns = Math.max(1, Math.min(groups.length, width >= 640 ? 4 : 2));
  const columnWidth = width / columns;
  const pillWidth = Math.min(columnWidth - 16, 200);
  const uplink = { x: width / 2, y: 34 };
  const center = { x: width / 2, y: 118 };

  const placed = [];
  let rowTop = 200;
  for (let start = 0; start < groups.length; start += columns) {
    const row = groups.slice(start, start + columns);
    let rowHeight = 0;
    row.forEach((group, i) => {
      const shown = group.devices.slice(0, maxPerGroup);
      const x = (i + 0.5) * columnWidth + (columns > row.length ? ((columns - row.length) * columnWidth) / 2 : 0);
      const devices = shown.map((device, n) => ({
        device,
        x,
        y: rowTop + NODE.topGap + n * (NODE.pillHeight + NODE.pillGap),
        width: pillWidth,
      }));
      const hidden = group.devices.length - shown.length;
      const height = NODE.topGap + shown.length * (NODE.pillHeight + NODE.pillGap) + (hidden ? 24 : 0);
      rowHeight = Math.max(rowHeight, height);
      placed.push({ key: group.key, x, y: rowTop, devices, hidden });
    });
    rowTop += rowHeight + 24;
  }
  return { width, height: Math.max(rowTop, 240), uplink, center, groups: placed };
}
