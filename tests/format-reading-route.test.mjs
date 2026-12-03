// Author/reviewer load-plan tests. The prompt parser is tested separately.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8').replaceAll('\r\n','\n');
const route=read('modules/output-format.md');
const bullet=(doc,head)=>doc.split('\n').find(s=>s.startsWith('- **'+head+'**'))??'';
const msLinks=s=>Array.from(s.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/gu),m=>m[1]);
const defaultReads=['prompt-writing-sop.md','prompt-template.md','compiler.md'];
const forbiddenImports=s=>msLinks(s).filter(link=>defaultReads.includes(link.split('/').pop()));
test('the actual default authoring plan retains the existing three source files; B reads no base authoring source',()=>{
  const basic=bullet(route,'默认'),b=bullet(route,'摄影方法论格式');
  assert.deepEqual(msLinks(basic),defaultReads);
  assert.ok(b.includes('formats/canvas-b/ENTRY.md'));
  assert.deepEqual(forbiddenImports(b),[]);
  assert.deepEqual(forbiddenImports(b+' [base](prompt-template.md)'),['prompt-template.md']);
  for(const f of defaultReads)assert.ok(read('modules/'+f).length>3000);
});
test('only a production attachment, selection or approved current segment can activate B; missing B never substitutes base',()=>{
  const b=bullet(route,'摄影方法论格式'),basic=bullet(route,'默认'),design=bullet(route,'设计不变，成稿互斥');
  assert.match(b,/为制作提供《摄影方法论格式\.md》正文.*明确指定.*已批准的当前段/u);
  assert.match(b,/仅讨论或分析.*不等于.*在仓里安装.*不等于启用/u);
  assert.match(b,/版本缺失\/冲突.*不静默回退/u);
  assert.match(basic,/高对比度电影光影.*不改变格式/u);
  assert.match(design,/高对比度电影光影.*可叠用.*第二套版式/u);
});
test('entry, actual compiler handoff and final delivery check agree that B stops before base templates or checks',()=>{
  for(const file of ['SKILL.md','modules/orchestration.md','modules/compiler.md','modules/knowledge-routing.md','modules/external-knowledge.md','modules/runtime-foundation.md'])assert.ok(msLinks(read(file)).some(l=>l.endsWith('output-format.md')),file);
  const final=read('modules/delivery-check.md').split('### 默认格式：原有六项检查');
  assert.equal(final.length,2);assert.match(final[0],/摄影方法论格式分支到此.*不读取以下默认版式/u);
  assert.deepEqual(forbiddenImports(final[0]),[]);assert.match(final[1],/【本段目标】→【参考绑定】/u);
});
