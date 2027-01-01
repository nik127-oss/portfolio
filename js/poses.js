/* Where the camera and the lamp are in each picture, on a wide screen and on a tall one, and what moves.
   m is what the visitor does: x, y = the pointer (-1..1), p = how far the section has been scrolled (0..1), t = seconds it has been playing. */
const mix = (a, b, k) => Array.isArray(a) ? a.map((v, i) => mix(v, b[i], k)) : a + (b - a) * k;
const step = (a, b, x) => { const k = Math.min(Math.max((x - a) / (b - a), 0), 1); return k * k * (3 - 2 * k); };
const unit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

// the lamp goes where the pointer goes, and the camera leans a little the same way
function follow(s, m, side, deep, lean = .02) {
  const [fx, fy] = unit(s.at[0] - s.eye[0], s.at[1] - s.eye[1]), d = Math.hypot(...s.at.map((v, i) => v - s.eye[i])) * lean;
  if (s.lamp && side) s.lamp = [s.lamp[0] + fy * m.x * side + fx * -m.y * deep, s.lamp[1] - fx * m.x * side + fy * -m.y * deep, s.lamp[2]];
  s.eye = [s.eye[0] + fy * m.x * d, s.eye[1] - fx * m.x * d, s.eye[2] - m.y * d * .5];
  return s;
}

const CHIP = { size: [836.5, 767], q: [1, 1, 1, 1] }, BOARD = { size: [60.63, 45.71], lampC: [1, .95, .88], rim: [.02, .03, .05] };
const WHOLE = { aper: .012, blur: .02, lampS: [26, 10], lampA: .35, lampI: 2.6, amb: .02, glow: .10, lamp: [14, 62, 46], focus: [30, 16, 0] };

