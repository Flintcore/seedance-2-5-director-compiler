// Canvas B 1.x: inspect the final visible text directly, not a seven-block re-render.
import {auditStandaloneContext} from './standalone-context.mjs';
import {lexInlineText} from './inline-dialogue.mjs';
import {compareDialogue} from './dialogue-baseline.mjs';
const HEADER=/^\s*【([^【】\n]+)】\s*(.*?)\s*$/u;
const BOARD=/^(?:(\d+(?:\.\d+)?)\s*秒)?分镜设计$/u;
const NODE=/^\s*【(\d{1,2}:\d{2}(?:\.\d+)?)\s*[-–—~～至]\s*(\d{1,2}:\d{2}(?:\.\d+)?)\s*[｜|]\s*([^【】\n]+)】\s*(.*)$/u;
const OTHER_FORMAT=/^(?:本段目标|参考绑定|时间线|不可出错|(?:可直接复制|最终整合|一段式|整合执行).*)$/u;
const TIMING_LINE=/^\s*【\s*(?:\d+(?:[:：.]|\s*[s秒]\s*[-—–])|镜头\s*\d)/u;
export const isCanvasB = id=>id==='canvas-b'||id==='canvas-b@1.0.0';
export function validateCanvasB(text,options,{assetContract,modeCheck,parseTime}){
  const errors=[],add=(code,message,line)=>errors.push({code,message,...(line?{line}:{})});
  const lines=text.split('\n'), lex=lexInlineText(text,options), marked=lex.structuralText.split('\n');
  errors.push(...lex.errors);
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
  const delta=(a,b)=>Math.abs(a-b)>1e-7;
  for(const [i,shot] of shots.entries()){
    if(!BOARD.test(shot.parent))add('SHOT_LOCATION','timed event outside B storyboard',shot.line);
    if(shot.start===null||shot.end===null||shot.end<=shot.start)add('SHOT_TIME_FORMAT','invalid time range',shot.line);
    if(!i&&shot.start!==0)add('SHOT_START','begin the generation segment at zero',shot.line);
    if(i&&delta(shot.start,shots[i-1].end))add(shot.start<shots[i-1].end?'SHOT_TIME_OVERLAP':'SHOT_TIME_GAP','adjacent time windows must meet',shot.line);
    if(!shot.body)add('EVENT_EMPTY','give the visible action and camera decision',shot.line);
    const q=lexInlineText(shot.body,options);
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
  if(continuous&&shots.some(s=>/(?:硬切到|立即硬切|硬切至|切到镜头|反打切入|画面硬切)/u.test(s.structuralBody.replace(/(?:不|无|禁止)(?:硬切到|硬切至|硬切|切到镜头)/gu,''))))add('CONTINUOUS_CUT','explicit edit conflicts with the declared continuous take');
  for(const [i,s] of shots.entries()){s.dialogue=s.dialogue.map(q=>({...q,shot_id:'S'+(continuous?1:i+1)}));s.utterances=s.dialogue;}
  const dialogue=shots.flatMap(s=>s.dialogue), dialogueCheck=compareDialogue(dialogue,options.expectedDialogue); errors.push(...dialogueCheck.errors);
  if(lex.dialogue.length!==dialogue.length)add('DIALOGUE_REFERENCE_LOCATION','spoken dialogue belongs at its timed event, once');
  const head=global?.line??1, last=board?.line??1, pre=lines.slice(head-1,last-1).join('\n');
  const asset=assetContract(text,pre,head,last,options,errors,{label:'B 前置绑定区',requireEmpty:false});
  modeCheck(pre,options,errors);
  if(options.requireNoBgm!==false&&!/(?:无|没有|不加|不用|不生成|禁止(?:生成)?)(?:任何)?\s*(?:BGM|配乐|背景音乐)/iu.test(lex.structuralText))add('B_SOUND_DELIVERY','state 无BGM for sync-sound delivery');
  if(options.requireNoSubtitles!==false&&!/(?:无|没有|不加|不用|不出|不生成|禁止(?:生成|出现)?)(?:任何)?\s*字幕/u.test(lex.structuralText))add('B_CAPTION_DELIVERY','state 无字幕 for subtitle-free delivery');
  if(/[{}]|〈[^〉\n]+〉/u.test(lex.structuralText))add('UNFILLED_SLOT','fill template slots before delivery');
  for(const f of auditStandaloneContext(text,options).findings)if(!errors.some(e=>e.code===f.code&&e.message.includes(f.excerpt)))add(f.code,f.excerpt,f.line);
  for(const s of sections)delete s.until;
  return {ok:!errors.length,errors,facts:{formatProfile:'canvas-b@1.0.0',duration,headings:sections.map(s=>s.name),sections,shots,shotCount:count,continuous,mode:options.generationMode??null,dialogue,dialogueCheck,...asset}};
}
