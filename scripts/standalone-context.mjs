// Maintenance-only audit of explicit context dependencies, NOT a generation gate.
// It cannot infer upload state, read image labels, prove geometry, or judge all prose.
import {lexInlineText} from './inline-dialogue.mjs';

// User-facing selector and its published machine ID; unknown versions fail closed.
export const B_VERSION='canvas-b@2.1.0';
const formatNames=new Set(['摄影方法论格式','canvas-b','画布B','画布 B']);
export function isCanvasB(value){
  if(typeof value!=='string')return false;
  const [name,version,...rest]=value.trim().split('@');
  return !rest.length && formatNames.has(name) && (version===undefined || version===B_VERSION.split('@')[1]);
}
const BLOCK=/^【(本段目标|参考绑定|空间|环境|时间线|声音|不可出错)】/gmu;
const ASSET=/@(image|video|audio)[1-9]\d*/gu;
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function auditStandaloneContext(text,options={}){
  if(options.scope==='design')return {ok:true,skipped:true,coverage:'final-prompt-only',findings:[]};
  text=String(text);const mask=text.split('');
  // Mask only observed spoken dialogue, not every quoted label or instruction.
  for(const q of lexInlineText(text,options).dialogue)
    for(let i=q.start;i<q.end;i++)if(mask[i]!=='\n'&&mask[i]!=='\r')mask[i]=' ';
  const narration=mask.join('');
  const canvas=isCanvasB(options.formatProfile);
  const headings=[...narration.matchAll(canvas?/^[ \t]*【([^】\n]+)】/gmu:BLOCK)].map(m=>({index:m.index,name:m[1]}));
  const findings=[];
  const add=(code,index,excerpt)=>findings.push({code,line:text.slice(0,index).split('\n').length,
    section:headings.filter(h=>h.index<=index).at(-1)?.name??'outside',excerpt});
  const history=[
    /(?:上|前|下|后)(?:一)?(?:个)?(?:生成)?(?:段|片段|segment)/giu,
    /(?:保持|沿用|按照|按|延续|同)(?:此前|之前|原来|前面|先前)(?:的)?(?:位置|状态|造型|声音|声线|音色|设定|光影|构图)/gu,
    /(?:同|沿用|保持)(?:原有|原)(?:声线|音色)/gu,
  ];
  for(const pattern of history)for(const m of narration.matchAll(pattern))add('UNSUBMITTED_HISTORY',m.index,m[0]);
  // A casual token elsewhere is not a binding; actual input authority is explicit.
  const bindingStart=headings.findIndex(h=>h.name===(canvas?'全局核心基础设定':'参考绑定'));
  const bindingText=bindingStart<0?'':narration.slice(headings[bindingStart].index,(canvas?headings.find(h=>/^(?:\d+(?:\.\d+)?\s*秒)?分镜设计$/u.test(h.name))?.index:headings[bindingStart+1]?.index)??narration.length);
  const tokens=new Set([...bindingText.matchAll(ASSET)].map(m=>m[0]));
  const supplied=new Set(Array.isArray(options.suppliedAssetTokens)?options.suppliedAssetTokens:[]);
  if(options.suppliedAssetTokens!==undefined)
    for(const m of narration.matchAll(ASSET))if(!supplied.has(m[0]))add('ASSET_NOT_SUBMITTED',m.index,m[0]);
  const layout=new Set((Array.isArray(options.layoutAssetTokens)?options.layoutAssetTokens:[]).filter(t=>tokens.has(t)&&supplied.has(t)));
  const hasManifest=Array.isArray(options.suppliedAssetTokens)||Array.isArray(options.layoutAssetTokens);
  const bindingOffset=bindingStart<0?-1:headings[bindingStart].index;
  // The standalone CLI may have no upload inventory. An explanation on its own
  // bound image row is not an unresolved instruction to act on an absent diagram.
  function boundImageAt(index){
    if(index<bindingOffset||bindingOffset<0||index>=bindingOffset+bindingText.length)return null;
    const from=narration.lastIndexOf('\n',index-1)+1;
    return /^[ \t]*(?:[-*][ \t]+)?(@image[1-9]\d*)[ \t]*[=＝:：]/u.exec(narration.slice(from,index))?.[1]??null;
  }
  const directions=[
    /(?:按|按照|依|依照)(?:图示|示意图|草图)(?:位置|站位|布局)?/gu,
    /(?:根据|按(?:照)?|沿(?:着)?|顺着|循着|停在|站在|走到|走向|从)(?:示意图|草图|标注图|图中|图上)?(?:上|中)?(?:的)?(?:[红绿黄蓝紫橙白黑]色?)(?:箭头|框|圈)(?:(?:所指|指定|标注|标出|圈出|对应)(?:的)?(?:位置|方向|起点|终点|范围|区域|站位)?|(?:里|内|外|处|旁|中)|(?:往|向|走|站|移动|出发|起步|停|退|转|推进|摇|跟|入画)|(?=[。，；\n]))/gu,
    /(?:示意图|标注图|草图)(?:中|上)?(?:的)?[红绿黄蓝紫橙白黑]色?(?:框|圈|箭头)(?:对应|标注|标出|圈出|所指|指定)?(?:的)?(?:位置|方向|起点|终点|站位|范围|区域)/gu,
  ];
  function describesPhysicalMarker(excerpt){
    const m=/([红绿黄蓝紫橙白黑])色?(框|圈|箭头)/u.exec(excerpt);
    if(!m||/(?:标注图|草图|示意图|图上|图中)/u.test(excerpt))return false;
    const mark=m[1]+'色?'+m[2];
    return new RegExp('(?:地砖|地板|地面|墙面|墙上|门板|招牌|导向牌|路牌|站牌)[^。，、；\\n]{0,8}(?:漆着|喷着|刷着|印着|印有|喷有|贴有|贴着|画着)'+
      '(?:一[支个道圈枚幅只条面])?'+mark,'u').test(narration);
  }
  for(const pattern of directions)for(const m of narration.matchAll(pattern)){
    const owner=boundImageAt(m.index);
    if(owner ? (!hasManifest||layout.has(owner)) : (layout.size||describesPhysicalMarker(m[0])))continue;
    if(!findings.some(f=>f.code==='UNSUBMITTED_DIAGRAM'&&f.line===text.slice(0,m.index).split('\n').length&&f.excerpt===m[0]))
      add('UNSUBMITTED_DIAGRAM',m.index,m[0]);
  }
  // Symbols come from the actual design baseline; generic identifiers are only hints.
  // Photographic T/F stops are not seat/grid IDs. Use nearby optical context,
  // never exempt a user-declared symbol or an unrelated seat marked T4.
  function optical(m){
    const left=narration.slice(Math.max(0,m.index-55),m.index).split(/[。；;\n]/u).at(-1);
    const right=narration.slice(m.index+m[0].length,m.index+m[0].length+16);
    if(/^\s*(?:号?(?:座位|座椅|座|席位|排|柜|门牌))/u.test(right)||/(?:座位|座椅|编号|座号|席位)\s*[:：]?\s*$/u.test(left))return false;
    // A named model in an actual camera/lens/stock row is photographic context,
    // not a reason to enumerate favourite brands. Semantic seat checks above
    // and explicitly declared internal IDs still win.
    const prefix=narration.slice(narration.lastIndexOf('\n',m.index-1)+1,m.index);
    if(canvas && /^[A-Z]\d+$/u.test(m[0])&&/^\s*(?:[-*]\s*)?(?:\*\*)?(?:摄影机(?:机身)?|机身|镜头(?:组)?|胶片倾向|胶片模拟倾向|胶片质感)(?:\*\*)?\s*[：:]/u.test(prefix))return true;
    if(/^[TF]\d+$/u.test(m[0]))return /(?:光圈|通光值|曝光|\d\s*mm|镜头参数)[^。；;\n]{0,20}$/iu.test(left)||/^\s*(?:光圈|档光圈)/u.test(right);
    if(/^S\d+$/u.test(m[0]))return /(?:Cooke|库克)\s*$/iu.test(left)&&/^\/i\b/iu.test(right);
    if(/^V\d+$/u.test(m[0]))return /(?:Kodak|柯达|Vision)\s*$/iu.test(left)&&/^\s*\d+(?:D|T)\b/iu.test(right);
    return false;
  }
  const symbols=new Map((options.internalSymbols??[]).map(s=>[s.id,s]));
  for(const m of narration.matchAll(/\b(?:(?:LOOK|SS|SH|BEAT)[-_]?\d+|[A-Z]\d+)\b/gu))
    if(!symbols.has(m[0])&&!optical(m))symbols.set(m[0],{id:m[0]});
  for(const symbol of symbols.values()){
    if(!symbol.id)continue;
    const pattern=new RegExp(`(?<![A-Za-z0-9_])${escape(symbol.id)}(?![A-Za-z0-9_])`,'gu');
    const explicit=(options.internalSymbols??[]).some(s=>s.id===symbol.id);
    const hits=[...narration.matchAll(pattern)].filter(m=>explicit||!optical(m));if(!hits.length)continue;
    // A visible label needs evidence from an actually supplied + bound asset,
    // or an explicit physical definition in this prompt (not an internal memory).
    const visibleAsset=symbol.visibleInAsset===true&&tokens.has(symbol.sourceAsset)&&supplied.has(symbol.sourceAsset);
    const declared=typeof symbol.definition==='string'&&symbol.definition.trim().length>0&&narration.includes(symbol.definition);
    const physicalLabel=new RegExp(`(?:贴有|标有|标着|印有|写着)[^。\n]{0,18}[“\"']?${escape(symbol.id)}[”\"']?(?:号)?(?:标牌|标签|字样)`).test(narration);
    if(!visibleAsset&&!declared&&!physicalLabel)for(const hit of hits)add('UNRESOLVED_SYMBOL',hit.index,symbol.id);
  }
  return {ok:findings.length===0,skipped:false,coverage:'explicit-dependencies-only',findings};
}
