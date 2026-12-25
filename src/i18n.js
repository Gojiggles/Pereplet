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
    uiLang === 'en' ? 'Pereplet 2.1.4 · Text RPG editor' : 'Переплёт 2.1.4 · Конструктор текстовых RPG';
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
          '</button>',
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
          '</select>',
      ),
      wrap(
        tr('Язык интерфейса игры'),
        '<select id="gameLanguage"' +
          bind((e) => edit(() => (P.language = e.value)), 'change') +
          '>' +
          opts(languages, P.language) +
          '</select>',
      ),
    ) +
    hint(
      tr(
        'Язык редактора сохраняется в браузере. Язык игры применяется к системным надписям в тесте и экспорте. Тексты проекта не переводятся.',
      ),
    )
  );
}
