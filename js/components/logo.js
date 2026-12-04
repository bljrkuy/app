/* BKUY! Multi-Gradient Brand Logo Helper */

export function renderLogoHtml(size = 'md', animated = false) {
  const animStyle = (delay) =>
    animated ? ` style="animation:bkBounceLetter 1.4s ease-in-out ${delay}s infinite;"` : '';
  return `
    <span class="bkuy-logo bkuy-logo--${size}" aria-label="BKUY!">
      <span class="bkuy-letter bkuy-letter--b"${animStyle(0)}>B</span>
      <span class="bkuy-letter bkuy-letter--k"${animStyle(0.1)}>K</span>
      <span class="bkuy-letter bkuy-letter--u"${animStyle(0.2)}>U</span>
      <span class="bkuy-letter bkuy-letter--y"${animStyle(0.3)}>Y</span>
      <span class="bkuy-letter bkuy-letter--bang"${animStyle(0.4)}>!</span>
    </span>
  `;
}
