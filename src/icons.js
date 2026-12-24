// 24px line icons
const paths = {
  characters: 'M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21v-2a8 6 0 0 1 16 0v2z',
  stores: 'M3 9V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v14H3zM3 10h18M10 10v4h4v-4',
  folder: 'M3 6h7l2 2h9v12H3zM3 10h18',
  assets: 'M3 5h7l2 2h9v13H3zM6 16l4-4 3 3 2-2 3 3M16 10h1',
  animation: 'M4 3h16v15H4zM2 7v14h15M10 7l5 3-5 3z',
  video: 'M3 5h13v14H3zM16 10l5-3v10l-5-3',
  audio: 'M10 17V5l10-2v13M10 17a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M20 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  game: 'M7 6h10q3 0 4 5l1 7q-1 4-6-2H8q-5 6-6 2l1-7q1-5 4-5M6 11h4M8 9v4M16 12h.2M18 10h.2',
  book: 'M12 7C8 4 5 4 2 4v15q5 0 10 2 5-2 10-2V4q-5 0-10 3v14M5 8l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1',
  scenes: 'M4 4h6v5H4zM14 15h6v5h-6zM7 9v6q0 2 2 2h5M10 6h8v5m-3-3 3 3 3-3',
  params: 'M3 6h5m4 0h9M3 12h12m4 0h2M3 18h3m4 0h11M8 4h4v4H8zM15 10h4v4h-4zM6 16h4v4H6z',
  items: 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M7 5l10 5',
  actions: 'M14 2 4 14h7l-1 8 10-12h-7z',
  settings:
    'M10 2h4l.7 2.5 2 .9 2.3-1.1 2.4 3.4-1.7 2v4.6l1.7 2-2.4 3.4-2.3-1.1-2 .9L14 22h-4l-.7-2.5-2-.9L5 19.7l-2.4-3.4 1.7-2V9.7l-1.7-2L5 4.3l2.3 1.1 2-.9zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  undo: 'M9 5 3 11l6 6M3 11h12q6 0 6 7',
  redo: 'M15 5l6 6-6 6m6-6H9q-6 0-6 7',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  play: 'M6 3l14 9-14 9z',
  check: 'M21.4 12a9.4 9.4 0 1 1-18.8 0 9.4 9.4 0 1 1 18.8 0M7.5 12l3.2 3.2 6-6',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  search: 'M16 10a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0m-2 5 6 6',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
  trash: 'M3 6h18m-12 0V3h6v3M5 6l1 15h12l1-15m-9-5v7m4-7v7',
  close: 'M6 6l12 12M6 18 18 6',
  flag: 'M5 21V4q4-2 8 0t7 0v10q-4 2-8 0t-7 0',
  fit: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M8 9h8v6H8z',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h1m-1 6h1m-1 6h1',
  image: 'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M16 8h1v1h-1z',
  file: 'M3 6V4h7l2 3h9v13H3z',
  save: 'M4 3h13l4 4v14H3V3zm3 0v6h9V3M7 21v-8h10v8',
  help: 'M21.4 12a9.4 9.4 0 1 1-18.8 0 9.4 9.4 0 1 1 18.8 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3h.01',
  more: 'M4 12h1m6 0h1m6 0h1',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  alert: 'M12 3 2 21h20zM12 10v4m0 3h.01',
  code: 'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',
  dot: 'M12 12h.01',
  panel: 'M3 4h18v16H3zM14 4v16',
  edit: 'M4 16 17 3l4 4-13 13-5 1zM14 6l4 4',
};
const ico = (k, n = 17) =>
  k
    ? '<svg aria-hidden="true" width="' +
      n +
      '" height="' +
      n +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
      (k === 'more' ? 3 : 1.8) +
      '" stroke-linecap="round" stroke-linejoin="round"><path d="' +
      paths[k] +
      '"/></svg>'
    : '';
