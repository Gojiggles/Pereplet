// Evaluated by test.py inside the browser editor.
() => {
  const ok = (x, detail) => {
    if (!x) throw Error(detail);
  };
  const throws = (fn, term) => {
    try {
      fn();
    } catch (e) {
      if (e.message.includes(term)) return;
    }
    throw Error('Expected ' + term);
  };
  const p = clone(DEMO);
  const run = (id, ops) => p.actions.push({ id, cat: '', name: id, desc: '', when: group(), ops });
  const update = (id, value, mode = 'set') => ({ kind: 'param', id, value, mode });
  const cond = (id, op, right) => ({ kind: 'rule', left: ref(id), op, right });
  const calc = (op, a, b) => ({ kind: 'calc', op, a, b });
  run('combo', [
    update('role', val('Маг')),
    update('wins', val(true)),
    update('cap', val(50)),
    update('power', calc('div', calc('mul', ref('power'), val(9)), val(2))),
    { kind: 'item', id: 'flask', mode: 'set', value: val(5) },
  ]);
  const r = rules(p),
    s = r.initial(),
    c = r.turn(s, ['combo'], '');
  ok(c.p.hp === 50 && c.p.power === 18 && c.i.flask === 5, 'bounds, arithmetic, inventory');
  ok(r.fmt('⟦role⟧ ⟦wins⟧', c) === 'Маг Да', 'text and boolean');
  const or = {
    ...group(),
    mode: 'any',
    children: [cond('hp', 'eq', ref('cap')), cond('wins', 'eq', val(false))],
  };
  const g = {
    ...group(),
    children: [or, { ...group(), not: true, children: [cond('role', 'ne', val('Маг'))] }],
  };
  ok(r.test(g, c) && !r.test(g, s), 'nested AND OR NOT');
  for (const [op, v] of Object.entries({ eq: 50, ne: 42, gt: 30, ge: 50, lt: 70, le: 50 })) {
    ok(r.test(cond('hp', op, val(v)), c), op);
  }
  ok(!check(p).length, 'valid demo');
  run('zero', [update('hp', val(12)), update('power', ref('enemy'), 'div')]);
  throws(() => rules(p).turn(c, ['zero'], ''), 'ноль');
  ok(c.p.hp === 50, 'transaction rollback');
  run('rec', [{ kind: 'call', id: 'rec' }]);
  throws(() => rules(p).turn(c, ['rec'], ''), 'повторный');
  ok(
    check(p).some((x) => x.msg.includes('Циклический')),
    'recursion check'
  );
  p.actions.pop();
  by(p.params, 'cap').max = ref('hp');
  throws(() => rules(p), 'Цикл');
  by(p.params, 'cap').max = null;
  by(p.scenes, 'road').choices[0].to = 'lost';
  ok(
    check(p).some((x) => x.msg.includes('lost')),
    'dangling link'
  );
  p.version = 800;
  throws(() => check(p), 'Переплёт');
  return 'RULES PASSED';
};
