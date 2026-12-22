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

test('ordinary design reaches disclosure planning before optional coverage and both formats share the last check', () => {
  const resident = new URL('modules/runtime-foundation.md', root);
  for (const from of ['SKILL.md', 'modules/orchestration.md', 'modules/shot-design.md', 'modules/knowledge-routing.md']) {
    assert.ok(links(new URL(from, root)).includes(resident.href + '#information-reveal'), from);
  }
  const foundation = read(resident);
  const start = foundation.indexOf('<a id="information-reveal"></a>');
  assert.ok(start > 0 && start < foundation.indexOf('## 2.'));
  const review = read(new URL('modules/delivery-check.md', root));
  const check = review.indexOf('两种格式共用的揭示核对');
  assert.ok(check > 0 && check < review.indexOf('<a id="format-dispatch"></a>'));
});

// Validate speech placement, not the artistic merit of the shot choice.
test('both layouts keep the original speaker over a listener or a detail, without dropping or repeating words', () => {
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
    // The second shot can show what changes in the room without a face or a listening reaction.
    const detail = body
      .replace('陈默在画右门内。', '画右门内只见一把湿伞。')
      .replace('陈默在画右，左侧窗光照到伞柄。', '画右只见湿伞，左侧窗光照到伞柄。')
      .replace('看陈默收回脚', '看伞重新靠墙')
      .replace(reaction, '刚提起的湿伞又靠回墙边，伞尖的水落在门槛内侧。');
    assert.ok(detail.includes('伞尖的水'));
    for (const cut of [body, detail]) {
      const result = check(cut);
      assert.equal(result.ok, true, JSON.stringify(result.errors));
      assert.deepEqual(result.facts.dialogue.map(({shot_id, speaker, text}) => [shot_id, speaker, text]),
        [['S1', '林岚', first], ['S2', '林岚', last]]);
      assert.equal(check(cut.replace(recap, recap + '\n' + close + '\n')).ok, false);
      assert.equal(check(cut.replace(close, close.replace('林岚', '陈默'))).ok, false);
      assert.equal(check(cut.replace(close, '林岚的声音继续。')).ok, false);
    }
  }
});

// Design order belongs to the resident page. Optional reading and output layout
// must not determine whether a new scene gets a master composition.
test('the light route selects and tries master images before serialising L1', () => {
  const resident = new URL('modules/runtime-foundation.md', root);
  for (const from of ['SKILL.md','modules/orchestration.md','modules/shot-design.md','modules/knowledge-routing.md']) {
    assert.ok(links(new URL(from,root)).includes(resident.href + '#master-first'), from);
  }
  const foundation = read(resident);
  const master = foundation.indexOf('<a id="master-first">');
  const handoff = foundation.indexOf('## 自然L1与扩读边界');
  assert.ok(master > foundation.indexOf('id="information-reveal"') && handoff > master);
  assert.match(foundation.slice(master, handoff), /暂不编号[\s\S]*向前[\s\S]*向后[\s\S]*一镜到底[\s\S]*试删[\s\S]*定镜号/u);
  assert.match(foundation.slice(handoff), /主镜.+按镜序/u);
  for (const name of ['compiler','output-format','delivery-check']) {
    const page = read(new URL('modules/' + name + '.md', root));
    assert.match(page.split('<a id="format-dispatch">')[0], /主镜/, name);
  }
});
