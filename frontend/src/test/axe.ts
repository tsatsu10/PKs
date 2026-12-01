import axe from 'axe-core';

/**
 * jsdom has no canvas, and axe's icon-ligature check (used by label-content-name-mismatch)
 * draws on one. This 2D context reports every glyph as plain text, so that check says "not a
 * ligature" and the rule can run.
 */
function stubCanvas() {
  const ctx = {
    canvas: { width: 0, height: 0 },
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
    measureText: (text: string) => ({ width: 10 * text.length }),
    fillText: () => {},
    clearRect: () => {},
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(Math.max(1, Math.ceil(w) * Math.ceil(h)) * 4).fill(255),
    }),
  };
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
}

/** Runs the given axe rules on `context`; returns the violating nodes' HTML, by rule. */
export async function axeViolations(context: Element, rules: string[]) {
  stubCanvas();
  const result = await axe.run(context, { runOnly: rules });
  const errors = result.incomplete.filter((r) => r.nodes.some((n) => n.none.some((c) => c.id === 'error-occurred')));
  if (errors.length) throw new Error(`axe could not run: ${errors.map((e) => e.id).join(', ')}`);
  return result.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html}`));
}

/**
 * The e2e smoke's rule set (WCAG 2.0/2.1 A and AA), serious and critical only. Rules that need
 * real layout or paint (contrast, target size, scrollable regions) can't run in jsdom and are
 * left to the Playwright pass. Returns `rule: html` per violating node.
 */
export async function axeWcagViolations(context: Element) {
  stubCanvas();
  const result = await axe.run(context, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    rules: { 'color-contrast': { enabled: false }, 'scrollable-region-focusable': { enabled: false } },
  });
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 200)}`));
}
