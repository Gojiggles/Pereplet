function addInventory(p) {
  upgrade(p);
  p.language = 'ru';
  const inventory = p.sidebar.find((b) => b.kind === 'inventory');
  Object.assign(inventory, { display: 'window', name: '' });
  const note = p.items.find((i) => i.id === 'note');
  if (!note.links.length) note.links.push({ id: 'read', name: '', when: group() });
  const guide = p.scenes.find((s) => s.id === 'guide');
  if (!guide.choices.some((c) => c.mode === 'inventory'))
    guide.choices.splice(1, 0, { ...choice('Открыть инвентарь'), mode: 'inventory' });
  return p;
}
