(() => {
  const $ = id => document.getElementById(id);
  const state = { images: [], html: '', pages: [], run: 0, dragged: null };
  const options = () => Object.fromEntries(['format', 'orientation', 'margin', 'fit'].map(k => [k, $(k).value]));
  const showError = msg => { $('error').textContent = msg; $('error').hidden = !msg; };

  async function refresh() {
    const run = ++state.run, o = options(), stale = () => run !== state.run;
    $('download').disabled = true;
    $('status').textContent = 'Préparation de l’aperçu…';
    try {
      const pages = state.images.length ? App.imagePages(state.images, o)
        : state.html.trim() ? await App.documentPages(state.html, o, stale) : [];
      if (stale()) return;
      state.pages = pages;
    } catch (e) {
      if (stale()) return;
      state.pages = []; showError(e.message);
    }
    draw(o);
  }

  function draw(o) {
    const p = App.page(o), n = state.pages.length;
    $('preview').replaceChildren(...state.pages.map((page, i) => {
      const fig = document.createElement('figure');
      const sheet = document.createElement('div');
      sheet.className = 'sheet';
      sheet.style.aspectRatio = `${p.w}/${p.h}`;
      const img = new Image();
      img.src = page.src; img.alt = `Page ${i + 1}`;
      Object.assign(img.style, { left: `${page.x / p.w * 100}%`, top: `${page.y / p.h * 100}%`, width: `${page.w / p.w * 100}%`, height: `${page.h / p.h * 100}%` });
      sheet.append(img);
      const cap = document.createElement('figcaption');
      cap.className = 'flex justify-center items-center gap-2 text-sm mt-1';
      cap.append(`Page ${i + 1}`);
      if (state.images.length) {
        const button = (text, label, action) => {
          const b = document.createElement('button');
          b.className = 'btn !py-0'; b.textContent = text; b.ariaLabel = label; b.onclick = action;
          cap.append(b);
        };
        button('←', 'Avancer la page', () => move(i, i - 1));
        button('→', 'Reculer la page', () => move(i, i + 1));
        button('×', 'Retirer la page', () => { state.images.splice(i, 1); refresh(); });
        fig.draggable = true;
        fig.ondragstart = e => { state.dragged = i; e.dataTransfer.setData('text/plain', String(i)); };
        fig.ondragend = () => { state.dragged = null; };
        fig.ondragover = e => e.preventDefault();
        fig.ondrop = e => { e.preventDefault(); if (state.dragged !== null) move(state.dragged, i); };
      }
      fig.append(sheet, cap);
      return fig;
    }));
    const clipped = state.pages.some(g => g.w > p.w + .1 || g.h > p.h + .1);
    $('status').textContent = n ? `${n} page${n > 1 ? 's' : ''}${clipped ? ' (image rognée en taille réelle)' : ''}` : 'Ajoutez un contenu pour voir l’aperçu.';
    $('download').disabled = !n;
  }

  function move(from, to) {
    if (to < 0 || to >= state.images.length) return;
    state.images.splice(to, 0, ...state.images.splice(from, 1));
    refresh();
  }

  /** Détecte le type ; accepte plusieurs images OU un document. */
  async function addFiles(list) {
    const files = [...list], errors = [];
    if (!files.length) return;
    showError('');
    let docLoaded = false;
    for (const f of files) {
      try {
        const type = App.ext(f), isImage = App.IMAGES.includes(type);
        if (!isImage && !['txt', 'md', 'html', 'htm', 'docx'].includes(type)) throw new Error('format non supporté.');
        if (f.size > App.MAX_SIZE) throw new Error('fichier trop volumineux (25 Mo maximum).');
        if (!f.size) throw new Error('fichier vide.');
        if (isImage) {
          if (docLoaded) throw new Error('image ignorée : importez-la séparément du document.');
          const img = await App.readImage(f);
          state.html = ''; $('editor').value = '';
          state.images.push(img);
        } else {
          if (docLoaded || (files.length > 1 && state.images.length)) throw new Error('un seul document à la fois, sans images.');
          state.html = await App.readDocument(f);
          state.images = []; $('editor').value = ''; docLoaded = true;
        }
        $('name').value = f.name.replace(/\.[^.]+$/, '');
      } catch (e) { errors.push(`${f.name} : ${e.message}`); }
    }
    showError(errors.join('\n'));
    refresh();
  }

  let timer;
  const typed = () => {
    clearTimeout(timer);
    state.run++; $('download').disabled = true; // l’aperçu est périmé
    timer = setTimeout(() => {
      showError(''); state.images = [];
      const text = $('editor').value;
      state.html = text.trim() ? App.textToHtml(text, $('mode').value) : '';
      refresh();
    }, 600);
  };
  $('editor').oninput = typed;
  $('mode').onchange = () => { if ($('editor').value) typed(); };
  ['format', 'orientation', 'margin', 'fit'].forEach(k => { $(k).onchange = () => { showError(''); refresh(); }; });
  $('file').onchange = e => { addFiles(e.target.files); e.target.value = ''; };

  // Dépôt de fichiers sur toute la fenêtre (le navigateur ne doit pas les ouvrir).
  const hasFiles = e => e.dataTransfer.types.includes('Files') && state.dragged === null;
  window.ondragover = e => { if (hasFiles(e)) { e.preventDefault(); $('drop').classList.add('over'); } };
  window.ondragleave = e => { if (!e.relatedTarget) $('drop').classList.remove('over'); };
  window.ondrop = e => {
    $('drop').classList.remove('over');
    if (hasFiles(e)) { e.preventDefault(); addFiles(e.dataTransfer.files); }
  };

  $('reset').onclick = () => {
    clearTimeout(timer);
    state.images = []; state.html = ''; $('editor').value = ''; $('name').value = 'document';
    showError(''); refresh();
  };
  $('download').onclick = async () => {
    const bar = $('progress');
    $('download').disabled = true; bar.hidden = false; bar.value = 0;
    try { await App.exportPdf(state.pages, options(), $('name').value, v => { bar.value = v; }); }
    catch { showError('La génération a échoué. Essayez avec moins de pages ou des images plus petites.'); }
    bar.hidden = true; $('download').disabled = !state.pages.length;
  };

  const dark = on => document.documentElement.classList.toggle('dark', on);
  dark(matchMedia('(prefers-color-scheme: dark)').matches);
  $('theme').onclick = () => dark(!document.documentElement.classList.contains('dark'));
  lucide.createIcons();
})();

/** Cartes d’outils : filtre le sélecteur de fichiers ou ouvre la saisie. */
(() => {
  const input = document.getElementById('file'), all = input.accept;
  document.querySelectorAll('.tool').forEach(card => {
    card.onclick = () => {
      document.getElementById('app').scrollIntoView();
      if (card.dataset.accept === 'editor') return document.getElementById('editor').focus({ preventScroll: true });
      input.accept = card.dataset.accept;
      input.click();
      input.accept = all;
    };
  });
})();
