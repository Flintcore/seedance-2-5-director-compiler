import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePrompt} from '../scripts/validate-prompt.mjs';
import {auditStandaloneContext} from '../scripts/standalone-context.mjs';
const fixture=[
  '【值班室·傍晚｜8秒】','【全局核心基础设定】','时长：8秒。共2镜。窗在桌左，门在右。无BGM、无字幕，只留现场声。',
  '@image1 = 林岚的身份和服装，不继承棚拍布光。','@image2 = 值班室的门窗与台面，不继承空场机位。',
  '@video1 = 只取摄影机横移的节奏。','@audio1 = 只取林岚音色。','【光线设计】','高窗后的天光被门柱挡去一截，桌右压暗。',
  '【8秒分镜设计】','【0:00—0:03｜窗侧中景｜3秒】','景别／焦段：中景，50mm，T4。','机位／构图：镜头在桌左，与坐姿眼高，近处窗棂压在画左。',
  '运镜／动作：林岚松开桌上的纸，纸角翘起来。硬切到门边。','【0:03—0:08｜门边近景】',
  '陈默的肩在画右前景。林岚迎着窗光说：“你先走。”陈默把伞靠回墙边。'
].join('\n');
const opts={formatProfile:'canvas-b',suppliedAssetTokens:['@image1','@image2','@video1','@audio1'],expectedDialogue:[{speaker:'林岚',text:'你先走。',shot_id:'S2'}]};
const v=(s=fixture,o=opts)=>validatePrompt(s,o);
function ok(s,o){let r=v(s,o);assert.ok(r.ok,JSON.stringify(r.errors));return r.facts;}
function no(s,code,o){assert.ok(v(s,o).errors.some(e=>e.code===code),code+' '+JSON.stringify(v(s,o).errors));}
test('explicit canvas B reads the final technical rows and bindings; no implicit format change',()=>{
 const f=ok();assert.equal(f.formatProfile,'canvas-b@1.0.0');assert.equal(f.duration,8);assert.equal(f.shotCount,2);assert.equal(f.shots[1].utterances[0].speaker,'林岚');
 no(fixture,'SECTION_MISSING',{});no(fixture,'FORMAT_PROFILE_UNKNOWN',{formatProfile:'canvas-b@9'});ok(fixture,{...opts,formatProfile:'canvas-b@1.0.0'});
 no(fixture+'\n【本段目标】\n另写一次。','MIXED_FORMAT');no(fixture+'\n【最终整合执行版】\n重来。','MIXED_FORMAT');
});
test('choices of look, gear and prop are never validation constants',()=>{
 for(const look of ['Fuji Provia 100F 的色彩参考，保住绿布的织纹。','Kodak VISION3 250D 5207 倾向，高光过渡柔和。','不作胶片模拟，反差来自门框的遮挡。'])ok(fixture.replace('窗在桌左',look+'窗在桌左'));
 ok(fixture.replace('50mm，T4','纸角与门把都清楚'));
});
test('one-camera phases count as a single shot and keep dialogue on that actual shot',()=>{
 let s=fixture.replace('共2镜','一镜到底，全程不剪切').replace('硬切到门边。','摄影机随纸角往门边滑。');
 let o={...opts,expectedDialogue:[{speaker:'林岚',text:'你先走。',shot_id:'S1'}]};
 assert.equal(ok(s,o).shotCount,1);no(s.replace('摄影机随纸角往门边滑。','硬切到镜头2。'),'CONTINUOUS_CUT',o);
});
test('B time, card contents, quoted dialogue, physical scene and clean delivery are checked where emitted',()=>{
 no(fixture.replace('0:00—0:03','0:00—0:04'),'SHOT_TIME_OVERLAP');no(fixture.replace('｜3秒】','｜4秒】'),'DECLARED_NODE_DURATION');no(fixture.replace('时长：8','时长：9'),'DECLARED_DURATION');
 no(fixture.replace('共2镜','共3镜'),'DECLARED_SHOT_COUNT');no(fixture.replace('你先走。','你先回。'),'DIALOGUE_LOCK');
 no(fixture.replace('无BGM、',''),'B_SOUND_DELIVERY');no(fixture.replace('、无字幕',''),'B_CAPTION_DELIVERY');
 no(fixture.replace('桌上的纸','上一段桌上的纸'),'UNSUBMITTED_HISTORY');no(fixture.replace('桌上的纸','A1座上的纸'),'UNRESOLVED_SYMBOL');
});
test('both spelling and evidence of real upload are required; aliases and ghosts fail',()=>{
 for(const alias of ['@Image1','@人物卡','@image01','@image 1','图1','图片1','{{Image 1}}','〔素材：窗〕','[image]','＠image1'])
    no(fixture.replace('@image1 =',alias+' ='),'ASSET_TOKEN_FORMAT');
 no(fixture.replace('@audio1','@video2'),'ASSET_NOT_SUBMITTED');no(fixture.replace('@audio1 = 只取林岚音色。',''),'ASSET_BINDING_MISSING');
 no(fixture.replace('陈默的肩','@image1 的肩'),'ASSET_REFERENCE_LOCATION');
 assert.ok(auditStandaloneContext(fixture,opts).ok);
});
test('no imaginary reference for text-only; two actual frame inputs have opposite role to reference-only',()=>{
 const s=fixture.split('\n').filter(line=>!line.startsWith('@')).join('\n');ok(s,{formatProfile:'canvas-b',generationMode:'text',suppliedAssetTokens:[]});
 no(fixture,'MODE_ASSETS',{...opts,generationMode:'text'});
 const frames=s.replace('【光线设计】','@image1 = 开始帧，门半掩。\n@image2 = 结束帧，门全开。\n【光线设计】');
 ok(frames,{formatProfile:'canvas-b',generationMode:'first_last'});no(frames.replace('开始帧','仅作参考'),'MODE_FRAME_CONFLICT',{formatProfile:'canvas-b',generationMode:'first_last'});
});