export const POSES = {
  wires: { scene: 'chip', base: { ...CHIP, aper: .028, blur: .03, lampS: [40, 130], lampA: .25, lampI: 3.1, amb: .012, glow: .12, rim: [.03, .05, .10] },
    wide: { ratio: 16 / 9, eye: [170, 570, 104], at: [322, 425, 60], focus: [322, 424, 20], fov: 34, lamp: [455, 345, 220] },
    tall: { ratio: 9 / 16, eye: [215, 580, 112], at: [330, 440, 62], focus: [345, 424, 20], fov: 50, lamp: [440, 360, 220], aper: .018, blur: .024 },
    move(s, m) { s.focus = mix(s.focus, [430, 322, 20], step(.12, .8, m.p)); return follow(s, m, 170, 130, .035); } },

  cache: { scene: 'cache', base: { aper: .030, blur: .03, lampS: [7, 2], lampA: .3, lampI: 1.6, lampC: [.8, .9, 1], amb: .012, glow: .22, q: [9, 46, 0, 0] },
    wide: { ratio: 16 / 9, eye: [6, -7, 6], at: [13.4, 9, -.6], focus: [11.4, 3.6, 0], fov: 32, lamp: [17, 20, 13] },
    tall: { ratio: 4 / 5, eye: [6, -7, 6], at: [13, 7, -1.6], focus: [11, 3, 0], fov: 38, lamp: [17, 20, 13] },
    rest: { p: .5 }, move(s, m) { s.p = [.02 + .76 * m.p, 0, 0, 0]; return follow(s, m, 7, 5, .03); } },

  bands: { scene: 'bands', base: { aper: .02, blur: .025, lampI: 1.2, lamp: [-4, -6, 7], glow: .14 },
    wide: { ratio: 16 / 9, eye: [3.9, -6.4, 3.0], at: [1.40, -.10, .13], focus: [.8, -1, .75], fov: 28 },
    tall: { ratio: 4 / 5, eye: [3.6, -6.2, 2.9], at: [0, -.12, -.18], focus: [.8, -1, .6], fov: 30.5 },
    move(s, m) { s.p = [.52 + .40 * m.x, 0, 0, 0]; return follow(s, m, 0, 0, .05); } },

  stages: { scene: 'stages', plays: true, base: { aper: .008, blur: .02, glow: .22 },
    wide: { ratio: 16 / 9, eye: [-7.8, -12.6, 4.2], at: [.85, 0, 1.38], focus: [.4, 0, .7], fov: 28.5 },
    tall: { ratio: 4 / 5, eye: [-8.6, -7.4, 5.0], at: [1.0, .1, .30], focus: [1.4, 0, .7], fov: 46.5, aper: .005 },
    move(s, m) { s.p = [12 + m.t / 1.7, 0, 0, 0]; return follow(s, m, 0, 0, .05); } },

  // the layers come down one after the other as the visitor scrolls
  die: { scene: 'chip', base: { ...CHIP, aper: .010, blur: .02, lampS: [260, 60], lampA: .35, lampI: 2.6, amb: .03, glow: .12, rim: [.05, .08, .16] },
    wide: { ratio: 16 / 9, eye: [980, -760, 1100], at: [162, 256, -40], focus: [470, 260, 40], fov: 36.5, lamp: [330, 820, 620] },
    tall: { ratio: 4 / 5, eye: [980, -760, 1100], at: [412, 319, -18], focus: [470, 260, 40], fov: 49.1, lamp: [330, 820, 620] },
    rest: { p: 1 }, steps: [0, .56, 1],
    move(s, m) { const p = m.p, turn = (1 - p) * .22, c = [418, 383], dx = s.eye[0] - c[0], dy = s.eye[1] - c[1];
      s.eye = [c[0] + dx * Math.cos(turn) - dy * Math.sin(turn), c[1] + dx * Math.sin(turn) + dy * Math.cos(turn), s.eye[2]];
      s.q = [step(.06, .20, p), step(.17, .32, p), step(.29, .43, p), step(.40, .54, p)]; s.p = [step(.60, .88, p), 1, 0, 0]; s.lampI = mix(3.6, 2.6, step(.5, .9, p)); return follow(s, m, 340, 300, .03); } },

  // from the name in the corner to the whole board
  board: { scene: 'board', base: { ...BOARD, aper: .024, blur: .03, lampS: [13, 4], lampA: .2, lampI: 3.4, amb: .010, glow: .10 },
    wide: { ratio: 16 / 9, eye: [8.6, -12, 11], at: [13.6, 12.5, 1.2], focus: [9, 4.6, 0], fov: 37, lamp: [21, 36, 17] },
    tall: { ratio: 4 / 5, eye: [6.6, -15, 14.5], at: [10.2, 8.6, 0], focus: [9, 4.6, 0], fov: 46, lamp: [18, 36, 18] },
    end: { wide: { ...WHOLE, eye: [58, -46, 72], at: [41.9, 20.6, 0], fov: 37 }, tall: { ...WHOLE, eye: [52, -52, 84], at: [29, 18.7, -1.7], fov: 45.8 } },
    steps: [0, 1],
    move(s, m, shape) { const e = this.end[shape], k = step(.14, .86, m.p); for (const n in e) s[n] = mix(s[n], e[n], n === 'eye' ? k * k * .35 + k * .65 : k); return follow(s, m, mix(13, 26, k), mix(11, 24, k), .03); } },

  radar: { scene: 'radar', plays: true, base: { aper: .012, blur: .02, lampI: 0, glow: .30 },
    wide: { ratio: 16 / 9, eye: [-1.6, -8.6, 5.6], at: [-2.25, .45, 0], focus: [0, .4, 0], fov: 37 },
    tall: { ratio: 4 / 5, eye: [-.6, -8.4, 7.0], at: [0, .1, 0], focus: [0, .4, 0], fov: 52 },
    move(s, m) { const a = 1.15 + m.t * .8, i = [2.135, .906, -2.929, -1.319].map(at => .22 + .78 * Math.exp(-.55 * ((a - at) % 6.28319 + 6.28319) % 6.28319)); s.p = [a % 6.28319, i[0], i[1], i[2]]; s.q = [i[3], 0, 0, 0]; return follow(s, m, 0, 0, .05); } },

  latch: { scene: 'latch', draws: 2.6, base: { aper: .018, blur: .025, glow: .20 },
    wide: { ratio: 16 / 9, eye: [-3.6, -7.4, 3.4], at: [1.0, 0, .60], focus: [1.8, -.6, 1.2], fov: 31.5 },
    tall: { ratio: 4 / 5, eye: [-3.4, -7.6, 3.4], at: [1.7, 0, 1.15], focus: [1.8, -.6, 1.2], fov: 40 },
    rest: { t: 9 }, move(s, m) { s.p = [mix(-5, 14, step(0, 2.6, m.t)), 9, 0, 0]; return follow(s, m, 0, 0, .09); } },

  // the end of the page: under the power lines
  end: { scene: 'chip', base: { ...CHIP, aper: .030, blur: .03, lampS: [60, 150], lampA: .4, lampI: 2.4, amb: .010, glow: .14, rim: [.03, .05, .10], p: [1, 0, 0, 0] },
    wide: { ratio: 16 / 9, eye: [120, 60, 190], at: [330, 300, 70], focus: [260, 220, 70], fov: 36, lamp: [470, 480, 260] },
    tall: { ratio: 4 / 5, eye: [120, 60, 190], at: [330, 300, 70], focus: [260, 220, 70], fov: 44, lamp: [470, 480, 260] },
    move(s, m) { return follow(s, m, 200, 160, .03); } },

  spin: { scene: 'spin', plays: true, small: true, base: { aper: .012, blur: .02, lampS: [1.6, .7], lampA: .3, lamp: [-2.2, -1.5, 5.2], lampI: 1.6, lampC: [.85, .92, 1], glow: .24 },
    wide: { ratio: 4 / 3, eye: [1.2, -6.4, 2.4], at: [0, 0, .90], focus: [0, -.7, 1.2], fov: 24 },
    move(s, m) { s.p = [.52 - .44 * Math.cos(2.035 + m.t * .55), m.t * .18, 0, 0]; return follow(s, m, 2, 1, .05); } },

  mos2: { scene: 'mos2', small: true, base: { aper: .030, blur: .03, lampS: [1.5, 1], lamp: [.3, .9, 4.2], lampI: 1.9, amb: .006, glow: .18, rim: [.02, .05, .14] },
    wide: { ratio: 4 / 3, eye: [1.6, -6.0, 3.4], at: [.3, .6, 0], focus: [.3, -.1, .4], fov: 27 },
    move(s, m) { return follow(s, m, 1.7, 2.6, .03); } },
};

const REST = { x: 0, y: 0, p: 0, t: 0 };
// everything the renderer needs for one frame
export function frame(name, shape, m = {}) { const P = POSES[name], k = P[shape] ? shape : 'wide'; return P.move({ ...P.base, ...P[k] }, { ...REST, ...P.rest, ...m }, k); }
