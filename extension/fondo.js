importScripts('comparar.js');
chrome.runtime.onMessage.addListener((url, _, responder) => {
  traerDatos().then(d => responder({ fecha: d.fecha, productos: comparar(d, url) }), () => responder(null));
  return true;
});
