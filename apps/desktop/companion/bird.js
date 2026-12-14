// Original Pico artwork. All poses share a 228 by 210 logical canvas.
function drawBird(ctx, mode, { blink, waving, flying, glance }) {
  const c = ctx,
    ink = '#203456',
    cream = '#fffbeb',
    blue = '#427aed',
    gold = '#ffbd50';
  c.setTransform(2, 0, 0, 2, 0, 0);
  c.clearRect(0, 0, 228, 210);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  function paint(p, fill, line = ink, w = 3.2) {
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (line) {
      c.strokeStyle = line;
      c.lineWidth = w;
      c.stroke(p);
    }
  }
  const path = (d, ...a) => paint(new Path2D(d), ...a);
  const oval = (x, y, rx, ry, f, l = ink, w, r = 0) => {
    const p = new Path2D();
    p.ellipse(x, y, rx, ry, r, 0, Math.PI * 2);
    paint(p, f, l, w);
  };
  const waiting = mode === 'approval' || mode === 'question',
    err = mode === 'error',
    ok = mode === 'completed' || waving;
  const work = mode === 'running' && !waving && !flying,
    sleep = mode === 'sleep' && !waving && !flying;
  oval(112, 192, 55, 5, 'rgba(51,75,112,.13)', null);
  c.save();
  if (ok) c.translate(0, -6);
  if (sleep) c.translate(0, 3);
  oval(91, 181, 13, 7, gold, ink, 3, -0.11);
  oval(133, 181, 13, 7, gold, ink, 3, 0.1);
  path('M89 126Q64 132 36 118L43 132L30 137Q54 152 88 139Z', '#fc6c4d');
  path('M81 132Q58 155 78 171Q88 182 113 181Q151 182 153 158Q153 139 134 127Z', '#779eec');
  oval(112, 159, 25, 20, cream, null);
  if (flying) {
    path('M82 144Q38 94 24 116Q28 144 82 155Z', blue);
    path('M140 144Q184 94 198 116Q194 144 140 155Z', blue);
  } else {
    path('M80 138C67 133 51 153 60 161C70 166 83 154 85 147Z', blue);
    if (waiting || ok) path('M141 136Q147 116 162 111C178 108 174 144 147 153Z', blue);
    else path('M141 137C155 132 169 152 161 161C151 167 137 156 136 148Z', blue);
  }
  path('M77 121Q70 132 81 139Q110 150 143 139Q153 135 146 121Z', '#ff7956');
  path('M85 134L79 156L88 154L95 159L102 140Z', '#ff7956');
  path('M109 151L113 159L121 162L113 165L109 172L106 165L98 162L106 159Z', gold, ink, 2);
  c.save();
  c.translate(110, 107);
  c.rotate(waiting ? -0.112 : err ? 0.11 : sleep ? 0.15 : 0);
  c.translate(-110, -107);
  path('M47 90C34 64 53 26 89 19Q108 13 132 19C163 23 186 52 177 91Z', blue);
  path('M47 74Q47 28 102 19Q73 29 67 66Z', '#80b7ff', null);
  path('M100 17L115 16Q103 31 106 52L98 53Q94 30 100 17Z', '#a2d6ff', null);
  path('M47 64Q98 48 177 61L180 78Q110 65 44 83Z', '#274775');
  oval(48, 91, 16, 22, blue);
  oval(174, 91, 16, 22, blue);
  path(
    'M48 94C48 72 67 51 92 57Q107 63 111 66Q126 51 148 58C179 68 185 111 157 125C140 136 75 137 58 120Q48 111 48 94Z',
    cream,
  );
  path('M58 116Q106 135 162 118Q140 135 90 130Q67 128 58 116Z', '#f4ddba', null);
  for (const x of [77, 145]) {
    oval(x, 106, 10, 5, '#ffba9a', null);
    const ex = (x === 77 ? 85 : 137) + glance;
    if (ok || sleep || blink)
      path(sleep || blink ? 'M' + (ex - 7) + ' 94q7 8 14 0' : 'M' + (ex - 7) + ' 94q7 -12 14 0', null, ink, 4);
    else {
      oval(ex, 92, waiting ? 6.5 : 5.5, waiting ? 10 : 8, ink, null);
      oval(ex - 1.5, 89, 2, 2.4, 'white', null);
      if (err) path('M' + (ex - 7) + ' ' + (ex < 100 ? 81 : 74) + 'l14 ' + (ex < 100 ? -7 : 7), null, ink, 3.2);
    }
  }
  path('M101 102Q111 93 121 102Q111 115 101 102Z', gold, ink, 2.7);
  path('M95 44Q114 36 126 45L126 53Q111 47 95 54Z', gold);
  for (const [x, a] of [
    [79, -0.2],
    [143, 0.2],
  ]) {
    c.save();
    c.translate(x, 45);
    c.rotate(a);
    oval(0, 0, 25, 20, '#ffc15c');
    oval(0, 0, 19, 14, '#28496e', ink, 2.5);
    path('M-17 2Q-15 -13 4 -12L-6 7Q-14 7 -17 2Z', '#70cfea', null);
    path('M-11 -4L-6 -7', null, 'white', 3);
    c.restore();
  }
  c.restore();
  if (work) {
    path('M76 147L149 147L143 181L82 181Z', '#a0c6fc');
    path('M76 181H150', null, ink, 4);
    path('M112 154L115 161L122 164L115 166L112 173L109 166L102 164L109 161Z', cream, null);
  }
  if (ok || waiting) {
    path('M187 23Q188 36 199 39Q188 40 187 53Q185 41 175 39Q186 36 187 23Z', gold, ink, 2.2);
    if (ok) path('M31 57L34 65L43 68L34 71L31 79L28 71L20 68L28 65Z', gold, ink, 2);
  }
  if (err) path('M179 33Q163 52 179 54Q195 52 179 33Z', '#95dafa', ink, 2.5);
  if (sleep) {
    path('M176 44h11l-11 12h11M193 22h15l-15 16h15', null, '#6687cb', 3);
  }
  c.restore();
}
