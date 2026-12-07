export function readTheme() {
  try { return localStorage.getItem('vc-dashboard-theme') === 'light' ? 'light' : 'dark'; }
  catch { return 'dark'; }
}

export const initialTheme = readTheme();
document.documentElement.dataset.theme = initialTheme;

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('vc-dashboard-theme', theme); } catch {}
}
