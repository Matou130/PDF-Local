window.App = {
  MAX_SIZE: 25 * 1024 * 1024,
  MAX_PAGES: 60,
  FORMATS: { a4: [210, 297], letter: [215.9, 279.4], legal: [215.9, 355.6] }, // mm
  PX_TO_MM: 25.4 / 96,
  /** Dimensions de page et marge selon les options choisies. */
  page(o) {
    const [a, b] = this.FORMATS[o.format];
    const [w, h] = o.orientation === 'p' ? [a, b] : [b, a];
    return { w, h, m: Number(o.margin) };
  }
};
