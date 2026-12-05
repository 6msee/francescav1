// ฟรานเชสก้า — เยอรมันเชพเพิร์ด (SVG ล้วน, สลับชิ้นส่วนตามท่า)
// ท่า: normal | hungry | happy | sniff | over

const TAN = '#C8873E', BLACK = '#2B2118', CREAM = '#EBC58F', PINK = '#E77F8B';

const earsUp = `
  <g class="fr-ears">
    <path d="M62 74 L66 18 L96 56 Z" fill="${TAN}" stroke="${BLACK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M69 62 L71 32 L88 55 Z" fill="${BLACK}" opacity=".85"/>
    <path d="M138 74 L134 18 L104 56 Z" fill="${TAN}" stroke="${BLACK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M131 62 L129 32 L112 55 Z" fill="${BLACK}" opacity=".85"/>
  </g>`;

const earsDown = `
  <g>
    <path d="M66 62 L22 86 L70 92 Z" fill="${TAN}" stroke="${BLACK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M62 70 L36 84 L64 87 Z" fill="${BLACK}" opacity=".85"/>
    <path d="M134 62 L178 86 L130 92 Z" fill="${TAN}" stroke="${BLACK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M138 70 L164 84 L136 87 Z" fill="${BLACK}" opacity=".85"/>
  </g>`;

const eyes = {
  normal: `
    <circle cx="84" cy="80" r="6" fill="${BLACK}"/><circle cx="116" cy="80" r="6" fill="${BLACK}"/>
    <circle cx="86" cy="78" r="2" fill="#fff"/><circle cx="118" cy="78" r="2" fill="#fff"/>`,
  hungry: `
    <circle cx="84" cy="82" r="8" fill="${BLACK}"/><circle cx="116" cy="82" r="8" fill="${BLACK}"/>
    <circle cx="87" cy="79" r="3" fill="#fff"/><circle cx="119" cy="79" r="3" fill="#fff"/>
    <path d="M74 70 Q82 66 92 72" stroke="${BLACK}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M126 70 Q118 66 108 72" stroke="${BLACK}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  happy: `
    <path d="M77 82 Q84 72 91 82" stroke="${BLACK}" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M109 82 Q116 72 123 82" stroke="${BLACK}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  sniff: `
    <path d="M78 82 L90 82" stroke="${BLACK}" stroke-width="4" stroke-linecap="round"/>
    <path d="M110 82 L122 82" stroke="${BLACK}" stroke-width="4" stroke-linecap="round"/>`,
  over: `
    <path d="M77 80 Q84 86 91 80" stroke="${BLACK}" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M109 80 Q116 86 123 80" stroke="${BLACK}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
};

const mouths = {
  normal: `<path d="M92 112 Q100 118 100 110 Q100 118 108 112" stroke="${BLACK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
  hungry: `<path d="M92 116 Q100 110 108 116" stroke="${BLACK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
  happy: `
    <path d="M90 110 Q100 124 110 110 Z" fill="${BLACK}"/>
    <path d="M95 115 Q100 130 105 115 Z" fill="${PINK}" class="fr-tongue"/>`,
  sniff: `<path d="M95 113 Q100 116 105 113" stroke="${BLACK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
  over: `<path d="M92 112 Q100 117 108 112" stroke="${BLACK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
         <circle cx="74" cy="100" r="5" fill="${PINK}" opacity=".5"/><circle cx="126" cy="100" r="5" fill="${PINK}" opacity=".5"/>`,
};

function head(pose) {
  const ears = pose === 'hungry' ? earsDown : earsUp;
  return `
  ${ears}
  <ellipse cx="100" cy="86" rx="42" ry="38" fill="${TAN}" stroke="${BLACK}" stroke-width="3"/>
  <path d="M72 58 Q100 40 128 58 Q118 72 100 70 Q82 72 72 58 Z" fill="${BLACK}"/>
  <ellipse cx="100" cy="104" rx="24" ry="17" fill="${CREAM}"/>
  <path d="M84 96 Q100 86 116 96 Q108 100 100 99 Q92 100 84 96 Z" fill="${BLACK}" opacity=".85"/>
  <ellipse cx="100" cy="98" rx="8" ry="5.5" fill="${BLACK}"/>
  ${eyes[pose] ?? eyes.normal}
  ${mouths[pose] ?? mouths.normal}`;
}

export function francesca(pose = 'normal', { size = 160, title = 'ฟรานเชสก้า' } = {}) {
  const belly = pose === 'over' ? 50 : 38;
  const headShift = pose === 'sniff' ? 'translate(0 22)' : '';
  const plate = pose === 'sniff' ? `
    <ellipse cx="100" cy="190" rx="46" ry="9" fill="#fff" stroke="${BLACK}" stroke-width="2.5"/>
    <ellipse cx="100" cy="188" rx="28" ry="4.5" fill="${CREAM}"/>` : '';
  return `
<svg class="francesca pose-${pose}" viewBox="0 0 200 200" width="${size}" height="${size}" role="img" aria-label="${title}">
  <title>${title}</title>
  <path class="fr-tail" d="M150 160 Q186 150 182 112" stroke="${TAN}" stroke-width="13" fill="none" stroke-linecap="round"/>
  <path class="fr-tail" d="M168 152 Q186 140 182 112" stroke="${BLACK}" stroke-width="7" fill="none" stroke-linecap="round"/>
  <ellipse cx="100" cy="158" rx="${pose === 'over' ? 62 : 52}" ry="${belly}" fill="${TAN}" stroke="${BLACK}" stroke-width="3"/>
  <path d="M58 140 Q100 116 142 140 Q148 128 140 122 Q100 104 60 122 Q52 128 58 140 Z" fill="${BLACK}"/>
  <ellipse cx="100" cy="${pose === 'over' ? 166 : 162}" rx="${pose === 'over' ? 34 : 24}" ry="${pose === 'over' ? 30 : 24}" fill="${CREAM}"/>
  <ellipse cx="74" cy="192" rx="14" ry="7" fill="${CREAM}" stroke="${BLACK}" stroke-width="2.5"/>
  <ellipse cx="126" cy="192" rx="14" ry="7" fill="${CREAM}" stroke="${BLACK}" stroke-width="2.5"/>
  ${plate}
  <g transform="${headShift}">${head(pose)}</g>
</svg>`;
}

export const POSE_MSG = {
  normal: (n) => `ฟรานเชสก้าพร้อมแล้ว วันนี้${n}กินอะไรดี`,
  hungry: (n) => `ฟรานเชสก้าหิวแล้ว ${n}ป้อนหน่อย`,
  happy:  (n) => `อิ่มพอดีเลย ฟรานเชสก้าภูมิใจใน${n}`,
  sniff:  ()  => 'ฟรานเชสก้ากำลังดมจานอยู่...',
  over:   ()  => 'ฟรานเชสก้าจุกนิดนึง พรุ่งนี้ค่อยว่ากันใหม่นะ',
};
