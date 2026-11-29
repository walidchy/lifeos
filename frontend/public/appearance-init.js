try {
  const theme = localStorage.getItem('lifeos.theme');
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  if (localStorage.getItem('lifeos.density') === 'compact') document.documentElement.dataset.density = 'compact';
  if (localStorage.getItem('lifeos.language') === 'fr') document.documentElement.lang = 'fr';
} catch {
  // Storage can be disabled by the browser.
}
