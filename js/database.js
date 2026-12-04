/* Client State-Backed Workspace Database API Wrapper */
import { api } from '/js/api-client.js';
import { applyTheme, setState, state } from '/js/session.js';
import { playLearningSound } from '/js/sound.js';
import { showToast } from '/js/components/toast.js';

export async function bootstrapWorkspace() {
  const data = await api.get('/api/user/bootstrap');
  setState({
    user: data.profile,
    privateInfo: data.privateInfo || null,
    documents: data.documents || [],
    knowledgeNodes: data.knowledgeNodes || [],
    notes: data.notes || [],
    quizzes: data.quizzes || [],
    schedules: data.schedules || [],
    memories: data.memories || [],
    sessions: data.sessions || [],
    notifications: data.notifications || [],
    certificates: data.certificates || [],
    bootstrapped: true,
  });
  if (data.profile?.theme) applyTheme(data.profile.theme);
  return data;
}

export async function updateProfile(patch) {
  const res = await api.put('/api/user/profile', patch);
  setState({ user: res.user });
  if (res.user?.theme) applyTheme(res.user.theme);
  return res.user;
}

export async function updatePrivateInfo(patch) {
  const res = await api.put('/api/user/private-info', patch);
  setState({ privateInfo: res.privateInfo });
  return res.privateInfo;
}

export async function awardLearningXp(payload) {
  const res = await api.post('/api/user/xp', payload);
  if (res?.profile) {
    setState({ user: res.profile });
  }
  const soundOn = state.user?.soundEnabled !== false;
  if (res?.leveledUp) {
    playLearningSound('level_up', soundOn);
    showToast(`Naik Level! Sekarang kamu mencapai ${res.leveledUp}.`, 'success');
  } else if (payload.xpDelta > 0) {
    playLearningSound(payload.soundKind || 'xp', soundOn);
  }
  if (res?.badgeAdded) {
    playLearningSound('achievement', soundOn);
    showToast(`Lencana Baru Terbuka: ${res.badgeAdded.replace(/_/g, ' ')}!`, 'success');
  }
  return res;
}

export async function claimDailyReward() {
  const res = await api.post('/api/user/daily-reward', {});
  if (res?.profile) setState({ user: res.profile });
  if (!res?.alreadyClaimed) {
    playLearningSound('daily_reward', state.user?.soundEnabled !== false);
  }
  return res;
}

export async function equipOrBuyProfileTheme(themeId) {
  const res = await api.post('/api/user/profile-theme', { themeId });
  if (res?.profile) setState({ user: res.profile });
  playLearningSound('achievement', state.user?.soundEnabled !== false);
  return res.profile;
}

export async function saveDocument(docPayload) {
  const res = await api.post('/api/user/documents', docPayload);
  setState({
    documents: [res.document, ...state.documents],
    knowledgeNodes: [...(res.nodes || []), ...state.knowledgeNodes],
  });
  return res.document;
}

export async function updateDocumentVisuals(docId, visualScenes) {
  const res = await api.patch(`/api/user/documents/${encodeURIComponent(docId)}/visuals`, { visualScenes });
  setState({
    documents: state.documents.map((d) => (d.id === docId ? res.document : d)),
  });
  return res.document;
}

export async function deleteDocument(docId) {
  await api.delete(`/api/user/documents/${encodeURIComponent(docId)}`);
  setState({
    documents: state.documents.filter((d) => d.id !== docId),
    knowledgeNodes: state.knowledgeNodes.filter((n) => n.documentId !== docId),
  });
}

export async function saveNote(payload) {
  const res = await api.post('/api/user/notes', payload);
  setState({ notes: [res.note, ...state.notes] });
  return res.note;
}

export async function updateNote(noteId, payload) {
  const res = await api.put(`/api/user/notes/${encodeURIComponent(noteId)}`, payload);
  setState({ notes: state.notes.map((n) => (n.id === noteId ? res.note : n)) });
  return res.note;
}

export async function deleteNote(noteId) {
  await api.delete(`/api/user/notes/${encodeURIComponent(noteId)}`);
  setState({ notes: state.notes.filter((n) => n.id !== noteId) });
}

export async function createQuizRecord(payload) {
  const res = await api.post('/api/user/quizzes', payload);
  setState({ quizzes: [res.quiz, ...state.quizzes] });
  return res.quiz;
}

export async function completeQuizRecord(quizId, payload) {
  const res = await api.put(`/api/user/quizzes/${encodeURIComponent(quizId)}/complete`, payload);
  setState({ quizzes: state.quizzes.map((q) => (q.id === quizId ? res.quiz : q)) });
  return res.quiz;
}

export async function createSchedule(payload) {
  const res = await api.post('/api/user/schedules', payload);
  const next = [...state.schedules, res.schedule].sort((a, b) =>
    String(a.scheduledDate || '').localeCompare(String(b.scheduledDate || ''))
  );
  setState({ schedules: next });
  return res.schedule;
}

export async function toggleSchedule(scheduleId, completed) {
  const res = await api.patch(`/api/user/schedules/${encodeURIComponent(scheduleId)}/toggle`, { completed });
  setState({ schedules: state.schedules.map((s) => (s.id === scheduleId ? res.schedule : s)) });
  return res.schedule;
}

export async function deleteSchedule(scheduleId) {
  await api.delete(`/api/user/schedules/${encodeURIComponent(scheduleId)}`);
  setState({ schedules: state.schedules.filter((s) => s.id !== scheduleId) });
}

export async function createMemory(payload) {
  const res = await api.post('/api/user/memories', payload);
  setState({ memories: [res.memory, ...state.memories] });
  return res.memory;
}

export async function deleteMemory(id) {
  await api.delete(`/api/user/memories/${encodeURIComponent(id)}`);
  setState({ memories: state.memories.filter((m) => m.id !== id) });
}

export async function markNotificationRead(id) {
  await api.post(`/api/user/notifications/${encodeURIComponent(id)}/read`, {});
  setState({
    notifications: state.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
  });
}

export async function exportAllPersonalData() {
  return api.get('/api/user/export');
}
