// Canvas B 1.x: inspect the final visible text directly, not a seven-block re-render.
import {auditStandaloneContext} from './standalone-context.mjs';
import {lexInlineText} from './inline-dialogue.mjs';
import {compareDialogue} from './dialogue-baseline.mjs';
const HEADER=/^\s*【([^【】\n]+)】\s*(.*?)\s*$/u;
const BOARD=/^(?:(\d+(?:\.\d+)?)\s*秒)?分镜设计$/u;
const NODE=/^\s*【(\d{1,2}:\d{2}(?:\.\d+)?)\s*[-–—~～至]\s*(\d{1,2}:\d{2}(?:\.\d+)?)\s*[｜|]\s*([^【】\n]+)】\s*(.*)$/u;
const OTHER_FORMAT=/^(?:本段目标|参考绑定|时间线|不可出错|(?:可直接复制|最终整合|一段式|整合执行).*)$/u;
const TIMING_LINE=/^\s*【\s*(?:\d+(?:[:：.]|\s*[s秒]\s*[-—–])|镜头\s*\d)/u;
// Canonical, published canvas-b@1.2.0. These are field identities, not prescribed values.
const B_VERSION='canvas-b@1.2.0';
const rows = {
  global:{时长:'时长|总时长',画幅:'画幅|宽高比',风格:'风格|成片质感|整体风格',场景:'场景|场景参考|场景锁定'},
  camera:{摄影机:'摄影机|摄影机机身|机身',记录格式:'记录格式|录制格式',输出:'输出|成片输出|输出规格',帧率:'帧率',快门:'快门|快门角度',镜头组:'镜头组|镜头',焦段逻辑:'焦段逻辑|焦段配置|焦段分配|主要焦段',光圈:'光圈',白平衡:'白平衡',滤镜:'滤镜',色彩流程:'色彩流程|色彩管线',胶片倾向:'胶片倾向|胶片模拟倾向|胶片质感|色彩风格',调色方向:'调色方向|调色取向'},
  light:{主光逻辑:'主光逻辑|主光',补光逻辑:'补光逻辑|补光',明暗与轮廓:'明暗与轮廓|明暗塑形与轮廓',光色与区域:'光色与区域|光色分区'},
  event:{景别:'景别',焦段:'焦段',机位:'机位|摄影机机位',构图:'构图|画面构图',运镜:'运镜|镜头语言|摄影机运动',表演与动作:'表演与动作|动作与表演|画面动作|表演|动作设计',台词:'台词|对白'}
};
export const B_COMPACT_HEADING='【可直接复制的一段式成片提示词】';
const SOUND_NAMES=['对白','环境声','动作声'], TAIL_NAMES=['表演重点','群演设计','负向限制'];
const noMusic=s=>/(?:无|没有|不加|不用|不生成|禁止(?:生成)?)(?:任何)?\s*(?:BGM|配乐|背景音乐)/iu.test(s);
const noSubs=s=>/(?:无|没有|不加|不用|不出|不生成|禁止(?:生成|出现)?)\s*字幕/u.test(s);
const noNarr=s=>/(?:无|没有|不加|不用|不出|不生成|禁止(?:生成|出现)?)\s*(?:旁白|画外解说)/u.test(s);
function switches(t,options,add){
  if(options.requireNoBgm!==false&&!noMusic(t))add('B_SOUND_DELIVERY','投喂正文须明确无BGM（无配乐）');
  if(options.requireNoSubtitles!==false&&!noSubs(t))add('B_CAPTION_DELIVERY','投喂正文须明确无字幕');
  if(options.requireNoNarration!==false&&!noNarr(t))add('B_NARRATION_DELIVERY','普通同期声须明确无旁白；画外人物对白不是旁白');
}
const generic=/^(?:动作自然|自然表演|群演不抢戏|不抢主角戏|增强氛围感|保持真实感|电影级质感|声音有层次|按上文|见分镜|已说明|无额外要求|无特殊要求|不适用|无要求|无特别说明)[。！!]?$/u;
function checkSound(section,options,add){
  const sound={};
  for(const raw of section.body.split('\n')){
    const h=rowHead(raw);
    if(!h||!SOUND_NAMES.includes(h.key)) continue;
    if(Object.hasOwn(sound,h.key))add('B_SOUND_DUPLICATE','声音设计重复列 '+h.key,section.line);
    const val=sound[h.key]=h.value.trim();
    if((!filled(val,h.key)&&!/^无[。.]?$/u.test(val))||/^(?:视情况|看需求)[。.]?$/u.test(val)||generic.test(val)||/^(?:真实)?(?:现场)?(?:环境声|同期声|动作声|物理声|人物对白)[。.]?$/u.test(val))add('B_SOUND_VALUE','请写 '+h.key+'：现场听见什么，或明确这类声音在本场没有',section.line);
  }
  for(const k of SOUND_NAMES)if(!Object.hasOwn(sound,k))add('B_SOUND_ROW','声音设计请单列 '+k+'：现场听见什么／本场没有',section.line);
  switches(section.body,options,(code,msg)=>add(code,msg,section.line));section.fields=sound;
}
function tailHasContent(body,label){
  return body.split('\n').some(raw=>{
    const val=raw.replace(/^\s*(?:[-*]|\d+[.、])\s*/u,'').trim(), core=val.replace(/^[^：:\n]{1,12}[：:]\s*/u,'');
    return filled(core,label)&&!generic.test(core)&&core.replace(/[。.]$/u,'')!==label;
  });
}
const sectionName=s=>s.name.split(/[｜|]/u,1)[0].trim();
const allKeys = new Set(Object.values(rows).flatMap(group=>Object.values(group).flatMap(x=>x.split('|'))));
const rowRE=/^[ \t]*(?:[-*][ \t]+)?(?:\*\*)?([^：【】\n：:]{1,18}?)(?:\*\*)?[ \t]*[：:][ \t]*(.*)$/u;
function rowHead(line){
  const m=rowRE.exec(line); if (!m) return null;
  const key=m[1].trim().replace(/^(?:台词|对白)[（(][^）)]{1,6}[）)]$/u,'台词');
  return {key, value:m[2].trim()};
}
function filled(value,key){
  const clean=value.replace(/[，、。\s,.:：；;！!]+$/gu,'').trim();
  if (!clean || /^(?:[—–…_*？?./\-]+|N\/?A|TBD|TODO|NULL|待定.*|待填.*|略|未定|不详|随意|填写.*|（略）|同上|另见上文|见上|按需(?:填写)?|按需选择|按本场(?:决定|设计)?|根据场景|按实际情况|与上相同|不适用|无关|省略|.+(?:填写在此))$/iu.test(clean))return false;
  if(/^(?:无|无镜|不用|不加|否)$/u.test(clean))return ['滤镜','胶片倾向','台词'].includes(key);
  if(/^(?:电影级(?:质感)?|电影感|高级(?:感)?|真实自然|随场景变化|按场景选择|正常|常规|专业|照常|如上|根据摄影需要)$/u.test(clean))return false;
  return clean!==key;
}
// Target format uses one labelled field per row. Explicit next-row values are allowed;
// a new heading/asset/known label always starts a new field and never fills the preceding one.
function fieldMap(body, type, add, line, description){
  const aliases=new Map(Object.entries(rows[type]).flatMap(([key,v])=>v.split('|').map(x=>[x,key])));
  const map=new Map();let field=null;
  for(const ln of body.split('\n')){
    if(/^\s*(?:【|@)/u.test(ln)){field=null;continue;}
    const h=rowHead(ln);
    if(h&&allKeys.has(h.key)){
      const key=aliases.get(h.key);
      if(!key){field=null;continue;}
      if(map.has(key))add('B_FIELD_DUPLICATE',description+' 重复 '+key,line);
      field={text:h.value};map.set(key,field);continue;
    }
    if(h&&field&&!field.text && type!=='camera'){field=null;continue;}
    if(field&&ln.trim()) field.text+=(field.text?'\n':'')+ln.trim();
  }
  for(const k of Object.keys(rows[type])){
    if(type==='event'&&k==='台词'&&!map.has(k))continue;
    if(!map.has(k))add('B_FIELD_MISSING',description+' 缺少逐行字段：'+k,line);
    else if(!filled(map.get(k).text,k))add('B_FIELD_EMPTY',description+' 字段需要本场具体值：'+k,line);
  }
  return Object.fromEntries([...map].map(([k,v])=>[k,v.text]));
}
// Remove just the recognized speech label, not the actual speaker or quoted text. Replace
// characters by spaces so lexical offsets remain meaningful.
function speechScan(input,options){
  const s=input.replace(/^([ \t]*(?:[-*][ \t]+)?(?:\*\*)?(?:台词|对白)(?:[（(][^\n）)]{1,6}[）)])?(?:\*\*)?[ \t]*[：:][ \t]*)/gmu,m=>' '.repeat(m.length));
  const named=[...input.matchAll(/^[ \t]*(?:台词|对白)(?:[（(][^\n）)]{1,6}[）)])?[：:][ \t]*([\p{Script=Han}A-Za-z][\p{Script=Han}A-Za-z ·]{0,11}?)(?:[（(][^\n）)]{1,10}[）)])?\s*[：:]\s*[“"]/gmu)].map(m=>m[1].trim()).filter(n=>!/(?:说|问|答|喊|念|叫|道|应|读|低语|嘀咕|提醒|轻声|低声|回应)$/u.test(n)&&n.length<=7);
  return lexInlineText(s,{...options,speakerNames:[...(options.speakerNames??[]),...named]});
}

