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
  const f=ok();assert.equal(f.formatProfile,'canvas-b@2.1.0');assert.equal(f.duration,8);assert.equal(f.shotCount,2);
  assert.equal(f.shots[1].utterances[0].speaker,'林岚');no(fixture,'SECTION_MISSING',{});
  for(const id of ['canvas-b@1.0.0','canvas-b@1.1.0','canvas-b@1.2.0','canvas-b@9'])no(fixture,'FORMAT_PROFILE_UNKNOWN',{formatProfile:id});
  for(const id of ['摄影方法论格式','摄影方法论格式@2.1.0','canvas-b@2.1.0','画布 B','画布B'])assert.deepEqual(ok(fixture,{...opts,formatProfile:id}),f);
  for(const id of ['canvas-b@2.0.0','摄影方法论格式@2.0.0','摄影方法论格式@0.9','摄影方法论格式@','高对比度电影光影'])no(fixture,'FORMAT_PROFILE_UNKNOWN',{formatProfile:id});
  no(legacy,'B_FIELD_MISSING',{formatProfile:'canvas-b'});
  no(fixture+'\n【本段目标】\n另写一次。','MIXED_FORMAT');no(fixture+'\n【最终整合执行版】\n重来。','MIXED_FORMAT');
});
const groups=[['时长','画幅','风格','场景与持续状态','人物站位与走位'],['摄影机','记录格式','输出','帧率','快门','镜头组','焦段逻辑','光圈','白平衡','滤镜','色彩流程','胶片倾向','调色方向'],['主光逻辑','补光逻辑','明暗与轮廓','光色与区域'],['景别','焦段','机位','构图','运镜','表演与动作']];
test('labelled turns identify each speaker locally, even without a dialogue baseline',()=>{
  const plain={formatProfile:'canvas-b'}, base=[
    {speaker:'阿川',text:'这件也收走吗？',shot_id:'S2'},
    {speaker:'阿宁',text:'别碰！',shot_id:'S2'}
  ];
  const use=row=>fixture.replace(/^台词：.*$/mu,'台词：'+row);
  for(const [a,b] of [['阿川，画外','阿宁，画内'],['阿川（画外右侧门口）','阿宁（画内，背对镜头）']]){
    const input=use(a+'：“这件也收走吗？”'+b+'：“别碰！”');
    for(const o of [plain,{...plain,expectedDialogue:base}]){
      const shot=ok(input,o).shots[1];
      assert.deepEqual(shot.utterances.map(({speaker,text,shot_id})=>({speaker,text,shot_id})),base);
      for(const q of shot.utterances)assert.equal(shot.body.slice(q.start,q.end),'“'+q.text+'”');
    }
  }
  const turn='琳琳，画内：“你先走。”';
  assert.deepEqual(ok(use(turn+'顾念，画外：“我等你。”'),plain).shots[1].utterances.map(q=>q.speaker),['琳琳','顾念']);
  const sign=use(turn).replace('陈默听完才','纸角写着：“勿动。”陈默听完才');
  assert.deepEqual(ok(sign,plain).shots[1].utterances.map(q=>q.speaker),['琳琳']);
  for(const missing of ['', '画内：', '画外：', '画外说：', '画外右侧门口：', '，画外：', '（画外右侧门口）：'])
    no(use(turn+missing+'“别碰！”'),'B_DIALOGUE_CUE',plain);
});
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

