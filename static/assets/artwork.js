'use strict';
// Local vector artwork keeps small controls sharp at every screen scale.
const artwork = (() => {
  const scenes = {
    house: `<path fill="#f9ad41" d="M6 14l12-9 12 9v15q0 3-3 3H9q-3 0-3-3z"/><path fill="#e27a27" d="M2 15 15.5 3.7a4 4 0 0 1 5 0L34 15a2.1 2.1 0 0 1-2.7 3.2L18 7 4.7 18.2A2.1 2.1 0 0 1 2 15"/><path fill="#fff6e1" d="M14 32V22a4 4 0 0 1 8 0v10"/>`,
    clapperboard: `<rect x="3" y="12" width="30" height="20" rx="4" fill="#6686b0"/><path fill="#394e76" d="M3 13h30v5H3z"/><path fill="#bad1ee" d="M7 13h4l3 5h-4zm9 0h4l3 5h-4zm9 0h4l3 5h-4z"/><g transform="rotate(-12 3 13)"><path fill="#4d6895" d="M3 13V9q0-2 3-2h24q3 0 3 3v3z"/><path fill="#dce9f8" d="M10 7h4l-4 6H6zm9 0h4l-4 6h-4zm9 0h4l-4 6h-4z"/></g><path fill="#fff" d="M15 21q0-1 1-.5l6 4q1 .5 0 1l-6 3.8q-1 .5-1-.5z"/>`,
    moon: `<path fill="#9587c3" d="M17 4a14.6 14.6 0 1 0 15 19c.4-1.4-.4-1.8-1.6-1.4A12.5 12.5 0 0 1 18 5.5Q18.5 4 17 4"/><path fill="#7868ae" d="M6 11a14 14 0 0 0 24 15A15.7 15.7 0 0 1 6 11"/><path fill="#f2b64b" d="m26 1 1.8 5.2L33 8l-5.2 1.8L26 15l-1.8-5.2L19 8l5.2-1.8zm5 11 1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>`,
    'door-open': `<path fill="#467d72" d="M4 32V7q0-3 3-3h16q3 0 3 3v5h-3V7H8v22h15v-5h3v8z"/><path fill="#8cb7a6" d="M8 5 19 2v32L8 31z"/><circle cx="15" cy="19" r="1.3" fill="#fff"/><path d="M23 18h10m-4-4 4 4-4 4" fill="none" stroke="#467d72" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`,
  };
  function scene(key) {
    if (!Object.prototype.hasOwnProperty.call(scenes, key)) return '';
    return `<svg class="sceneArt" aria-hidden="true" viewBox="0 0 36 36">${scenes[key]}</svg>`;
  }
  // Each illustration has its own gradient id so room changes can never
  // bind a paint server to a different device.
  const devices = {
    lightbulb: [
      ['#ca8335', '#ffdc8d', '#f9bb54', '#cd7721'],
      `<path stroke="#655747" stroke-width="2" d="M32 0v17"/><rect x="27" y="10" width="10" height="13" rx="3" fill="#7e6549"/><circle cx="32" cy="45" r="10" fill="#ffd372"/><circle cx="32" cy="44" r="8" fill="#fff7ce"/><path d="M6 42C8 8 56 8 58 42Z" fill="url(#paint)"/><rect x="5" y="40" width="54" height="5" rx="2.5" fill="#db8731"/><ellipse cx="32" cy="44" rx="26" ry="2" fill="#ffebb0"/><path d="M14 36q1-9 12-14" stroke="#fffce7" stroke-width="3" stroke-linecap="round" fill="none" opacity=".55"/>`,
    ],
    lamp: [
      ['#bb8340', '#ffd99a', '#ffe0a0', '#c18a3a'],
      `<rect x="29" y="28" width="6" height="28" fill="#8d7857"/><rect x="15" y="54" width="34" height="5" rx="2" fill="#967d58"/><path d="M16 7h32l8 29H8z" fill="url(#paint)"/><ellipse cx="32" cy="36" rx="24" ry="2" fill="#fff2ce"/>`,
    ],
    'lamp-desk': [
      ['#fbb347', '#ffde8a', '#dd8a34'],
      `<path d="M29 55 12 33 34 11l6 5" stroke="#77756e" stroke-width="5" stroke-linejoin="round" fill="none"/><circle cx="12" cy="33" r="5" fill="#a19b8d"/><circle cx="12" cy="33" r="2" fill="#494740"/><rect x="11" y="53" width="36" height="6" rx="3" fill="#77756e"/><g transform="rotate(-36 43 23)"><rect x="39" y="3" width="8" height="16" rx="2" fill="#c77432"/><circle cx="43" cy="31" r="7" fill="#ffdd71"/><path d="M26 31L32 17Q35 9 43 9T54 17L60 31Z" fill="url(#paint)"/><ellipse cx="43" cy="31" rx="17" ry="1.5" fill="#fff0ac"/></g>`,
    ],
    blinds: [
      ['#97836f', '#d6c4ac', '#f2e4d1', '#b49e84'],
      `<rect x="2" y="5" width="60" height="3.2" rx="1.6" fill="#746454"/><path d="M6 8h52v47H6z" fill="#f4e7d7"/><path d="M9 9h46v45H9z" fill="#fffbf1"/><g fill="url(#paint)"><path d="M6 8h21q0 22-10 29l7 20H5z"/><path d="M38 8h20l1 49H40l7-20Q37 30 38 8z"/></g><path d="M13 9v47m7-47q-1 20-6 28l5 19M51 9v47M44 9q1 20 6 28l-5 19" fill="none" stroke="#89735c" stroke-width="2" opacity=".42"/><path d="M6 37h11m30 0h11" stroke-width="3.5" stroke="#94704a"/>`,
    ],
    'air-vent': [
      ['#ffffff', '#f4f6f8', '#e5ebef', '#bdc8ce'],
      `<rect x="1" y="11" width="62" height="32" rx="6" fill="url(#paint)" stroke="#c3cbd0"/><path d="M6 35h52l-2 6H8z" fill="#667985"/><path d="M5 36h54l-1 3H6z" fill="#bcc7cf"/><path d="M3 32h58" stroke="#a0acb8"/><rect x="28" y="19" width="8" height="2" rx="1" fill="#a5b0ba"/><circle cx="54" cy="26" r="1.8" fill="#6bcabd"/><path d="M17 47q0 6-5 8m20-8v11m15-11q0 6 5 8" stroke="#78bade" stroke-width="3" stroke-linecap="round" fill="none"/>`,
      true,
    ],
    tv: [
      ['#596474', '#374659', '#252d3d', '#111720'],
      `<path d="m17 49-5 6m35-6 5 6" stroke="#484849" stroke-width="3.8" stroke-linecap="round"/><rect x="1" y="10" width="62" height="40" rx="3" fill="#171a1c"/><rect x="3" y="12" width="58" height="35" rx="1" fill="url(#paint)"/><path fill="#ffffff13" d="M3 12h41L20 47H3z"/><circle cx="56" cy="48" r=".8" fill="#f69063"/>`,
      true,
    ],
    'person-standing': [
      ['#d8d7d3', '#fefdfa', '#f3f1ef', '#c3c1bd'],
      `<path d="M8 22a24 20 0 0 1 48 0v20a24 17 0 0 1-48 0z" fill="url(#paint)" stroke="#d4d2cf"/><ellipse cx="32" cy="24" rx="23" ry="20" fill="#fff" stroke="#edeae3"/><ellipse cx="32" cy="24" rx="17" ry="15" fill="#f2f0eb"/><circle cx="32" cy="50" r="2" fill="#61b59c"/>`,
    ],
    droplet: [
      ['#c1e9ff', '#84cdf8', '#4f9ed8', '#4586b5'],
      `<path fill="url(#paint)" d="M32 3S11 26 11 38a21 21 0 0 0 42 0C53 26 32 3 32 3z"/><path d="M26 22q-10 13-7 20" stroke="#fff9" stroke-width="4" stroke-linecap="round" fill="none"/>`,
    ],
    fan: [
      ['#a0afb2', '#e1ecec', '#f6fafb', '#acb8bd'],
      `<rect x="29" y="34" width="6" height="24" fill="url(#paint)"/><rect x="13" y="55" width="38" height="6" rx="3" fill="#c4ced1"/><circle cx="32" cy="26" r="23" fill="#e8f0f2" stroke="#bcc9d0" stroke-width="2"/>` +
        [0, 90, 180, 270]
          .map(deg => `<path transform="rotate(${deg} 32 26)" d="M32 26C7 15 42-8 34 24" fill="#9db4c0"/>`)
          .join('') +
        `<circle cx="32" cy="26" r="7" fill="url(#paint)"/>`,
    ],
  };
  function device(key, index) {
    if (!Object.prototype.hasOwnProperty.call(devices, key)) return '';
    const [colors, paths, vertical] = devices[key];
    const id = 'paint-' + index;
    return `<svg aria-hidden="true" class="object" viewBox="0 0 64 64">
      <defs><linearGradient id="${id}" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}">${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient></defs>
      ${paths.replaceAll('#paint)', '#' + id + ')')}</svg>`;
  }
  return { scene, device };
})();
