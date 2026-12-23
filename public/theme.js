// Runs before the first paint so a dark theme never flashes white.
// A separate file, because the content security policy forbids inline scripts.
(function () {
  let theme = null;
  try {
    theme = localStorage.getItem('guardian.theme');
  } catch {
    // Storage can be blocked; the system theme applies then.
  }
  const dark =
    theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
