// welcome.js -- the welcome page: opens Spider in its own window.
import('./lib/look.js').then((m) => m.start()).catch(() => {});   // theme, text size and calm, as set
// the version comes from the manifest, so this page never names an older Spider
try {
  const v = chrome.runtime.getManifest().version.split('.').slice(0, 2).join('.');
  document.querySelector('.ver').textContent = v;
  document.title = `Spider ${v} is installed`;
} catch (e) { /* opened outside the extension: keep the page's own text */ }
document.getElementById('window').addEventListener('click', () => {
  const box = { url: chrome.runtime.getURL('panel.html'), type: 'popup', width: Math.min(440, screen.availWidth || 440), height: Math.min(860, screen.availHeight || 860) };
  import('./lib/util.js').then((u) => u.createWindow(box)).catch(() => chrome.windows.create(box));   // never taller than the screen
});
