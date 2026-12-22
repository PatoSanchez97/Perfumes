importScripts('comparar.js');
chrome.runtime.onMessage.addListener(({ url, propias }, _, responder) => {
  traerDatos().then(d => responder({ fecha: d.fecha, productos: comparar(d, url, propias) }), () => responder(null));
  return true;
});