test('actual 1.1 tailor prompt cannot pass the eight-section contract just for its excellent camera fields',()=>{
 const bad=v(read('canvas-b-rejected-mixed-sound.txt'),{formatProfile:'canvas-b'});
 assert.equal(bad.ok,false);
 for(const row of ['对白','环境声','动作声'])assert.ok(bad.errors.some(e=>e.code==='B_SOUND_ROW'&&e.message.includes(row)));
 for(const heading of ['表演重点','群演设计','负向限制'])assert.ok(bad.errors.some(e=>e.code==='B_SECTION'&&e.message.includes('【'+heading+'】')));
 assert.deepEqual(bad.errors.filter(e=>e.code==='B_FIELD_MISSING').map(e=>e.message.split('：').at(-1)),['场景与持续状态','人物站位与走位']);
});
test('sound lines name distinct audible facts; tails stay visible and cannot be empty or duplicates',()=>{
 for(const row of ['对白','环境声','动作声']){
   const line=fixture.split('\n').find(x=>x.startsWith(row+'：')&&fixture.indexOf(x)>fixture.indexOf('【声音设计】'));assert.ok(line);
   no(fixture.replace(line,'说明：'+line),'B_SOUND_ROW');
   for(const empty of ['','视情况','待定','声音有层次'])no(fixture.replace(line,row+'：'+empty),'B_SOUND_VALUE');
   no(fixture.replace(line,line+'\n'+line),'B_SOUND_DUPLICATE');
 }
 no(fixture.replace(/对白：林岚对陈默说话.*$/mu,'对白：无对白。'),'B_SOUND_CONFLICT');
 no(fixture.replace('无旁白、',''),'B_NARRATION_DELIVERY');
 ok(fixture.replace('无旁白、',''),{...opts,requireNoNarration:false});
 for(const name of ['表演重点','群演设计','负向限制']){
   const header='【'+name+'】', last=fixture.indexOf(header), next=fixture.indexOf('\n【',last+header.length);
   const end=next<0?fixture.length:next, body=fixture.slice(last+header.length,end);
   no(fixture.replace(header,'【别的名字】'),'B_SECTION');
   no(fixture.slice(0,last+header.length)+'\n待定。'+fixture.slice(end),'B_TAIL_CONTENT');
   no(fixture.replace(header,header+'\n'+body+'\n'+header),'B_SECTION');
 }
 ok(fixture.replace('值班室里只有林岚和陈默。','没有群演。'));
 no(fixture.replace('【群演设计】','【负向限制】').replace('【负向限制】\n伞留在门内','【群演设计】\n伞留在门内'),'B_SECTION_ORDER');
 no(fixture+'\n【可直接复制的一段式成片提示词】\n又一份。','MIXED_FORMAT');
 no(fixture+'\n## 【可直接复制的一段式成片提示词】\n又一份。','MIXED_FORMAT');
 no(fixture+'\n**【可直接复制的一段式成片提示词】**\n又一份。','MIXED_FORMAT');
});
test('one eight-section delivery, optional single scene caption, shot cards and scene-specific constraints',()=>{
  const compact='8秒，共2镜。第一镜她在窗前松开纸。第二镜换到门口，摄影机留下，伞也没带走。无BGM、无字幕。';
  no(fixture+'\n'+compact,'B_EXTRA_COPY');
  no(fixture+'\n【剪辑备注】\n再出一段。','B_EXTRA_SECTION');
  no(fixture.replace('【光线设计】','【空间与人物调度】\n两人隔桌相望。\n【光线设计】'),'B_EXTRA_SECTION');
  no(fixture+'\n## 另附复述\n'+compact,'B_EXTRA_SECTION');
  no(fixture+'\n\n'+fixture,'B_SECTION');
  no(compact,'B_GLOBAL');
  ok(fixture.split('\n').slice(1).join('\n'));ok(fixture.replace('【值班室·傍晚｜8秒】','《值班室》傍晚'));ok(fixture.replace('【值班室·傍晚｜8秒】','# 值班室·傍晚'));
  ok(fixture+'\n全段仅8秒，不为多一个正脸加切。');
  ok(fixture.replace('林岚看着伞','林岚望向门口的【出口】标牌，又看着伞'));
});
test('camera choices can be specifically named or completely unbranded; private seat labels stay private',()=>{
  const cam='数字摄影机，保住窗纱的细节而不抬平暗面。',opt='Cooke S4/i 球面定焦。',stock='不模拟胶片，保持中性数字观感。';
  for(const x of [cam,opt,stock])assert.ok(fixture.includes(x));
  ok(fixture.replace(cam,'低噪数字成像，隔玻璃仍分得出袖口和门后的暗墙。').replace(opt,'球面定焦，门框直边不过度拉伸。').replace(stock,'数字原生，窗纱亮端柔和，伞布仍有织纹。'));
  ok(fixture.replace(cam,'Canon EOS R5，以亮窗与暗门的中间调过渡为取向。').replace(opt,'无扩散的球面镜头，雨丝保留细边。').replace(stock,'富士反转片色彩参照，保留木门的深红。'));
  no(fixture.replace('桌上的纸','R5座位上的纸'),'UNRESOLVED_SYMBOL');
  no(fixture.replace(cam,'Canon EOS R5 拍摄。'),'UNRESOLVED_SYMBOL',{...opts,internalSymbols:[{id:'R5'}]});
});

