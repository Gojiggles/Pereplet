// Мини-игра для «Переплёта». Внешние библиотеки и файлы не требуются.
(() => {
  const symbols = ['☾', '✦', '☀'];
  const names = ['Луна', 'Звезда', 'Солнце'];
  const target = [2, 0, 1];
  const rings = [0, 1, 2];
  let moves = 0;
  document.documentElement.lang = 'ru';
  document.body.innerHTML = `
    <style>
      *{box-sizing:border-box}
      body{margin:0;text-align:center;background:radial-gradient(ellipse at top,#423363,#15152b 80%);color:#eeeafc;font:15px/1.5 system-ui,sans-serif;padding:16px}
      h2{font: bold 23px Georgia,serif;margin:0 0 6px;color:#ffdaa0}
      p{margin:2px auto;max-width:490px}
      #wheels{display:flex;justify-content:center;gap:14px;margin:17px auto}
      button{font:inherit;cursor:pointer;border-radius:9px;padding:.55em 1.3em;background:#735bc2;color:white;border:1px solid #b4a4ef66}
      #wheels button{width:clamp(58px,19vw,84px);aspect-ratio:1;padding:0;border-radius:50%;background:#1c1831;border:2px solid #cb9860;box-shadow:inset 0 0 0 5px #1c1831,inset 0 0 0 6px #91674a,0 0 16px #e3974a1a;color:#ffda95;font:37px Georgia,serif}
      button:hover{filter:brightness(1.28)}button:focus-visible{outline:2px solid white;outline-offset:3px}
      small{display:block;color:#c8bddf;margin-top:8px}
    </style>
    <h2>Замок смотрителя</h2>
    <p>Поверни диски в порядке, указанном на крышке.</p>
    <p>Солнце · Луна · Звезда</p>
    <div id="wheels"></div>
    <button id="check">Открыть ларец</button>
    <small id="turns">Нажимай на диски, чтобы сменить знак.</small>`;
  const wheels = document.getElementById('wheels');
  rings.forEach((_, i) => {
    const button = document.createElement('button');
    function draw() {
      button.textContent = symbols[rings[i]];
      button.setAttribute('aria-label', 'Диск ' + (i + 1) + ' · ' + names[rings[i]]);
    }
    button.onclick = () => {
      rings[i] = (rings[i] + 1) % symbols.length;
      document.getElementById('turns').textContent = 'Поворотов — ' + ++moves;
      draw();
    };
    draw();
    wheels.append(button);
  });
  document.getElementById('check').onclick = () => {
    const won = rings.every((v, i) => v === target[i]);
    const points = won ? Math.max(1, 106 - moves) : 0;
    Pereplet.finish(won ? 'win' : 'lose', points);
  };
})();
