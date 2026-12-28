// The server completes the exchange. This page only tells the original tab
// whether it can request a short-lived token with its own HttpOnly cookie.
const result = /^#([\w-]{43})\/(connected|cancelled|wrong_account|denied|unavailable)$/.exec(location.hash)
if (result) {
  history.replaceState(null, '', location.pathname)
  document.querySelector('[role="status"]').textContent = 'Return to Bring a Controller. You can close this window.'
  const channel = new BroadcastChannel('bac-cloud-' + result[1])
  channel.postMessage(result[2])
  channel.close()
  window.close()
}
