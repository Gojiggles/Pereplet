// Procedural pixel landscapes for the bundled example. Rasterised when making the demo.
function vista(n, phase = 0) {
  let seed = 31 + n,
    r = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  let c = document.createElement('canvas');
  c.width = 420;
  c.height = 152;
  const g = c.getContext('2d'),
    rect = (x, y, w, h, k) => {
      g.fillStyle = k;
      g.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
    };
  const [top, end, sun, far, mid, front, dark, light] = [
    ['#61549d', '#ffb677', '#ffeda3', '#ab7194', '#744f85', '#39385e', '#1c213c', '#ffcb78'],
    ['#26646e', '#b6e7b1', '#f9edb6', '#69aa94', '#387576', '#1b4a51', '#102d39', '#ffaf54'],
    ['#202d6c', '#81bde0', '#d3f4ff', '#547db2', '#375390', '#233467', '#101e40', '#9cdaf6'],
    ['#573c91', '#eda2da', '#ffe5eb', '#a76ebe', '#704e99', '#412e68', '#201e43', '#efadf5'],
    ['#c35360', '#ffcb6a', '#ffffba', '#e48858', '#ac5559', '#733953', '#382642', '#ffe787'],
  ][n];
  let grad = g.createLinearGradient(0, 0, 0, 108);
  grad.addColorStop(0, top);
  grad.addColorStop(1, end);
  rect(0, 0, 420, 152, grad);
  function orb(x, y, r, k) {
    for (let i = -r; i <= r; i++) {
      let d = Math.sqrt(r * r - i * i);
      rect(x - d, y + i, 2 * d + 1, 1, k);
    }
  }
  let sx = [263, 140, 181, 240, 206][n];
  for (let j = 50; j >= 15; j -= 5) orb(sx, 54, j, sun + '0a');
  orb(sx, 54, n === 4 ? 30 : 15, sun);
  for (let i = 0; i < 130; i++) rect(420 * r(), r() * 70, 1, 1, sun + '99');
  for (let i = 0; i < 28; i++) {
    let x = 420 * r(),
      y = r() * 60 + 18;
    for (let j = 0; j < 7; j++) rect(x + r() * 50, y + r() * 6, 1 + r() * 37, 1 + r() * 3, sun + '24');
  }
  function pine(x, y, h, col) {
    rect(x - h * 0.016, y - h, h * 0.038, h, col);
    for (let i = 0; i < h * 0.91; i += 1) {
      let w = (i * 0.12 + 1) * (0.4 + 0.6 * r()) * (1 + (i % 9) / 12);
      rect(x - w, y - h + i, w * 2, 2, col);
    }
  }
  function layer(y, col, amp, freq, trees) {
    let v = 0,
      w = r() * 9;
    for (let x = 0; x < 420; x++) {
      v = (v + (r() - 0.5) * 3) * 0.97;
      let a = y + Math.sin(x * freq + w) * amp + Math.cos(x * 0.084) * amp * 0.29 + v;
      rect(x, a, 1, 170, col);
      if (trees && r() < 0.21) pine(x, a + 5, trees * (0.34 + r()), col);
    }
  }
  layer(83, far, 17, 0.035);
  layer(96, mid, 12, 0.04, 10);
  function tower(x, y, w, col) {
    rect(x - w / 2, y, w, 126 - y, col);
    for (let i = 0; i < w * 1.5; i++) rect(x - i * 0.43, y - w * 1.5 + i, i * 0.86, 2, col);
    rect(x, y - w * 1.5 - 7, 1, 11, col);
    rect(x + 1, y - w * 1.5 - 6, 6, 3, light);
    for (let j = y + 5; j < 110; j += 12)
      for (let a = x - w * 0.28; a < x + w * 0.4; a += 5) if (r() < 0.55) rect(a, j, 2, 4, light);
  }
  if (n === 0 || n === 4) {
    tower(n === 0 ? 160 : 210, 54, 18, front);
    tower(n === 0 ? 145 : 195, 74, 13, front);
    tower(n === 0 ? 175 : 225, 68, 12, front);
    rect(n === 0 ? 145 : 195, 83, 30, 40, front);
  }
  if (n === 3) {
    for (let x of [168, 252]) tower(x, 56, 29, front);
    rect(174, 67, 76, 50, front);
    orb(210, 91, 16, light);
    rect(194, 92, 33, 25, light);
    for (let i = 0; i < 11; i++) rect(180 + i * 6, 61, 4, 7, front);
  }
  layer(114, front, 5, 0.046, 12);
  for (let i = 0; i < 44; i++) {
    let w = 4 + i * 0.85;
    rect(210 - w + Math.sin(i * 0.125) * 10, 110 + i, w * 2, 1, mid);
    rect(210 - w + Math.sin(i * 0.125) * 10 + r() * w, 110 + i, r() * w, 1, far);
  }
  if (n === 1) {
    for (let j = 0; j < 38; j++) {
      rect(166 - j, 82 + j, j * 2, 1, '#d68445');
      rect(166 - j, 82 + j, j * 0.84, 1, '#ffc169');
      rect(166 - j * 0.65, 82 + j, j * 0.74, 1, dark);
    }
    for (let i = 20; i > 0; i--) orb(237, 119, i, light + '14');
    for (let j = 0; j < 20; j++) rect(234 + r() * 8, 122 - j * r(), 2, 5, j % 2 ? light : sun);
  }
  if (n === 2) {
    for (let x of [142, 282]) {
      rect(x, 66, 15, 53, front);
      rect(x - 3, 63, 21, 7, front);
      rect(x + 6, 78, 3, 14, light);
      rect(x + 3, 83, 9, 3, light);
    }
  }
  for (let i = 0; i < 90; i++) {
    let x = r() * 136;
    let h = (136 - x) * r() * 0.85 + 30;
    pine(r() > 0.5 ? x : 420 - x, 128 + r() * 26, h, dark);
  }
  for (let i = 0; i < 480; i++) {
    let x = r() * 420,
      y = 138 + Math.sin(x * 0.04) * 4 + r() * 20;
    rect(x, y, 4 + r() * 12, 17, dark);
  }
  for (let i = 0; i < 46; i++) rect(420 * r(), 70 + 75 * r(), 1 + r(), 1, light);
  if (n === 1) {
    // Flame tongues and embers share a periodic clock, so the loop is seamless.
    const t = phase * 2 * Math.PI;
    for (let x = -7; x <= 7; x++) {
      let h =
        (8 - Math.abs(x)) * (1.8 + 0.45 * Math.sin(3 * t + x * 0.55) + 0.4 * Math.cos(4 * t - x * 1.2));
      for (let j = 0; j < h; j++) {
        rect(
          237 + x + Math.sin(2 * t - j * 0.2) * j * 0.14,
          121 - j,
          1.6,
          1,
          j / h < 0.54 ? sun : light
        );
      }
    }
    for (let j = 0; j < 27; j++) {
      const f = (j * 0.618 + phase) % 1;
      rect(
        236 + 7 * Math.sin(j * 15) + Math.sin(t + j) * 8 * f,
        111 - f * 47,
        1,
        2,
        light + (f < 0.65 ? 'ef' : '88')
      );
    }
    for (let i = 0; i < 13; i++) rect(20 + i * 31, 75 + Math.sin(t + i) * 7, 2, 2, sun);
  }
  if (n === 4) {
    const t = phase * 2 * Math.PI;
    const lightAt = (x, y, k) => {
      g.globalAlpha = k;
      const glow = g.createRadialGradient(x, y, 0, x, y, 26);
      glow.addColorStop(0, '#fff5ac');
      glow.addColorStop(0.36, '#ffc04399');
      glow.addColorStop(1, '#ff670000');
      rect(x - 26, y - 26, 52, 52, glow);
      orb(x, y, 2, '#ffffdb');
      g.globalAlpha = 1;
    };
    lightAt(210, 35, 0.6 + 0.4 * Math.cos(t * 3));
    for (let i = 0; i < 10; i++)
      lightAt(96 + i * 25, 122 + Math.sin(i * 3.4) * 7, Math.pow(0.5 + 0.5 * Math.cos(t - i * 0.48), 5));
    for (let i = 0; i < 13; i++) {
      let x = (phase * 420 + i * 31) % 420,
        y = 23 + (i % 4) * 6 + Math.sin(t + i) * 3;
      let a = Math.sin(8 * t + i) * 3;
      g.strokeStyle = front;
      g.beginPath();
      g.moveTo(x - 4, y - a);
      g.lineTo(x, y);
      g.lineTo(x + 4, y - a);
      g.stroke();
    }
  }
  return c.toDataURL('image/png');
}