test('2.1 keeps two global facts inside the first section; old scene line, missing, duplicate or swapped rows fail',()=>{
  const a=fixture.match(/^场景与持续状态：.*$/mu)[0],b=fixture.match(/^人物站位与走位：.*$/mu)[0];
  const value=ok().sections.find(s=>s.name==='全局核心基础设定').fields;
  assert.deepEqual(Object.keys(value),groups[0]);
  no(fixture.replace(a,'场景：门口有雨。'),'B_FIELD_MISSING');
  no(fixture.replace(b,'【人物站位与走位】\n她坐在窗前。'),'B_EXTRA_SECTION');
  no(fixture.replace(a+'\n'+b,b+'\n'+a),'B_GLOBAL_FIELD_ORDER');
  no(fixture.replace(a,'场景：窗边。\n'+a),'B_GLOBAL_FIELD_RETIRED');

});
test('binding-only overlay explanation, never a substitute for blocking; known non-layout inputs are not authority',()=>{
  const binding='@image2 = 值班室的门窗与台面，不继承空场机位。';
  const attached=fixture.replace(binding,'@image2 = 值班室标注图；按图示站位：绿框圈住窗下的桌边，红框圈住房门内侧，只取调度。');
  ok(attached,{formatProfile:'摄影方法论格式'}); // normal standalone CLI, no inventory
  ok(attached,{...opts,layoutAssetTokens:['@image2']});
  const justClean={...opts,layoutAssetTokens:[]}, seat='人物站位与走位：';
  for(const instruction of ['她沿绿色箭头走到红框处停下。','她按红框站，另一人从绿框出发。','她站在标注图上的绿框中。','按草图站位。','终点是草图中红色箭头所指的位置。']){
    no(fixture.replace(seat,seat+instruction),'UNSUBMITTED_DIAGRAM',justClean);
  }
  ok(fixture.replace(seat,seat+'她从门口沿右边过道走到陈默身旁。'),justClean); // rough for the director only
  ok(fixture.replace(seat,seat+'门旁的导向牌上印着绿色箭头，她沿绿色箭头走到门外。'),justClean);
  ok(fixture.replace(seat,seat+'她摘下红框眼镜，把红围巾搭在椅背上，经过画着绿色指示箭头的出口标牌。'),justClean);
  ok(fixture.replace(seat,seat+'靠窗的座位贴有“A1”标牌。'),justClean);
  no(fixture.replace(seat,seat+'林岚坐在A1。'),'UNRESOLVED_SYMBOL',justClean);
});

test('unoccupied insert and seated solo require no contrived route, extra or annotation asset',()=>{
  for (const empty of [true,false]){
    const loc=empty?'无人入画。':'林岚独坐窗边，面向桌上的纸，未离座。';
    const t=[
      '【全局核心基础设定】','时长：4秒。一镜到底。','画幅：16:9。','风格：雨后清冷的日常光。','场景与持续状态：雨停的值班室，窗在桌左，玻璃上的雨痕未干。','人物站位与走位：'+loc,
      '【摄影机参数】','摄影机：数字摄影机，窗玻璃保有细节。','记录格式：宽容度优先的数字记录。','输出：横向高清。','帧率：24fps。','快门：1/48秒。','镜头组：球面定焦。','焦段逻辑：用50mm留出桌子与窗的距离。','光圈：T4。','白平衡：5000K。','滤镜：无。','色彩流程：中性数字色彩。','胶片倾向：数字原生，保留纸纤维。','调色方向：暗部偏青灰。',
      '【光线设计】','主光逻辑：窗外天光从桌左照过来。','补光逻辑：桌面只有纸的微弱漫反射。','明暗与轮廓：纸边在暗桌面上显出一线亮。','光色与区域：靠窗口偏冷。',
      '【4秒分镜设计】','【0:00—0:04｜窗边近景｜4秒】','景别：'+(empty?'桌面近景。':'林岚胸上近景。'),'焦段：50mm。','机位：窗台右侧，与桌上纸张斜对。','构图：'+(empty?'左边是窗棂，中间纸角翘起，后面是暗墙。':'林岚在画右，画左下边露出纸角，后面是暗墙。'),'运镜：三脚架锁定，画面不动。','表演与动作：'+(empty?'风进窗，纸角翻起，慢慢落回木桌。':'风掀起纸角，她垂眼用食指按住。'),
      '【声音设计】','对白：无对白。','环境声：树叶在窗外沙沙响。','动作声：纸张轻擦木桌。','无BGM、无旁白、无字幕。',
      '【表演重点】',empty?'无人表演，窗缝里的风只掀起一张纸的边角。':'她盯着纸角停一拍再压下。','【群演设计】','无群演。','【负向限制】','纸只在桌面翻动，玻璃一直有雨痕。'
    ].join('\n');
    assert.equal(ok(t,{formatProfile:'摄影方法论格式',suppliedAssetTokens:[]}).sections.find(x=>x.name==='全局核心基础设定').fields.人物站位与走位,loc);
  }
});
