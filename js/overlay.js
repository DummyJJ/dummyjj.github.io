// p09 cloud overlays: each [data-open="<dialog id>"] button opens that <dialog> as a comic
// speech bubble. Closes on Esc (native), backdrop click, or its ✕ button.
// Heavy media inside (video/iframe with data-src, video data-poster) loads on first open.
export function initOverlays({ onOpen = () => {}, onClose = () => {} } = {}) {
  document.querySelectorAll("[data-open]").forEach(btn => {
    const dlg = document.getElementById(btn.dataset.open);
    if (!dlg) return;
    btn.addEventListener("click", () => {
      dlg.querySelectorAll("[data-src]").forEach(el => { if (!el.getAttribute("src")) el.src = el.dataset.src; });
      dlg.querySelectorAll("video[data-poster]").forEach(v => { if (!v.poster) v.poster = v.dataset.poster; });
      dlg.classList.toggle("no-pdf", navigator.pdfViewerEnabled === false); // phones: links instead of a broken embed
      dlg.showModal();
      onOpen(dlg.id);
    });
  });

  document.querySelectorAll("dialog.bubble-dialog").forEach(dlg => {
    dlg.querySelector(".close")?.addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", e => {              // backdrop = outside the bubble's box
      if (e.target !== dlg) return;                    // (clicks on the bubble's own padding also target dlg)
      const r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
    });
    dlg.addEventListener("close", () => {
      dlg.querySelectorAll("video").forEach(v => v.pause());
      onClose(dlg.id);
    });
  });
}