export const isCanvasB=id=>id==='canvas-b'||id===B_VERSION;
export function validateCanvasB(text,options,{assetContract,modeCheck,parseTime}){
  const errors=[],add=(code,message,line)=>errors.push({code,message,...(line?{line}:{})});
  const lines=text.split('\n'), lex=speechScan(text,options), marked=lex.structuralText.split('\n');
  errors.push(...lex.errors);
  // Markdown is for the human delivery page only. The copy body must stay separate
  // even if a heading is styled and therefore is not parsed as a plain section.
  if(/^[ \t]*(?:(?:#{1,6}|>)[ \t]+|\*{1,2})+【(?:可直接复制的一段式成片提示词|一段式[^】]*|最终整合[^】]*|本段目标)】/mu.test(lex.structuralText))
    add('MIXED_FORMAT','详细执行稿夹入了用户交付标题或另一份稿；请分别复制');
  if(/(?:按|见|依照|参照|参考|来自)\s*(?:图片|图像|图|视频|音频)[一二三四五六七八九十]+(?=[的中里\s，,。；;]|站位|位置|布局|场景|人物|光源|$)|(?:^|[\s，,：:（(])(?:图片|图像|图|视频|音频)[一二三四五六七八九十]+\s*(?=[=＝：:]|中的|所示|作为|提供|用于)/mu.test(lex.structuralText))
    add('ASSET_TOKEN_FORMAT','素材引用使用实际 @imageN、@videoN 或 @audioN；不使用中文图号');
  const sections=[],shots=[]; let current=null;
  function flush(){if(!current)return;current.body=[current.inlineBody,...lines.slice(current.line,current.until)].filter(Boolean).join('\n').trim();}
  for(let i=0;i<lines.length;i++){
    const h=HEADER.exec(marked[i]), n=NODE.exec(marked[i]);
    if(!n&&!h){if(TIMING_LINE.test(marked[i]))add('SHOT_HEADING_FORMAT','malformed time/event heading',i+1);continue;}
    if(current){current.until=i;flush();}
    if(n){
      const orig=NODE.exec(lines[i]); const bits=orig[3].split(/[｜|]/u).map(s=>s.trim());
      current={line:i+1,title:bits[0],inlineBody:orig[4],start:parseTime(n[1]),end:parseTime(n[2]),number:shots.length+1};
      if(!bits[0]||/^\d+(?:\.\d+)?秒$/u.test(bits[0]))add('EVENT_TITLE','name the event rather than a second count',i+1);
      for(const label of bits.slice(1)){const d=/^(\d+(?:\.\d+)?)\s*秒$/u.exec(label);if(d&&Math.abs(current.end-current.start-Number(d[1]))>1e-7)add('DECLARED_NODE_DURATION','event duration differs from its printed start and end',i+1);}
      current.parent=sections.at(-1)?.name??'';shots.push(current);
    }else{
      if(TIMING_LINE.test(marked[i]))add('SHOT_HEADING_FORMAT','use 【0:00—0:04｜可见事件】',i+1);
      current={name:h[1].trim(),line:i+1,inlineBody:HEADER.exec(lines[i])[2]};
      if(OTHER_FORMAT.test(current.name))add('MIXED_FORMAT','unexpected default-format or duplicate deliverable heading: '+current.name,i+1);
      sections.push(current);
    }
  }
  if(current){current.until=lines.length;flush();}
  const gl=sections.filter(s=>s.name==='全局核心基础设定'),boards=sections.filter(s=>BOARD.test(s.name));
  const global=gl[0],board=boards[0];
  if(gl.length!==1)add('B_GLOBAL','expected exactly one 【全局核心基础设定】');
  const beforeGlobal=text.split('\n').slice(0,(global?.line??1)-1).filter(s=>s.trim());
  if(beforeGlobal.length>1||(beforeGlobal.length===1&&!/^【[^】]+】$/u.test(beforeGlobal[0].trim())))add('PROMPT_PREFIX','optional one-line scene title then global setup');
  if(boards.length!==1||!global||!board||board.line<=global.line)add('B_BOARD','expected one 【N秒分镜设计】 following the global setup');
  if(!shots.length)add('SHOT_MISSING','no actual timed event in B output');
  const spec=[['全局核心基础设定',gl,'global'],['摄影机参数',sections.filter(s=>sectionName(s)==='摄影机参数'),'camera'],['光线设计',sections.filter(s=>sectionName(s)==='光线设计'),'light'],['分镜设计',boards,null],['声音设计',sections.filter(s=>sectionName(s)==='声音设计'),null],...TAIL_NAMES.map(n=>[n,sections.filter(s=>sectionName(s)===n),null])];
  let prev=0;
  for(const [name,found,group] of spec){
    if(found.length!==1){add('B_SECTION','必须且仅有一个【'+name+'】');continue;}
    const section=found[0];
    if(section.line<=prev)add('B_SECTION_ORDER','B 版式顺序：全局、摄影机、光线、时间分镜、声音设计、表演重点、群演设计、负向限制',section.line);
    prev=section.line;
    if(group)section.fields=fieldMap(section.body,group,add,section.line,name);
    if(name==='声音设计')checkSound(section,options,add);
    if(TAIL_NAMES.includes(name)&&!tailHasContent(section.body,name))add('B_TAIL_CONTENT',name+'：写本场能看见的动作、背景或具体限制，不使用空栏或套话',section.line);
  }
  const delta=(a,b)=>Math.abs(a-b)>1e-7;
  for(const [i,shot] of shots.entries()){
    if(!BOARD.test(shot.parent))add('SHOT_LOCATION','timed event outside B storyboard',shot.line);
    if(shot.start===null||shot.end===null||shot.end<=shot.start)add('SHOT_TIME_FORMAT','invalid time range',shot.line);
    if(!i&&shot.start!==0)add('SHOT_START','begin the generation segment at zero',shot.line);
    if(i&&delta(shot.start,shots[i-1].end))add(shot.start<shots[i-1].end?'SHOT_TIME_OVERLAP':'SHOT_TIME_GAP','adjacent time windows must meet',shot.line);
    if(!shot.body)add('EVENT_EMPTY','give the visible action and camera decision',shot.line);
    shot.fields=fieldMap(shot.body,'event',add,shot.line,shot.title);
    const q=speechScan(shot.body,options);
    const speechValue=shot.fields.台词??'', qField=speechScan('台词：'+speechValue,options);
    if(q.dialogue.length!==qField.dialogue.length || q.dialogue.some((d,i)=>qField.dialogue[i]?.text!==d.text) || (q.dialogue.length && !shot.fields.台词))
      add('B_DIALOGUE_FIELD','有对白时把发声人和原句写在本时段的台词行；不用在表演中再念一次',shot.line);
    if(shot.fields.台词 && !/(?:^无(?:对白|台词)?[。.]?$)|(?:^静默[。.]?$)/u.test(speechValue) && (!qField.dialogue.length||qField.dialogue.some(d=>!d.speaker)))
      add('B_DIALOGUE_CUE','台词行须指明说话人并给出引号内的实际台词',shot.line);
    shot.structuralBody=q.structuralText;shot.dialogue=q.dialogue;delete shot.until;delete shot.parent;
  }
  const duration=shots.at(-1)?.end??null;
  if(duration!==null&&(duration<4||duration>30))add('DURATION_RANGE','generation segment must be 4–30 seconds');
  const globalText=global?lexInlineText(global.body,options).structuralText:'';
  const declared=[...globalText.matchAll(/(?:总时长|时长|本段|全段)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*秒/gu)].map(m=>Number(m[1]));
  if(!declared.length)add('B_DURATION','write an explicit duration in global setup (时长：N秒)');
  const fromBoard=board&&BOARD.exec(board.name)[1];
  const title=beforeGlobal[0]??'';
  const titleSeconds=title.match(/[｜|]\s*(\d+(?:\.\d+)?)秒(?=\s*[｜|】])/u)?.[1];
  for(const v of [...declared,fromBoard,titleSeconds,options.expectedDuration].filter(v=>v!==undefined&&v!==null&&v!==''))if(duration!==null&&delta(Number(v),duration))add('DECLARED_DURATION','title/global/storyboard/locked duration must agree with the final time');
  const continuous=/(?:一镜到底|全程不剪切|单一连续镜头|全段同一镜)/u.test(title+'\n'+globalText+'\n'+(board?.body??'')+'\n'+(shots.length===1?shots[0].title:''));
  const declaredCount=[...((title+'\n'+globalText).matchAll(/(?:^|[｜|，,；;：:\s。])(?:共\s*)?(\d+)\s*(?:个镜头|镜)(?=[｜|】\s，,。；;]|$)/gu))].map(m=>Number(m[1]));
  const count=continuous&&shots.length?1:shots.length;
  if(declaredCount.some(n=>n!==count)||(options.expectedShotCount!==undefined&&options.expectedShotCount!==count))add('DECLARED_SHOT_COUNT','stated/locked shot count differs from visible storyboard; one-take phases count as one shot');
  if(continuous&&shots.some(s=>/(?:硬切|切到镜头|反打切入|画面切[至到]|匹配剪辑)/u.test(s.structuralBody.replace(/(?:不(?:做|作|要)?|无|禁止)(?:硬切(?:到|至)?|切到镜头|匹配剪辑)/gu,''))))add('CONTINUOUS_CUT','explicit edit conflicts with the declared continuous take');
  for(const [i,s] of shots.entries()){s.dialogue=s.dialogue.map(q=>({...q,shot_id:'S'+(continuous?1:i+1)}));s.utterances=s.dialogue;}
  const dialogue=shots.flatMap(s=>s.dialogue), dialogueCheck=compareDialogue(dialogue,options.expectedDialogue); errors.push(...dialogueCheck.errors);
  const soundS=sections.find(s=>sectionName(s)==='声音设计'),spokenRule=soundS?.fields?.对白??'';
  if(dialogue.length&&/^(?:无(?:对白|台词)|无人说话|没有(?:人声|对白|台词)|全场无人说话|没人说话)(?:[，。；]|$)/u.test(spokenRule))add('B_SOUND_CONFLICT','分镜中有人说话，声音设计不能声明全场无对白',soundS.line);
  if(lex.dialogue.length!==dialogue.length)add('DIALOGUE_REFERENCE_LOCATION','spoken dialogue belongs at its timed event, once');
  const head=global?.line??1, last=board?.line??1, pre=lines.slice(head-1,last-1).join('\n');
  const asset=assetContract(text,pre,head,last,options,errors,{label:'B 前置绑定区',requireEmpty:false});
  modeCheck(pre,options,errors);
  if(/[{}]|〈[^〉\n]+〉/u.test(lex.structuralText))add('UNFILLED_SLOT','fill template slots before delivery');
  for(const f of auditStandaloneContext(text,{...options,scope:'final',formatProfile:B_VERSION}).findings)if(!errors.some(e=>e.code===f.code&&e.message.includes(f.excerpt)))add(f.code,f.excerpt,f.line);
  for(const s of sections)delete s.until;
  return {ok:!errors.length,errors,facts:{formatProfile:B_VERSION,duration,headings:sections.map(s=>s.name),sections,shots,shotCount:count,continuous,mode:options.generationMode??null,dialogue,dialogueCheck,...asset}};
}

// A presentation may include an independently copyable condensed version. It is never
// accepted as a replacement for the full authoring contract by the detail checker.
export function checkCompact(detailResult,body,options={},deps={}){
  const f=detailResult.facts,errors=[],add=(code,message)=>errors.push({code,message});
  const expected=(f.dialogue??[]).map(({speaker,text})=>({speaker,text})), names=[...new Set(expected.map(d=>d.speaker).filter(Boolean))];
  const compact=String(body??'').trim();
  if(!compact||/[\r\n]|\x60{3}|~{3}/u.test(compact))add('B_COMPACT_FORM','应是可直接复制的单段正文，不含板块标题或围栏');
  const read=speechScan(compact,{...options,expectedDialogue:expected,speakerNames:names});errors.push(...read.errors);
  const visible=read.structuralText;
  if(/【[^】]+】|〈[^〉]+〉/u.test(visible))add('B_COMPACT_FORM','只送一段式正文，不附标题、占位符或另一份提示词');
  const dialogue=compareDialogue(read.dialogue,expected);errors.push(...dialogue.errors);
  const pre=deps.assetContract(visible,visible,1,Infinity,{...options,suppliedAssetTokens:f.assetTokens},errors,{label:'一段式',requireEmpty:false});
  deps.modeCheck(visible,options,errors);
  if(/(?:参考图|图片|图像|按图|参照图|素材图)[一二三四五六七八九十]+/u.test(visible))add('ASSET_TOKEN_FORMAT','素材需用真实小写编号');
  switches(visible,options,add);
  const totals=[...visible.matchAll(/(?:^|[，,；;：:。\s])(?:总时长|时长|全段|全片|全长|总共|共|用时)?[：:\s]*(\d+(?:\.\d+)?)\s*秒(?=[，,；;。\s｜、]|一镜到底|单一连续镜头|全程|共|$)/gu)].map(m=>Number(m[1]));
  if(!totals.length||totals[0]!==f.duration)add('B_COMPACT_DURATION','单段须声明详稿的总秒数，早于镜内局部时长');
  const full=/(?:一镜到底|全程不剪切|单一连续镜头|同一个连续镜头)/u.test(visible);
  const edited=/(?:硬切|(?:画面|镜头)切(?:到|至)|匹配剪辑)/u.test(visible.replace(/(?:不(?:做|作|要)?|无|禁止)(?:硬切(?:到|至)?|切镜|匹配剪辑)/gu,''));
  const counts=[...visible.matchAll(/(?:^|[，,、；;。:\s])(?:共|全段|分成|分为)?\s*(\d+)\s*(?:个镜头|镜)(?=[，,。；;、\s]|$)/gu)].map(m=>Number(m[1]));
  if(f.continuous&&(edited||!full)||(!f.continuous&&f.shotCount>1&&(full||!counts.length))||counts.some(n=>n!==f.shotCount))add('B_COMPACT_EDIT','单段须保留详稿的一镜到底或实际镜数，不另切或合镜');
  // Approved literal anchors can be checked mechanically. Acting and the meaning of
  // camera choices must still be read in both texts; counts are not semantic equivalence.
  if(options.compactAnchors!==undefined&&!Array.isArray(options.compactAnchors))add('B_COMPACT_ANCHOR','compactAnchors 应为须在两份保留的准确画面词串列表');
  else for(const t of options.compactAnchors??[])if(typeof t!=='string'||!t.trim()||!visible.includes(t)||!deps.detail.includes(t))add('B_COMPACT_ANCHOR','两份未都保留指定词串：'+t);
  return {ok:!errors.length,errors,facts:{assets:pre.assetTokens,dialogue:read.dialogue.map(({speaker,text})=>({speaker,text})),dialogueCheck:dialogue,scope:'mechanical source/voice/duration/edit/switch checks; compare acting, image, geography, light and sound by reading both texts'}};
}
