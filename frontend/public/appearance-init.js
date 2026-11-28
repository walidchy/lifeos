try {
  const theme = localStorage.getItem('lifeos.theme');
  document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
  if (localStorage.getItem('lifeos.language') === 'fr') document.documentElement.lang = 'fr';
} catch {
  // Storage can be disabled by the browser.
}
