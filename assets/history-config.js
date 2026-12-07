// Set this to the domain-restricted PTA history web app URL after deployment.
const historyUrl = '';
if (/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(historyUrl)) {
  window.location.replace(historyUrl);
}
