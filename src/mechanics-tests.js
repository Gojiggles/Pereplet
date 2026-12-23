() => {
  const assert = (ok, msg) => {
    if (!ok) throw Error(msg);
  };
  const throws = (fn, match) => {
    try {
      fn();
    } catch (e) {
      if (e.message.includes(match)) return;
      throw e;
    }
    throw Error(match);
  };
  const p = trainingProject(),
    a = p.actions[0];
  const v = val;
  const update = (id, value, mode = 'set') => ({ kind: 'param', id, value, mode });
  const invoke = (cost) => ({ id: 'spend', args: { cost: val(cost) }, required: true });
  const repeat = (n, ops) => ({ kind: 'repeat', count: val(n), ops });
  const call = (n) => ({ ...invoke(n), kind: 'call' });
  const custom = { ...make.actions(), name: 'Unit', id: 'unit' };
  p.actions.push(custom);
  const R = rules(p, () => 0.5);
  const s = R.initial();
  const run = (ops) => {
    custom.ops = ops;
    return R.turn(s, ['unit'], '');
  };
  assert(run([repeat(0, [call(1)])]).p.hits === 0, 'zero count');
  assert(
    run([repeat(2, [repeat(3, [call(1)]), update('stamina', v(1), 'add')])]).p.stamina === 26,
    'nested sequence'
  );
  assert(run([call(3), call(4)]).p.stamina === 23, 'local arguments');
  assert(R.turn(s, ['spend'], '').p.stamina === 25, 'defaults');
  assert(
    R.turn(s, [{ id: 'spend', args: { cost: { kind: 'random', a: v(1), b: v(9) } } }], '').p.stamina ===
      25,
    'random'
  );
  assert(R.turn(s, [{ id: 'spend', args: { cost: ref('count') } }], '').p.stamina === 27, 'ref');
  const once = { kind: 'repeat', count: ref('count'), ops: [update('count', v(1)), call(1)] };
  assert(run([once]).p.hits === 3, 'evaluate count once');
  throws(() => run([call(8), call(40)]), 'Условия');
  assert(s.p.stamina === 30 && s.p.hits === 0, 'rollback');
  throws(() => run([repeat(1001, [])]), 'Повторения');
  throws(() => run([repeat(-1, [])]), 'Повторения');
  throws(() => run([repeat(1.5, [])]), 'Повторения');
  throws(() => run([repeat(101, [repeat(100, [])])]), 'операций');
  throws(() => run([repeat(2, [{ kind: 'call', id: 'unit' }])]), 'повторный');
  assert(
    check(p).some((x) => x.msg.includes('Циклический')),
    'nested recursion'
  );
  custom.ops = [call('bad')];
  assert(
    check(p).some((x) => x.msg.includes('Несовместимые')),
    'type check'
  );
  custom.ops = [{ kind: 'call', id: 'spend', args: { cost: { kind: 'arg', id: 'missing' } } }];
  assert(
    check(p).some((x) => x.msg.includes('аргумент')),
    'argument scope'
  );
  custom.ops = [];
  p.scenes[0].exit = [invoke(2)];
  p.scenes[1].enter = [invoke(3)];
  assert(R.turn(s, [], p.scenes[1].id).p.stamina === 25, 'enter exit');
  assert(R.prepare(invoke(6), s).ok && !R.prepare(invoke(40), s).ok, 'item and sidebar availability');
  assert(!check(p).length, 'project check');
  return 'Core arguments, loops, rollback, validation, history hooks OK';
};
