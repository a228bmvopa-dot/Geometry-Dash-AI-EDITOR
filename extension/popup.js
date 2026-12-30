(function () {
  var appUrl = chrome.runtime.getURL('app/index.html');
  var versionEl = document.getElementById('ext-version');
  if (versionEl && chrome.runtime && chrome.runtime.getManifest) {
    var manifest = chrome.runtime.getManifest();
    versionEl.textContent = 'Локальное расширение · v' + (manifest.version || '2.0.0');
  }

  var openTabBtn = document.getElementById('open-tab-btn');
  if (openTabBtn) {
    openTabBtn.addEventListener('click', function () {
      chrome.tabs.create({ url: appUrl });
      window.close();
    });
  }

  var openWindowBtn = document.getElementById('open-window-btn');
  if (openWindowBtn) {
    openWindowBtn.addEventListener('click', function () {
      chrome.windows.create({
        url: appUrl,
        type: 'popup',
        width: 1280,
        height: 820,
      });
      window.close();
    });
  }
})();
