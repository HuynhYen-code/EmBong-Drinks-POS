(function () {
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.getRegistrations) return;

  var KEY = 'embong_sw_cleanup_at';
  var COOLDOWN_MS = 15000;

  navigator.serviceWorker.getRegistrations().then(function (regs) {
    if (!regs || regs.length === 0) return;

    return Promise.all(regs.map(function (reg) {
      return reg.unregister();
    })).then(function () {
      var cachePromise = ('caches' in window && window.caches.keys)
        ? window.caches.keys().then(function (names) {
            return Promise.all(names.map(function (name) {
              return window.caches.delete(name);
            }));
          })
        : Promise.resolve();

      return cachePromise.then(function () {
        try {
          var last = Number(sessionStorage.getItem(KEY) || 0);
          if (Date.now() - last < COOLDOWN_MS) return;
          sessionStorage.setItem(KEY, String(Date.now()));
        } catch (e) {}
        window.location.reload();
      });
    });
  }).catch(function () {});
})();
