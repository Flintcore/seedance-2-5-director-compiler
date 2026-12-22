import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { validatePrompt } from '../scripts/validate-prompt.mjs';

const opening = '林岚放下纸。';
const speech = '林岚说：“你先走。”';
const take = [
  '【本段目标】8秒，单一连续镜头，全程不剪切。',
  '【参考绑定】无外部参考素材。',
  '【空间】林岚在桌前，陈默在门边。',
  '【环境】窗外有风。',
  '【时间线】',
  '【0:00-0:03】' + opening,
  '【0:03-0:08】' + speech,
  '【声音】无BGM，纸张轻响。',
  '【不可出错】无字幕、无文字叠加。'
].join('\n');
const expectedDialogue = [{ speaker: '林岚', text: '你先走。', shot_id: 'S1' }];
const check = (body, options) => validatePrompt(body, { expectedDialogue, ...options });
const has = (r, code) => assert.ok(r.errors.some(e => e.code === code), JSON.stringify(r.errors));

test('one take: a line heard only in the second timed event belongs to S1 in both layouts', () => {
  const cards = readFileSync(new URL('./fixtures/canvas-b-fielded.txt', import.meta.url), 'utf8')
    .replace('共2镜', '一镜到底，全程不剪切').replace('硬切到门边。', '摄影机跟到门边。');
  for (const [body, formatProfile] of [[take, 'default'], [cards, 'canvas-b']]) {
    const r = check(body, { formatProfile, expectedShotCount: 1 });
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    assert.equal(r.facts.continuous, true);
    assert.equal(r.facts.shotCount, 1);
    assert.deepEqual(r.facts.shots.map(s => [s.start, s.end, s.dialogue.length]), [[0, 3, 0], [3, 8, 1]]);
    assert.equal(r.facts.dialogue[0].shot_id, 'S1');
    has(check(body, { formatProfile, expectedShotCount: 2 }), 'DECLARED_SHOT_COUNT');
  }
});

test('one take: do not hide a cut or duplicate speech, and do not mistake quoted words for edits', () => {
  has(check(take.replace(opening, opening + '硬切到门边。')), 'CONTINUOUS_CUT');
  has(check(take.replace(speech, speech + speech)), 'DIALOGUE_LOCK');
  const spoken = take.replace(opening, opening + '不硬切。陈默关门，转身切菜。')
    .replace('你先走。', '这里要硬切。');
  const r = check(spoken, { expectedDialogue: [{...expectedDialogue[0], text: '这里要硬切。'}] });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
});

test('a numbered cut still advances the shot ID; consecutive phrases in a single take do not', () => {
  const split = take.replace(opening, '林岚说：“你先”').replace('你先走。', '走。');
  assert.equal(check(split).ok, true);
  const cut = split.replace('单一连续镜头，全程不剪切', '两镜')
    .replace('03】', '03】镜头1\n').replace('08】', '08】镜头2\n').replace('你先”', '你先”硬切到镜头2。');
  has(check(cut), 'DIALOGUE_SHOT');
  const r = check(cut, { expectedDialogue: [{ speaker: '林岚', text: '你先走。', fragments: [
    { shot_id: 'S1', text: '你先' }, { shot_id: 'S2', text: '走。' }
  ] }] });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.facts.shotCount, 2);
  assert.deepEqual(r.facts.dialogue.map(line => line.shot_id), ['S1', 'S2']);
});
