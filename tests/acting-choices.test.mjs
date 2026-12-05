import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validatePrompt } from '../scripts/validate-prompt.mjs';

const root = new URL('../', import.meta.url);
const read = url => readFileSync(url, 'utf8').replaceAll('\r\n', '\n');
const links = url => [...read(url).matchAll(/\]\(([^)]+)\)/gu)].map(m => new URL(m[1], url).href);

test('entry, resident design and problem lookup reach one local acting unit', () => {
  const bridge = new URL('modules/micro-performance.md', root);
  for (const from of ['SKILL.md', 'modules/runtime-foundation.md', 'modules/knowledge-routing.md']) {
    assert.ok(links(new URL(from, root)).includes(bridge.href + '#acting-choices'), from);
  }
  assert.equal(read(bridge).split('id="acting-choices"').length, 2);
  assert.ok(links(new URL('modules/output-format.md', root)).includes(new URL('modules/delivery-check.md', root).href));
  for (const dest of ['modules/output-format.md', 'references/cinema/表演分寸场景映射库.md',
    'references/cinema/角色行为与动作叙事参考库.md#七群像非人角色与预演']) {
    assert.ok(links(bridge).includes(new URL(dest, root).href), dest);
  }
});

// These inputs test carriage of one utterance across a reaction cut, not acting quality.
test('both layouts keep the original speaker across a reaction cut; a recap cannot repeat speech', () => {
  const first = '你先走，', last = '别等我了。';
  const opening = '林岚说：“' + first + '”';
  const close = '林岚的画外音继续说：“' + last + '”';
  const reaction = '陈默听到后半句，收回迈向门外的脚，把伞靠回墙边。';
  const expectedDialogue = [{speaker: '林岚', text: first + last, fragments: [
    {shot_id: 'S1', text: first}, {shot_id: 'S2', text: last}
  ]}];
  const basic = [
    '【本段目标】8秒，林岚催陈默走，陈默决定留。数字摄影。',
    '【参考绑定】无外部参考素材。', '【空间】林岚在窗边，陈默拿伞站在门内。',
    '【环境】雨后窗边的光斜照进来。', '【时间线】',
    '【0:00-0:03】镜头1', '50mm中景，平视固定。林岚在画左窗边放下纸。' + opening + '硬切到门边。',
    '【0:03-0:08】镜头2', '35mm全景，平视固定。陈默在画右门内。' + close + reaction,
    '【声音】无BGM（无配乐）。风吹伞布，伞柄碰墙。',
    '【不可出错】无字幕、无文字叠加。'
  ].join('\n');
  const fielded = read(new URL('tests/fixtures/canvas-b-fielded.txt', root))
    .replace(/@video1 = .*\n/u, '')
    .replace('门边改75mm看她放下纸后才开的口', '门边改35mm看陈默收回脚')
    .replace('｜门边近景】', '｜门边全景】')
    .replace('硬切到门边。', '话说到一半，硬切到门边。\n台词：' + opening)
    .replace(/景别：林岚胸口以上近景。[^]*?台词：[^\n]+/u, [
      '景别：全景。', '焦段：35mm。', '机位：从窗边平视门内。',
      '构图：陈默在画右，左侧窗光照到伞柄。', '运镜：固定。',
      '表演与动作：' + reaction, '台词：' + close
    ].join('\n'))
    .replace(/(【表演重点】\n)[^\n]+/u, '$1林岚劝走，陈默偏要等。');
  for (const [formatProfile, body, recap] of [
    ['default', basic, '【声音】'], ['canvas-b', fielded, '【表演重点】']
  ]) {
    const check = s => validatePrompt(s, {formatProfile, expectedDialogue});
    const accepted = check(body);
    assert.equal(accepted.ok, true, JSON.stringify(accepted.errors));
    assert.deepEqual(accepted.facts.dialogue.map(({speaker, text}) => [speaker, text]),
      [['林岚', first], ['林岚', last]]);
    assert.equal(check(body.replace(recap, recap + '\n' + close + '\n')).ok, false);
    assert.equal(check(body.replace(close, close.replace('林岚', '陈默'))).ok, false);
  }
});
