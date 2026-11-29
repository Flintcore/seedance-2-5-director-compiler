import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validatePrompt} from '../scripts/validate-prompt.mjs';
import {auditStandaloneContext} from '../scripts/standalone-context.mjs';
const read=n=>readFileSync(new URL('./fixtures/'+n,import.meta.url),'utf8').trimEnd();
const fixture=read('canvas-b-fielded.txt'), one=read('canvas-b-oneshot.txt'),legacy=read('canvas-b-rejected-prose.txt');
const opts={formatProfile:'canvas-b',suppliedAssetTokens:['@image1','@image2','@video1','@audio1'],expectedDialogue:[{speaker:'林岚',text:'你先走。',shot_id:'S2'}]};
const v=(s=fixture,o=opts)=>validatePrompt(s,o);
function ok(s,o){let r=v(s,o);assert.ok(r.ok,JSON.stringify(r.errors));return r.facts;}
function no(s,code,o){assert.ok(v(s,o).errors.some(e=>e.code===code),code+' '+JSON.stringify(v(s,o).errors));}
test('direct fielded B only when selected; old prose is a failed reading, not backwards-compatible B',()=>{
  const f=ok();assert.equal(f.formatProfile,'canvas-b@1.1.0');assert.equal(f.duration,8);assert.equal(f.shotCount,2);
  assert.equal(f.shots[1].utterances[0].speaker,'林岚');no(fixture,'SECTION_MISSING',{});
  for(const id of ['canvas-b@1.0.0','canvas-b@9'])no(fixture,'FORMAT_PROFILE_UNKNOWN',{formatProfile:id});
  ok(fixture,{...opts,formatProfile:'canvas-b@1.1.0'});no(legacy,'B_FIELD_MISSING',{formatProfile:'canvas-b'});
  no(fixture+'\n【本段目标】\n另写一次。','MIXED_FORMAT');no(fixture+'\n【最终整合执行版】\n重来。','MIXED_FORMAT');
});
const groups=[['时长','画幅','风格','场景'],['摄影机','记录格式','输出','帧率','快门','镜头组','焦段逻辑','光圈','白平衡','滤镜','色彩流程','胶片倾向','调色方向'],['主光逻辑','补光逻辑','明暗与轮廓','光色与区域'],['景别','焦段','机位','构图','运镜','表演与动作']];
test('each required identity in the actual source area must carry its own nontrivial choice',()=>{
  for(const keys of groups)for(const key of keys){
    const line=fixture.split('\n').find(x=>x.startsWith(key+'：'));assert.ok(line,key);
    for(const replacement of ['',key+'：',key+'：待定']){const r=v(fixture.replace(line,replacement));assert.ok(r.errors.some(e=>['B_FIELD_EMPTY','B_FIELD_MISSING'].includes(e.code)&&e.message.includes(key)),JSON.stringify([key,replacement,r.errors]));}
    no(fixture.replace(line,line+'\n'+line),'B_FIELD_DUPLICATE');
  }
  no(fixture.replace('机位：离开桌左半步，从门内斜看林岚。','镜头在门内斜看林岚。'),'B_FIELD_MISSING');
  no(fixture.replace('构图：陈默的肩','摄影师说“构图：”陈默的肩'),'B_FIELD_MISSING');
  no(fixture.replace(/^摄影机：.*$/mu,'摄影机：电影感'),'B_FIELD_EMPTY');
  no(fixture.replace('【摄影机参数】','【主体参数】'),'B_SECTION');no(fixture.replace('【光线设计】','【其他】'),'B_SECTION');
  no(fixture.replace('【摄影机参数】','【光线设计】').replace('【光线设计】\n主光','【摄影机参数】\n主光'),'B_SECTION_ORDER');
});
test('film or purely digital: both real choices, no brand mandates, optical notation is not a seat',()=>{
  for(const choice of ['Fuji Provia 100F 的色彩参考，保住绿布的织纹。','Kodak VISION3 250D 5207 倾向，高光过渡柔和。','柯达 V3 250D 5207 作调色参照。','不作胶片模拟，保持数字观感。'])ok(fixture.replace('不模拟胶片，保持中性数字观感。',choice));
  ok(fixture.replace('滤镜：无滤镜，玻璃上的雨痕边缘清楚。','滤镜：无'));
  ok(fixture.replace('记录格式：','录制格式：').replace('镜头组：','镜头：').replace('胶片倾向：','胶片质感：'));
  ok(fixture.replace('焦段逻辑：桌边关系用50mm，门边改75mm看她放下纸后才开的口。','焦段配置：\n桌边：50mm；门边：75mm。'));
  no(fixture.replace('桌上的纸','放在T4座位上的纸'),'UNRESOLVED_SYMBOL');no(fixture.replace('桌上的纸','放在S4座位上的纸'),'UNRESOLVED_SYMBOL');
});
test('one-camera phases count once; baseline locks and absence of cuts are checked',()=>{
  const o={formatProfile:'canvas-b',expectedDuration:8,expectedShotCount:1,suppliedAssetTokens:['@image1']};
  assert.equal(ok(one,o).shotCount,1);no(one.replace('纸角翘起来。','纸角翘起来，硬切。'),'CONTINUOUS_CUT',o);
  ok(one.replace('纸角翘起来。','纸角翘起来，不硬切。'),o);
  const s=fixture.replace('共2镜','一镜到底，全程不剪切').replace('硬切到门边。','镜头继续跟向门边。');
  assert.equal(ok(s,{...opts,expectedDialogue:[{speaker:'林岚',text:'你先走。',shot_id:'S1'}]}).shotCount,1);
});
test('timing, quotations, current-only wording and clean delivery',()=>{
  no(fixture.replace('0:00—0:03','0:00—0:04'),'SHOT_TIME_OVERLAP');no(fixture.replace('｜3秒】','｜4秒】'),'DECLARED_NODE_DURATION');no(fixture.replace('时长：8','时长：9'),'DECLARED_DURATION');
  no(fixture.replace('共2镜','共3镜'),'DECLARED_SHOT_COUNT');no(fixture.replace('你先走。','你先回。'),'DIALOGUE_LOCK');
  no(fixture.replace('台词：林岚','林岚'),'B_DIALOGUE_FIELD');no(fixture.replace('台词：林岚迎着窗光说：“你先走。”','台词： “你先走。”'),'B_DIALOGUE_CUE');
  no(fixture.replace('无BGM、',''),'B_SOUND_DELIVERY');no(fixture.replace('、无字幕',''),'B_CAPTION_DELIVERY');
  no(fixture.replace('桌上的纸','上一段桌上的纸'),'UNSUBMITTED_HISTORY');no(fixture.replace('桌上的纸','A1座上的纸'),'UNRESOLVED_SYMBOL');
});
test('spelling as well as real upload required, including invalid manifest feedback instead of a crash',()=>{
  for(const alias of ['@Image1','@人物卡','@image01','@image 1','图1','图片1','图一','图片二','{{Image 1}}','〔素材：窗〕','[image]','＠image1'])no(fixture.replace('@image1 =',alias+' ='),'ASSET_TOKEN_FORMAT');
  no(fixture.replace('@audio1','@video2'),'ASSET_NOT_SUBMITTED');no(fixture.replace('@audio1 = 只取林岚音色。',''),'ASSET_BINDING_MISSING');
  no(fixture.replace('陈默的肩','@image1 的肩'),'ASSET_REFERENCE_LOCATION');no(fixture,'ASSET_MANIFEST',{...opts,suppliedAssetTokens:{}});
  assert.ok(auditStandaloneContext(fixture,opts).ok);
});
test('text-only, start/end frames, or reference-only is independent of B',()=>{
  const s=fixture.split('\n').filter(line=>!line.startsWith('@')).join('\n');ok(s,{formatProfile:'canvas-b',generationMode:'text',suppliedAssetTokens:[]});no(fixture,'MODE_ASSETS',{...opts,generationMode:'text'});
  const frames=s.replace('【摄影机参数】','@image1 = 开始帧，门半掩。\n@image2 = 结束帧，门全开。\n【摄影机参数】');ok(frames,{formatProfile:'canvas-b',generationMode:'first_last'});no(frames.replace('开始帧','仅作参考'),'MODE_FRAME_CONFLICT',{formatProfile:'canvas-b',generationMode:'first_last'});
});
