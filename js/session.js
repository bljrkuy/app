/* Reactive Client State Store & Theme Manager */

const THEME_CACHE_KEY = 'bkuy_theme_pref';

export const state = {
  user: null,
  privateInfo: null,
  needsEmailVerification: false,
  theme: 'dark-blue',
  route: 'beranda',
  routeParams: {},
  sidebarCollapsed: false,
  mobileMenuOpen: false,
  documents: [],
  knowledgeNodes: [],
  notes: [],
  quizzes: [],
  schedules: [],
  memories: [],
  sessions: [],
  notifications: [],
  certificates: [],
  bootstrapped: false,
};

const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifyStateChange() {
  for (const fn of listeners) {
    try {
      fn(state);
    } catch {
      // Keep other subscribers running
    }
  }
}

export function setState(patch) {
  Object.assign(state, patch);
  notifyStateChange();
}

export function applyTheme(themeId = 'dark-blue') {
  const valid = ['dark-blue', 'red', 'dark', 'light'].includes(themeId) ? themeId : 'dark-blue';
  state.theme = valid;
  document.documentElement.setAttribute('data-theme', valid);
  try {
    window.localStorage.setItem(THEME_CACHE_KEY, valid);
  } catch {
    // Ignore storage block
  }
  notifyStateChange();
}

export function initThemeFromStorage() {
  try {
    const saved = window.localStorage.getItem(THEME_CACHE_KEY);
    if (saved) applyTheme(saved);
  } catch {
    applyTheme('dark-blue');
  }
}
