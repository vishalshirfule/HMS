// Prints the dialog a button sits in: copies its content and the app's styles into a blank window and opens
// the browser's print dialog there, so the app frame, other dialogs and the buttons are left out.

/** Call from a click handler with the clicked element (the browser only allows the window then). */
export function printDialogOf(el: Element | null | undefined, title: string) {
  const box = el?.closest('dialog, [role="dialog"]');
  if (!box) return window.print();
  const w = window.open('', '_blank', 'width=900,height=1000');
  if (!w) return window.print();
  const styles = [...document.querySelectorAll('link[rel="stylesheet"], style')].map(n => n.outerHTML).join('\n');
  const html = box.innerHTML;
  w.document.open();
  w.document.write(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title.replace(/[<&]/g, '')}</title>${styles}` +
      '<style>body{margin:24px;background:#fff}button,[role="tablist"],input[type="checkbox"]{display:none!important}' +
      '*{overflow:visible!important;max-height:none!important}@page{margin:12mm}</style></head><body>' +
      html +
      '</body></html>',
  );
  w.document.close();
  // Wait for the copied stylesheets before printing.
  const go = () => {
    w.focus();
    w.print();
  };
  if (w.document.readyState === 'complete') setTimeout(go, 300);
  else w.addEventListener('load', () => setTimeout(go, 100));
}
