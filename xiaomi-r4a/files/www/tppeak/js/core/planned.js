// Baustein für noch nicht umgesetzte Module: Beschreibung, geplante Punkte, Pakete.
import { h } from './dom.js';
import { t } from './i18n.js';

export function plannedModule({ id, req, group, packages = [], de, en }) {
  const strings = (s) => ({
    title: s.title, desc: s.desc,
    ...Object.fromEntries(s.features.map((f, i) => [`f${i}`, f])),
  });
  return {
    id, req, group, status: 'planned', packages,
    strings: { de: strings(de), en: strings(en) },
    render(root) {
      root.append(h('section', { class: 'tile' },
        h('p', {}, t(`${id}.desc`)),
        h('p', { class: 'hint' }, t('core.planned_intro')),
        h('h3', { class: 'section-title' }, t('core.planned_features')),
        h('ul', {}, de.features.map((_, i) => h('li', {}, t(`${id}.f${i}`)))),
        packages.length > 0 && [
          h('h3', { class: 'section-title' }, t('core.planned_packages')),
          h('p', { class: 'hint' }, packages.join(', ')),
        ],
      ));
    },
  };
}
