const escapeHTML = (x) =>
  String(x).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
function compile(P, mode = 'html') {
  const errors = check(P).filter((x) => !x.warn);
  if (errors.length) throw Error(errors[0].msg);
  const esc = escapeHTML,
    { bg, fg, btn, size } = P.theme;
  const lum = [1, 3, 5].reduce(
    (n, x, i) =>
      n + [0.2126, 0.7152, 0.0722][i] * Math.pow(parseInt(btn.slice(x, x + 2), 16) / 255, 2.2),
    0,
  );
  const css =
    ':root{--bg:' +
    bg +
    ';--fg:' +
    fg +
    ';--btn:' +
    btn +
    ';--on:' +
    (lum > 0.185 ? '#111' : 'white') +
    ';--fs:' +
    size +
    'px}\n' +
    GAME_CSS;
  // Embed as inert JSON, never evaluate authored strings as wiki or JavaScript.
  const json = JSON.stringify(P)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
  const dict = JSON.stringify(P.language === 'en' ? GAME_EN : {}).replaceAll('<', '\\u003c');
  const code =
    '(function(words){' +
    panelSizer.toString() +
    ';' +
    sha256.toString() +
    ';const tr=s=>Object.prototype.hasOwnProperty.call(words,s)?words[s]:s;(' +
    player.toString() +
    ')(' +
    json +
    ',' +
    rules.toString() +
    ');})(' +
    dict +
    ');';
  const passage = (s) => 'Scene_' + s.id;

  const start = by(P.scenes, P.start);
  if (mode === 'twee') {
    const info = {
      ifid: P.ifid,
      format: 'SugarCube',
      'format-version': FORMAT.version,
      start: passage(start),
    };
    return (
      ':: StoryTitle\n' +
      P.title +
      '\n\n:: StoryData\n' +
      JSON.stringify(info, null, 2) +
      '\n\n:: Style [stylesheet]\n' +
      css +
      '\n\n:: Logic [script]\n' +
      code +
      '\n\n' +
      P.scenes
        .map(
          (s) =>
            ':: ' +
            passage(s) +
            ' {"position":"' +
            Math.round(s.x) +
            ',' +
            Math.round(s.y) +
            '"}\n<<rpgscene>>',
        )
        .join('\n\n')
    );
  }
  const title = esc(mode === 'preview' ? 'Test-' + P.ifid : P.title)
    .replaceAll('\\', '&#92;')
    .replaceAll('\u2028', '&#8232;')
    .replaceAll('\u2029', '&#8233;');
  const data =
    '<tw-storydata name="' +
    title +
    '" startnode="' +
    (P.scenes.indexOf(start) + 1) +
    '" creator="Pereplet" creator-version="2.1.4" ifid="' +
    P.ifid +
    '" format="SugarCube" format-version="' +
    FORMAT.version +
    '" options="" hidden>' +
    '<style role="stylesheet" id="twine-user-stylesheet" type="text/twine-css">' +
    css +
    '</style>' +
    '<script role="script" id="twine-user-script" type="text/twine-javascript">' +
    code +
    '<\/script>' +
    P.scenes
      .map(
        (s, i) =>
          '<tw-passagedata pid="' +
          (i + 1) +
          '" name="' +
          passage(s) +
          '" tags="" position="' +
          Math.round(s.x) +
          ',' +
          Math.round(s.y) +
          '" size="100,100">&lt;&lt;rpgscene&gt;&gt;</tw-passagedata>',
      )
      .join('') +
    '</tw-storydata>';
  return FORMAT.source
    .replace(/{{STORY_(NAME|DATA)}}/g, (_, k) => (k === 'NAME' ? title : data))
    .replace('<head>', () => '<head>\n<!--\n' + LICENSE + '\n-->');
}
