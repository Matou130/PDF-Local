(() => {
  const IMAGES = ['png', 'jpg', 'jpeg', 'webp'];
  const ext = f => f.name.split('.').pop().toLowerCase();
  const escape = t => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  /** Texte source (md, html, txt) vers HTML. */
  function textToHtml(text, mode) {
    if (mode === 'md') return marked.parse(text);
    if (mode === 'txt') return `<pre class="plain">${escape(text)}</pre>`;
    return text;
  }

  /** Décode une image et normalise en JPEG sur fond blanc. */
  async function readImage(file) {
    const bmp = await createImageBitmap(file).catch(() => { throw new Error('image illisible ou corrompue.'); });
    if (bmp.width * bmp.height > 40e6) throw new Error('image trop grande (40 mégapixels maximum).');
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0);
    return { name: file.name, src: c.toDataURL('image/jpeg', 0.92), w: bmp.width, h: bmp.height };
  }

  async function readDocument(file) {
    const type = ext(file);
    if (type === 'docx') {
      try {
        const r = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
        return r.value;
      } catch { throw new Error('fichier DOCX corrompu ou protégé.'); }
    }
    const buf = await file.arrayBuffer();
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch { text = new TextDecoder('windows-1252').decode(buf); }
    if (text.includes('\u0000')) throw new Error('ce fichier ne contient pas du texte lisible (ou son encodage n’est pas pris en charge).');
    return textToHtml(text, type === 'md' ? 'md' : type === 'txt' ? 'txt' : 'html');
  }

  /** Pages pour des images : une par page, centrée. */
  function imagePages(images, o) {
    const p = App.page(o);
    return images.map(img => {
      let w = img.w * App.PX_TO_MM, h = img.h * App.PX_TO_MM;
      if (o.fit === 'fit') {
        const k = Math.min((p.w - 2 * p.m) / img.w, (p.h - 2 * p.m) / img.h);
        w = img.w * k; h = img.h * k;
      }
      return { src: img.src, x: (p.w - w) / 2, y: (p.h - h) / 2, w, h };
    });
  }

  const BASE_CSS = `html,body{margin:0;padding:0;background:#fff;color:#111}
    body{font:14px/1.55 Arial,sans-serif;overflow-wrap:break-word;display:flow-root}
    img{max-width:100%;max-height:800px}
    pre{white-space:pre-wrap;background:#f3f4f6;padding:10px;font:12px/1.5 monospace}
    pre.plain{background:none;padding:0}
    table{border-collapse:collapse}td,th{border:1px solid #999;padding:4px 8px}
    blockquote{border-left:3px solid #999;margin-left:0;padding-left:12px}`;

  /** Rend le HTML dans une iframe isolée puis le découpe en pages. */
  async function documentPages(html, o, isStale) {
    const p = App.page(o);
    const width = Math.floor((p.w - 2 * p.m) / App.PX_TO_MM);
    const pageH = Math.floor((p.h - 2 * p.m) / App.PX_TO_MM);
    // Scripts retirés ; la CSP bloque toute ressource distante (confidentialité).
    const clean = DOMPurify.sanitize(html, { WHOLE_DOCUMENT: true, FORCE_BODY: false, ADD_TAGS: ['style'] });
    const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'">`;
    const frame = document.createElement('iframe');
    frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:${pageH}px;border:0`;
    frame.srcdoc = clean.replace('<head>', `<head>${csp}<style>${BASE_CSS}</style>`);
    try {
      await new Promise(done => { frame.onload = done; document.body.appendChild(frame); });
      const doc = frame.contentDocument, body = doc.body;
      await Promise.all([...doc.images].map(i => i.decode().catch(() => {})));
      const total = body.scrollHeight;
      // Coupures possibles : bas des blocs (jamais juste après un titre).
      const cuts = [...body.querySelectorAll('p,li,tr,pre,img,table,blockquote,div,ul,ol')]
        .map(e => Math.ceil(e.getBoundingClientRect().bottom));
      const pages = [];
      for (let y = 0; y < total;) {
        if (isStale()) return [];
        if (pages.length >= App.MAX_PAGES) throw new Error(`Document trop long (plus de ${App.MAX_PAGES} pages).`);
        let end = y + pageH;
        if (end < total) {
          const good = cuts.filter(c => c > y + pageH * 0.6 && c <= end);
          if (good.length) end = Math.max(...good);
        } else end = total;
        const canvas = await html2canvas(body, { y, width, height: end - y, windowWidth: width, scale: 2, backgroundColor: '#fff', logging: false });
        pages.push({ src: canvas.toDataURL('image/jpeg', 0.92), x: p.m, y: p.m, w: width * App.PX_TO_MM, h: (end - y) * App.PX_TO_MM });
        y = end;
      }
      return pages;
    } finally { frame.remove(); }
  }

  Object.assign(App, { IMAGES, ext, textToHtml, readImage, readDocument, imagePages, documentPages });
})();
