/* Themed Profile Avatar Ring & Badge Component */
import { escapeHtml } from '/js/format-text.js';
import { getProfileTheme } from '/js/profile-themes.js';

export function renderThemedAvatar({
  displayName = 'Pelajar',
  avatarUrl = '',
  profileThemeId = 'default',
  size = 40,
}) {
  const theme = getProfileTheme(profileThemeId);
  const initials = String(displayName || 'P')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'P';

  const pad = size >= 64 ? 3 : 2;
  const fontSize = Math.max(11, Math.round(size * 0.36));
  const innerContent = avatarUrl
    ? `<img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(displayName)}" />`
    : `<span style="font-size:${fontSize}px;">${escapeHtml(initials)}</span>`;

  return `
    <span
      class="bk-avatar-ring"
      title="${escapeHtml(theme.name)}"
      style="width:${size}px;height:${size}px;padding:${pad}px;background:${theme.ringGradient};box-shadow:0 0 14px ${theme.glowColor};"
    >
      <span class="bk-avatar-inner">${innerContent}</span>
    </span>
  `;
}
