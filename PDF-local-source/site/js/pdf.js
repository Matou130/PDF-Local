/** Assemble les pages de l’aperçu en un PDF et lance le téléchargement. */
App.exportPdf = async (pages, o, name, onProgress) => {
  const p = App.page(o);
  const pdf = new jspdf.jsPDF({ unit: 'mm', format: [p.w, p.h], orientation: o.orientation, compress: true });
  for (const [i, page] of pages.entries()) {
    if (i) pdf.addPage([p.w, p.h], o.orientation);
    pdf.addImage(page.src, 'JPEG', page.x, page.y, page.w, page.h);
    onProgress((i + 1) / pages.length);
    await new Promise(r => setTimeout(r)); // laisse l’interface se rafraîchir
  }
  const safe = name.trim().replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]/g, '-') || 'document';
  pdf.save(`${safe}.pdf`);
};
