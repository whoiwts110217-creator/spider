// welcome.js -- the welcome page: opens Spider in its own window.
document.getElementById('window').addEventListener('click', () => {
  chrome.windows.create({ url: chrome.runtime.getURL('panel.html'), type: 'popup', width: 440, height: 860 });
});
