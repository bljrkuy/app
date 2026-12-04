/* Client Route Navigation Controller for app.html */
import { setState, state } from '/js/session.js';
import { isAdminUser } from '/js/auth.js';

export const ROUTES = [
  { id: 'beranda', label: 'Beranda', icon: 'home' },
  { id: 'belajar', label: 'Pusat Belajar', icon: 'bookOpen' },
  { id: 'ai-tutor', label: 'AI Tutor', icon: 'bot' },
  { id: 'knowledge-vault', label: 'Knowledge Vault', icon: 'database' },
  { id: 'kuis', label: 'Kuis Adaptif', icon: 'helpCircle' },
  { id: 'jadwal', label: 'Jadwal & Kalender', icon: 'calendar' },
  { id: 'debate', label: 'AI Socratic Debate', icon: 'scale' },
  { id: 'analisis', label: 'Analisis Belajar', icon: 'barChart' },
  { id: 'komunitas', label: 'Komunitas', icon: 'messageSquare' },
  { id: 'leaderboard', label: 'Peringkat', icon: 'trophy' },
  { id: 'sertifikat', label: 'Sertifikat', icon: 'award' },
  { id: 'review', label: 'Ulasan & Saran', icon: 'star' },
  { id: 'profil', label: 'Profil & Kartu', icon: 'user' },
  { id: 'pengaturan', label: 'Pengaturan', icon: 'settings' },
  { id: 'admin', label: 'Admin Dashboard', icon: 'shield', adminOnly: true },
];

export function getRouteMeta(routeId) {
  return ROUTES.find((r) => r.id === routeId) || ROUTES[0];
}

export function navigateTo(routeId, params = {}) {
  const valid = ROUTES.find((r) => r.id === routeId);
  let targetId = valid ? valid.id : 'beranda';
  if (valid?.adminOnly && !isAdminUser(state.user)) {
    targetId = 'beranda';
  }
  window.location.hash = `#/${targetId}`;
  setState({ route: targetId, routeParams: params || {}, mobileMenuOpen: false });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function syncRouteFromHash() {
  const rawHash = window.location.hash.replace(/^#\/?/, '').split('?')[0].trim();
  if (!rawHash) return 'beranda';
  const valid = ROUTES.find((r) => r.id === rawHash);
  if (!valid) return 'beranda';
  if (valid.adminOnly && !isAdminUser(state.user)) return 'beranda';
  return valid.id;
}
