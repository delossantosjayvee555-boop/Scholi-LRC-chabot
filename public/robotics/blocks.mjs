// Phase 6: Blockly setup and conversion to the interpreter's tree.
const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error(src)); document.head.append(s); });
const stmt = (type, message0, extra = {}) => ({ type, message0, previousStatement: null, nextStatement: null, colour: 210, ...extra });
const DO = { type: 'input_statement', name: 'DO' }, val = (name, check) => ({ type: 'input_value', name, check }), VAR = { type: 'field_variable', name: 'VAR', variable: 'counter' };
export const DEFS = [
  { type: 'r_start', message0: 'when run', nextStatement: null, colour: 45 },
  stmt('r_move', 'move forward'), stmt('r_left', 'turn left'), stmt('r_right', 'turn right'),
  stmt('r_act', 'use tool here', { colour: 45 }), stmt('r_light', 'flash light', { colour: 290 }), stmt('r_sound', 'beep', { colour: 290 }),
  stmt('r_repeat', 'repeat %1 times', { args0: [val('TIMES', 'Number')], message1: '%1', args1: [DO], colour: 120 }),
  stmt('r_until', 'repeat until at goal', { message1: '%1', args1: [DO], colour: 120 }),
  stmt('r_if', 'if %1', { args0: [val('TEST', 'Boolean')], message1: '%1', args1: [DO], message2: 'else %1', args2: [{ type: 'input_statement', name: 'ELSE' }], colour: 160 }),
  stmt('r_set', 'set %1 to %2', { args0: [VAR, val('VALUE', 'Number')], colour: 330 }),
  stmt('r_change', 'change %1 by %2', { args0: [VAR, val('VALUE', 'Number')], colour: 330 }),
  { type: 'r_num', message0: '%1', args0: [{ type: 'field_number', name: 'N', value: 3, min: 0, max: 20, precision: 1 }], output: 'Number', colour: 230 },
  { type: 'r_var', message0: '%1', args0: [VAR], output: 'Number', colour: 330 },
  { type: 'r_blocked', message0: 'blocked ahead?', output: 'Boolean', colour: 20 },
  { type: 'r_goal', message0: 'at goal?', output: 'Boolean', colour: 20 },
  { type: 'r_not', message0: 'not %1', args0: [val('A', 'Boolean')], output: 'Boolean', colour: 230 },
  ...[['r_math', 'Number', 'Number', ['+', '-']], ['r_cmp', 'Number', 'Boolean', ['>', '<', '=']], ['r_logic', 'Boolean', 'Boolean', ['and', 'or']]].map(([type, input, output, ops]) =>
    ({ type, message0: '%1 %2 %3', args0: [val('A', input), { type: 'field_dropdown', name: 'OP', options: ops.map((o) => [o, o]) }, val('B', input)], inputsInline: true, output, colour: 230 })),
];
const num = { shadow: { type: 'r_num' } };
const item = (type) => ({ kind: 'block', type, ...(type === 'r_repeat' ? { inputs: { TIMES: num } } : /r_(set|change)/.test(type) ? { inputs: { VALUE: num } } : {}) });
const BASIC = ['r_move', 'r_left', 'r_right', 'r_act', 'r_light', 'r_sound'];
const SETS = { beginner: BASIC, intermediate: [...BASIC, 'r_repeat', 'r_num'], advanced: [...BASIC, 'r_repeat', 'r_until', 'r_if', 'r_blocked', 'r_goal', 'r_not', 'r_cmp', 'r_logic', 'r_math', 'r_set', 'r_change', 'r_var', 'r_num'] };
export async function loadBlockly() {
  if (!window.Blockly) { await script('/vendor/blockly/blockly_compressed.js'); await script('/vendor/blockly/en.js'); }
  const B = window.Blockly;
  B.common.defineBlocksWithJsonArray(DEFS);
  const workspace = B.inject('blockly', { media: '/vendor/blockly/media/', toolbox: { kind: 'flyoutToolbox', contents: [] }, trashcan: true, zoom: { controls: true }, move: { scrollbars: true } });
  const start = () => { if (!workspace.getBlocksByType('r_start').length) B.serialization.blocks.append({ type: 'r_start', x: 20, y: 20, deletable: false }, workspace); };
  start();
  const last = () => { let x = workspace.getBlocksByType('r_start')[0]; while (x.getNextBlock()) x = x.getNextBlock(); return x; };
  return { workspace, start,
    append(type, inputs = {}, parent, branch) {
      const connection = parent ? parent.getInput(branch).connection : null;
      let end = connection?.targetBlock() ?? (parent ? null : last());
      while (end?.getNextBlock()) end = end.getNextBlock();
      const x = B.serialization.blocks.append({ type, inputs }, workspace);
      (end?.nextConnection ?? connection).connect(x.previousConnection);
      return x;
    },
    removeLast: () => { const x = last(); if (x.type !== 'r_start') x.dispose(); },
    save: () => B.serialization.workspaces.save(workspace),
    load: (state) => { B.serialization.workspaces.load(state, workspace); start(); },
    toolbox: (band) => workspace.updateToolbox({ kind: 'flyoutToolbox', contents: SETS[band].map(item) }),
    resize: () => B.svgResize(workspace) };
}
export function toTree(workspace) {
  const fail = (b) => { throw Object.assign(new Error('A block has an empty space. Fill it in.'), { block: b.id }); };
  const expr = (b, name) => {
    const e = b.getInputTargetBlock(name) ?? fail(b), t = e.type.slice(2);
    if (t === 'num') return { t, v: Number(e.getFieldValue('N')) };
    if (t === 'var') return { t, name: e.getField('VAR').getText() };
    if (t === 'blocked' || t === 'goal') return { t };
    if (t === 'not') return { t, a: expr(e, 'A') };
    return { t: e.getFieldValue('OP'), a: expr(e, 'A'), b: expr(e, 'B') };
  };
  const chain = (b) => {
    const out = [];
    for (; b; b = b.getNextBlock()) {
      const op = b.type.slice(2), n = { op, id: b.id };
      if (op === 'repeat') n.times = expr(b, 'TIMES');
      if (op === 'if') { n.test = expr(b, 'TEST'); n.other = chain(b.getInputTargetBlock('ELSE')); }
      if (op === 'set' || op === 'change') { n.name = b.getField('VAR').getText(); n.value = expr(b, 'VALUE'); }
      if (['repeat', 'until', 'if'].includes(op)) n.body = chain(b.getInputTargetBlock('DO'));
      out.push(n);
    }
    return out;
  };
  const start = workspace.getBlocksByType('r_start')[0];
  return { tree: chain(start?.getNextBlock()), loose: workspace.getTopBlocks().some((b) => b !== start) };
}
