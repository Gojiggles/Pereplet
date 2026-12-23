// The editor preference belongs to the browser. P.language belongs to the game.
const UI_KEY = 'pereplet.ui.language';
const EN = { ...GAME_EN, ...UI_EN };
let uiLang = 'ru';
try {
  if (localStorage.getItem(UI_KEY) === 'en') uiLang = 'en';
} catch {}
function tr(s) {
  return uiLang === 'en' && Object.hasOwn(EN, s) ? EN[s] : s;
}
function objectName(o) {
  return o?.system ? tr(o.name) : o?.name;
}
function localizeDocument() {
  document.documentElement.lang = uiLang;
  document.title =
    uiLang === 'en' ? 'Pereplet 1.5 · Text RPG editor' : 'Переплёт 1.5 · Конструктор текстовых RPG';
}
localizeDocument();
function setLanguage(lang) {
  if (!['ru', 'en'].includes(lang) || lang === uiLang) return;
  uiLang = lang;
  try {
    localStorage.setItem(UI_KEY, lang);
  } catch {}
  localizeDocument();
  $('#toast').hidden = true;
  render();
}
const languages = [
  ['ru', 'Русский'],
  ['en', 'English'],
];
function languageButtons() {
  return (
    '<div class="langSwitch" role="group" aria-label="' +
    tr('Язык редактора') +
    '">' +
    languages
      .map(
        ([code, title]) =>
          '<button type="button" lang="' +
          code +
          '" title="' +
          title +
          '" aria-label="' +
          title +
          '" aria-pressed="' +
          (uiLang === code) +
          '"' +
          bind(() => setLanguage(code)) +
          '>' +
          code.toUpperCase() +
          '</button>'
      )
      .join('') +
    '</div>'
  );
}
function languageSettings() {
  return (
    row(
      wrap(
        tr('Язык редактора'),
        '<select id="editorLanguage"' +
          bind((e) => setLanguage(e.value), 'change') +
          '>' +
          opts(languages, uiLang) +
          '</select>'
      ),
      wrap(
        tr('Язык интерфейса игры'),
        '<select id="gameLanguage"' +
          bind((e) => edit(() => (P.language = e.value)), 'change') +
          '>' +
          opts(languages, P.language) +
          '</select>'
      )
    ) +
    hint(
      tr(
        'Язык редактора сохраняется в браузере. Язык игры применяется к системным надписям в тесте и экспорте. Тексты проекта не переводятся.'
      )
    )
  );
}
// Only translate our bundled example, once on opening. Never scan a user project for strings.
function exampleProject() {
  const copy = clone(DEMO);
  if (uiLang === 'en') {
    const visit = (o) => {
      if (!o || typeof o !== 'object' || o.system) return;
      for (const [key, value] of Object.entries(o)) {
        if (key === 'data') continue;
        if (typeof value === 'string' && Object.hasOwn(DEMO_EN, value)) o[key] = DEMO_EN[value];
        else visit(value);
      }
    };
    visit(copy);
    copy.language = 'en';
    // Give the translated demo its own browser save slot.
    copy.ifid = '3BBBC193-80B1-420C-87BF-1A5144A75C85';
    const runes = copy.assets.find((a) => a.id === 'rrunes');
    if (runes && EN_RUNES) Object.assign(runes, EN_RUNES);
  }
  return copy;
}
