/* @ds-bundle: {"format":4,"namespace":"Bramble","components":[{"name":"Button"},{"name":"Chip"},{"name":"Badge"},{"name":"Mascot"},{"name":"EmptyState"},{"name":"ProductCard"}]} */
(function () {
  var React = window.React, h = React.createElement;
  function cx() { return Array.prototype.filter.call(arguments, Boolean).join(' '); }
  function omit(o, keys) { var r = {}; for (var k in o) if (keys.indexOf(k) < 0) r[k] = o[k]; return r; }

  function Button(p) {
    var variant = p.variant || 'secondary', size = p.size || 'md';
    var rest = omit(p, ['variant', 'size', 'className', 'children', 'type']);
    return h('button', Object.assign({ type: p.type || 'button' }, rest, {
      className: cx('brm-btn', 'brm-btn-' + variant, 'brm-btn-' + size, p.className)
    }), p.children);
  }

  function Chip(p) {
    var tone = p.tone || 'neutral';
    var rest = omit(p, ['tone', 'selected', 'className', 'children', 'onToggle']);
    return h('button', Object.assign({ type: 'button' }, rest, {
      className: cx('brm-chip', 'brm-chip-' + tone, p.selected && 'is-selected', p.className),
      'aria-pressed': !!p.selected,
      onClick: function (e) { if (p.onToggle) p.onToggle(!p.selected); if (p.onClick) p.onClick(e); }
    }), p.selected ? h('span', { className: 'brm-chip-tick', 'aria-hidden': true }, '✓') : null, p.children);
  }

  function Badge(p) {
    var tone = p.tone || 'berry';
    return h('span', { className: cx('brm-badge', 'brm-badge-' + tone, p.sticker && 'brm-badge-sticker', p.className) }, p.children);
  }

  var POSES = {"run": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 350 290\" width=\"100%\" height=\"100%\" aria-hidden=\"true\"><g transform=\"translate(190 138) rotate(-8)\">\n<mask id=\"mr\" maskUnits=\"userSpaceOnUse\" x=\"-70\" y=\"-70\" width=\"140\" height=\"140\"><ellipse rx=\"60\" ry=\"57\" fill=\"#fff\"/>\n<path d=\"M-70 -26 Q0 -44 70 -40 M-70 8 Q0 -6 70 -6 M-70 42 Q0 24 70 22\" fill=\"none\" stroke=\"#000\" stroke-width=\"7\" stroke-linecap=\"round\"/></mask>\n<ellipse rx=\"60\" ry=\"57\" fill=\"currentColor\" mask=\"url(#mr)\"/></g><g transform=\"translate(186 80) rotate(-6)\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n<path d=\"M0 0 C-12 -20 -44 -30 -68 -14 C-84 -2 -98 14 -96 30 C-74 24 -46 12 -4 -2\"/>\n<path d=\"M2 0 C4 -22 22 -40 52 -38 C70 -36 82 -30 96 -34 C86 -16 62 -18 44 -16 C26 -14 10 -8 4 2\"/>\n<path d=\"M-4 4 C-1 -4 3 -10 -1 -16 M4 4 C2 -4 -3 -10 1 -16\"/></g><path d=\"M240 124 C262 114 284 106 302 98\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"304\" cy=\"97\" r=\"10\" fill=\"currentColor\"/><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linejoin=\"round\" stroke-linecap=\"round\"><path d=\"M290 70 L320 70 L314 102 L296 102 Z\"/><path d=\"M287 70 L323 70\"/></g><path d=\"M142 150 C122 160 104 172 92 186\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"90\" cy=\"188\" r=\"10\" fill=\"currentColor\"/><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linejoin=\"round\" stroke-linecap=\"round\"><path d=\"M62 190 L110 186 L116 246 L66 252 Z\"/><path d=\"M62 198 L111 194\"/><path d=\"M72 206 l6 0 M82 206 l4 0\"/></g><path d=\"M176 190 C168 204 156 214 134 218 L130 236\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M206 192 C212 210 216 228 220 246 L240 248\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>\n", "strut": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"30 0 320 275\" width=\"100%\" height=\"100%\" aria-hidden=\"true\"><g transform=\"translate(190 138) rotate(6)\">\n<mask id=\"ms\" maskUnits=\"userSpaceOnUse\" x=\"-70\" y=\"-70\" width=\"140\" height=\"140\"><ellipse rx=\"60\" ry=\"57\" fill=\"#fff\"/>\n<path d=\"M-70 -26 Q0 -44 70 -40 M-70 8 Q0 -6 70 -6 M-70 42 Q0 24 70 22\" fill=\"none\" stroke=\"#000\" stroke-width=\"7\" stroke-linecap=\"round\"/></mask>\n<ellipse rx=\"60\" ry=\"57\" fill=\"currentColor\" mask=\"url(#ms)\"/></g><g transform=\"translate(196 82) rotate(8)\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n<path d=\"M0 0 C-12 -20 -44 -30 -68 -14 C-84 -2 -98 14 -96 30 C-74 24 -46 12 -4 -2\"/>\n<path d=\"M2 0 C4 -22 22 -40 52 -38 C70 -36 82 -30 96 -34 C86 -16 62 -18 44 -16 C26 -14 10 -8 4 2\"/>\n<path d=\"M-4 4 C-1 -4 3 -10 -1 -16 M4 4 C2 -4 -3 -10 1 -16\"/></g><path d=\"M134 128 C112 118 96 126 86 138\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"84\" cy=\"142\" r=\"9\" fill=\"currentColor\"/><path d=\"M242 150 C262 156 280 150 296 140\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"298\" cy=\"138\" r=\"9\" fill=\"currentColor\"/><path d=\"M170 188 C164 208 158 224 146 244 L126 248\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M204 190 C210 208 214 224 226 244 L246 244\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>\n", "zen": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"30 0 320 240\" width=\"100%\" height=\"100%\" aria-hidden=\"true\"><g transform=\"translate(190 120) rotate(0)\">\n<mask id=\"mz\" maskUnits=\"userSpaceOnUse\" x=\"-70\" y=\"-70\" width=\"140\" height=\"140\"><ellipse rx=\"60\" ry=\"57\" fill=\"#fff\"/>\n<path d=\"M-70 -26 Q0 -44 70 -40 M-70 8 Q0 -6 70 -6 M-70 42 Q0 24 70 22\" fill=\"none\" stroke=\"#000\" stroke-width=\"7\" stroke-linecap=\"round\"/></mask>\n<ellipse rx=\"60\" ry=\"57\" fill=\"currentColor\" mask=\"url(#mz)\"/></g><g transform=\"translate(190 66) rotate(0)\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n<path d=\"M0 0 C-12 -20 -44 -30 -68 -14 C-84 -2 -98 14 -96 30 C-74 24 -46 12 -4 -2\"/>\n<path d=\"M2 0 C4 -22 22 -40 52 -38 C70 -36 82 -30 96 -34 C86 -16 62 -18 44 -16 C26 -14 10 -8 4 2\"/>\n<path d=\"M-4 4 C-1 -4 3 -10 -1 -16 M4 4 C2 -4 -3 -10 1 -16\"/></g><path d=\"M132 130 C100 132 82 146 76 170\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"74\" cy=\"172\" r=\"9\" fill=\"currentColor\"/><path d=\"M248 130 C280 132 298 146 304 170\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"306\" cy=\"172\" r=\"9\" fill=\"currentColor\"/><ellipse cx=\"190\" cy=\"196\" rx=\"104\" ry=\"22\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"8\"/><path d=\"M182 200 L182 224\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M198 200 L198 224\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>\n"};
  var RATIO = { run: 350 / 290, strut: 320 / 275, zen: 320 / 240 };
  function Mascot(p) {
    var pose = p.pose || 'run', hgt = p.height || 160;
    return h('span', { className: cx('brm-mascot', p.className), role: p.label ? 'img' : undefined, 'aria-label': p.label,
      style: { display: 'inline-block', width: Math.round(hgt * RATIO[pose]), height: hgt, color: p.color || 'var(--berry)' },
      dangerouslySetInnerHTML: { __html: POSES[pose] } });
  }

  function EmptyState(p) {
    return h('div', { className: cx('brm-empty', p.className) },
      h(Mascot, { pose: 'zen', height: 120 }),
      h('h3', { className: 'brm-empty-title' }, p.title),
      p.description ? h('p', { className: 'brm-empty-desc' }, p.description) : null,
      p.action ? h('div', { className: 'brm-empty-action' }, p.action) : null);
  }

  function Placeholder() { return h(Mascot, { pose: 'strut', height: 150, color: 'var(--berry-print)', className: 'brm-card-ph' }); }

  function ProductCard(p) {
    var tone = p.tone || 'peach';
    return h('article', { className: cx('brm-card', p.className) },
      h('div', { className: 'brm-card-media brm-bg-' + tone },
        p.badge ? h('span', { className: 'brm-card-badge' }, h(Badge, { tone: 'berry', sticker: true }, p.badge)) : null,
        p.image ? h('img', { src: p.image, alt: p.imageAlt || '' }) : h(Placeholder)),
      h('div', { className: 'brm-card-body' },
        h('h3', { className: 'brm-card-name' }, p.name),
        p.description ? h('p', { className: 'brm-card-desc' }, p.description) : null,
        h('div', { className: 'brm-card-foot' },
          h('span', { className: 'brm-card-price' }, p.price),
          p.onAdd !== undefined || p.actionLabel ? h(Button, { variant: 'primary', size: 'sm', onClick: p.onAdd, 'aria-label': (p.actionLabel || 'Add') + ' ' + p.name }, p.actionLabel || 'Add') : null)));
  }

  window.Bramble = Object.assign(window.Bramble || {}, { Button: Button, Chip: Chip, Badge: Badge, Mascot: Mascot, EmptyState: EmptyState, ProductCard: ProductCard });
})();
