// Small inline HUD glyphs, independent of the system emoji and icon fonts.
const paths = {
  audio: 'M3 8h4l5-4v16l-5-4H3zm13 1a5 5 0 010 6m3-9a9 9 0 010 12',
  mute: 'M3 8h4l5-4v16l-5-4H3zm13 1 5 6m0-6-5 6',
  pause: 'M7 5h3v14H7zm7 0h3v14h-3z',
  play: 'M7 4l12 8-12 8z',
  lock: 'M12 2v5m0 10v5M2 12h5m10 0h5M4 12a8 8 0 1016 0 8 8 0 10-16 0',
  jump: 'M4 13l8-8 8 8M4 20l8-8 8 8',
  cross: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  bolt: 'M14 2H8L5 13h6l-2 9L20 9h-7z',
  hills: 'M1 19L10 5l4 6 3-3 6 11zM6 14l4-3 3 2-3-5z',
}
export function icon(name: keyof typeof paths) {
  const fill = ['pause', 'play', 'bolt', 'cross', 'hills'].includes(name)
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24"><path fill-rule="evenodd" fill="' +
    (fill ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="' +
    (fill ? 0.8 : 2.2) +
    '" stroke-linejoin="round" stroke-linecap="round" d="' +
    paths[name] +
    '"/></svg>'
  )
}
export const moves = {
  dash: {
    name: '闪避',
    key: 'Shift',
    tint: '#51f2ce',
    path: `<path d="m1 23 28-4-5 5zm-2 8 21-4-3 4zm5 6 18-4-4 4zM9 51l20-16 6 3-6 5z"/>
    <path d="m8 44 16-13 10-10-9 1 6-5 13-1 5 6-2 9 11-3-5 6-12 2-1-8-7 7 9 6-4 11-9 8 5-15-14-5z"/>
    <path d="M44 13q4-9 12-7l3 3-5 8-6 1z"/>`,
  },
  punch: {
    name: '连击',
    key: '左键',
    tint: '#ffca31',
    path: `<path d="m6 20 7-6 10 17-8 6-7-9zm10-8 8-4 9 17-8 5zm11-5 9-3 8 16-9 5zm13-2 9 1 8 14-6 6-6-9z"/>
    <path d="m16 39 11-7 6 7-6-9 11-6 8 11-5-12 3-1 7 9 7-7-1 10-11 12-29 12-7-13z"/>
    <path d="m4 45 3-10 5 4zM22 60l24-11-1 7z"/>`,
  },
  shot: {
    name: '能量弹',
    key: '右键',
    tint: '#47dfff',
    path: `<circle cx="41" cy="23" r="12"/><path d="M16 41 4 44l23-31Q34 1 52 6 37 5 29 19L6 55l29-19Q55 42 60 16q4 22-22 27L7 60l10-11-15 6zm-9-6 8-18 8-5zm21 21 17-12 7-1z"/>`,
  },
  burst: {
    name: '爆气',
    key: 'Q',
    tint: '#dd8bff',
    path: `<path d="M4 46 0 21l17 13L10 8l17 16L34 0l5 23 18-15-9 25 16-7-8 21-8 5 6-14-14 7 7-24-11 14-3-18-5 18-10-12 4 21-14-8 6 15z"/>
    <path d="m31 28 4 13 7-7-3 12 15 10-19-5-5 11-4-11-17 4 14-10-1-9 7 6z"/>`,
  },
}
