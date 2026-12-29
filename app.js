'use strict';
const $ = id => document.getElementById(id);
const preview = $('preview');
const defaultHTML = `<div class="kb-page"><h1>HTML Document</h1><p class="lede">Short description of this document.</p><details class="kb-section" open><summary><span>Getting started</span></summary><div class="section-body"><p>Click a component in the document tree to edit it. Add new components using the left panel.</p></div></details><p>&nbsp;</p></div>`;
const templates = {
 'Paragraph': '<p>New paragraph</p>',
 'Heading': '<h2>New heading</h2>',
 'Accordion': '<details class="kb-section" open><summary><span>New section</span></summary><div class="section-body"><p>Section content</p></div></details>',
 'Resource card': '<div class="resource-card"><div class="resource-link"><a href="#">Resource title</a></div><div class="resource-desc">Resource description</div></div>',
 'Warning': '<div class="callout warning"><p>Important information</p></div>',
 'License box': '<div class="license-box"><div class="license-head"><strong>License information</strong></div><p>License details</p></div>',
 'Image': '<figure><img src="" alt="Image placeholder"><figcaption>Image caption</figcaption></figure>',
 'List': '<ul><li>First item</li><li>Second item</li></ul>',
 'Container': '<div><p>Container content</p></div>',
 'Link': '<p><a href="https://example.com">Link text</a></p>'
};
const previewCSS = `
:root{--now-color_background--primary:#fff;--now-color_background--secondary:#f1f5f9;--now-color_text--primary:#1f2937;--now-color_text--secondary:#64748b;--now-color_border--primary:#cbd5e1;--now-color_link--primary:#0f6cbd;--now-color_alert--warning-0:#fff7ed;--now-color_alert--warning-2:#f59e0b}
:root[data-theme="dark"]{--now-color_background--primary:#1d2531;--now-color_background--secondary:#2b3543;--now-color_text--primary:#f1f5f9;--now-color_text--secondary:#b7c4d5;--now-color_border--primary:#64748b;--now-color_link--primary:#93c5fd;--now-color_alert--warning-0:#453522;--now-color_alert--warning-2:#fbbf24}
*{box-sizing:border-box}body{margin:0;padding:26px;background:var(--now-color_background--primary);color:var(--now-color_text--primary);font:15px/1.6 Inter,"Segoe UI",Arial,sans-serif} .kb-page{max-width:980px;margin:auto;padding:18px;background:var(--now-color_background--primary);color:var(--now-color_text--primary)}h1{font-size:30px;line-height:1.2;margin:0 0 8px}h2{font-size:20px}h3{font-size:16px}.lede{color:var(--now-color_text--secondary);margin:0 0 24px}.kb-section{border:1px solid var(--now-color_border--primary);border-radius:12px;margin:12px 0 20px;overflow:hidden;background:var(--now-color_background--primary)}.kb-section>summary{padding:14px 18px;background:var(--now-color_background--secondary);border-bottom:1px solid var(--now-color_border--primary);font-weight:600;cursor:pointer}.section-body{padding:16px 18px}.resource-card,.license-box,.stacked-item{padding:14px 16px;border:1px solid var(--now-color_border--primary);border-radius:10px;background:var(--now-color_background--secondary);margin:10px 0}.callout{padding:12px 14px;border:1px solid var(--now-color_border--primary);border-radius:8px;margin:10px 0}.warning{background:var(--now-color_alert--warning-0);border-left:4px solid var(--now-color_alert--warning-2)}a{color:var(--now-color_link--primary)}.resource-desc,.muted{color:var(--now-color_text--secondary)}img{max-width:100%;height:auto}figure{margin:14px 0;padding:10px;border:1px dashed var(--now-color_border--primary)}[data-kb-selected="true"]{outline:3px solid #2563eb!important;outline-offset:2px;position:relative} body *:hover{outline-color:#93c5fd} [data-kb-selected="true"]:empty{min-height:18px} [data-html-editing="true"]{outline:3px solid #16a34a!important;outline-offset:3px;cursor:text!important;min-height:1em}  [data-html-drop-target]{outline:3px dashed #2563eb!important;outline-offset:3px} `;
// Internal identities are held outside the article DOM and never exported.
let elementIds = new WeakMap();
let idCounter = 0;
function internalId(el) {
 if (!elementIds.has(el)) elementIds.set(el, `node-${++idCounter}`);
 return elementIds.get(el);
}
function indexElements(root) {
 internalId(root);
 for (const el of root.querySelectorAll('*')) internalId(el);
}
let selected = null;
let editingRoot = null;
let pendingRootPath = undefined;
let currentHTML = defaultHTML;
let dirty = false;
let history = [];
let historyIndex = -1;
let savedHTML = null;
let savedRootPath = [];
let historyRestoring = false;
let pendingRestorePath = null;
const recoveryKey = 'html-builder.recovery.v1';
const historyLimit = 80;
let pendingSelectionId = null;
let doc;
let dragPayload = null;
let previewDrop = null;
let lastChildByParent = new WeakMap();
let editing = null;
let editingSavedRange = null;
let pendingLinkRange = null;
let pendingLinkExisting = null;
const propertyGroupState = {general:true,layout:false,advanced:false};
const textElements = new Set(['P','H1','H2','H3','H4','H5','H6','SPAN','STRONG','EM','LI','SUMMARY','A','FIGCAPTION']);
const voidElements = new Set(['IMG','BR','HR','INPUT']);
const inlineTags = new Set(['A','SPAN','STRONG','EM','B','I','U','SMALL','CODE']);
function sanitize(html){
 const parser = new DOMParser(); const parsed=parser.parseFromString(html,'text/html');
 parsed.querySelectorAll('script,style,iframe,object,embed,form,base,meta,link').forEach(n=>n.remove());
 for(const el of parsed.body.querySelectorAll('*')){
   for(const attr of [...el.attributes]){
     const name=attr.name.toLowerCase(), value=attr.value.trim();
     if(name.startsWith('on')||name==='srcdoc'||name==='contenteditable'||name==='data-kb-selected'||name==='data-kb-id'||name==='data-html-editing'||name==='draggable')el.removeAttribute(attr.name);
     if(['href','src','xlink:href'].includes(name) && /^(javascript:|data:|vbscript:)/i.test(value))el.removeAttribute(attr.name);
   }
 }
 return parsed.body.innerHTML;
}
function articleHTML(){
 if(!doc)return currentHTML;
 const clone=doc.body.cloneNode(true);
 clone.querySelectorAll('[data-kb-selected],[data-html-editing],[contenteditable],[draggable]').forEach(el=>{for(const a of ['data-kb-selected','data-html-editing','contenteditable','draggable'])el.removeAttribute(a);});
 return clone.innerHTML;
}
function setStatus(msg){$('status').textContent=msg;}
function selectionPath(el){
 if(!el||!doc?.body.contains(el))return [];
 const path=[];while(el&&el!==doc.body){path.unshift([...el.parentElement.children].indexOf(el));el=el.parentElement;}
 return path;
}
function fromSelectionPath(path){
 let el=doc.body;for(const i of path||[]){el=el?.children[i];if(!el)break;}return el||doc.body;
}
function rootPath(){return editingRoot && editingRoot!==doc?.body ? selectionPath(editingRoot) : [];}
function insideRoot(el){return !!(el && editingRoot && (el===editingRoot || editingRoot.contains(el)));}
function protectedNode(el){return !!(el && editingRoot && el===editingRoot);}
function setEditingRoot(el, announce=true){
 if(!doc || !el || !doc.body.contains(el))return;
 editingRoot=el;
 renderTree();renderProperties();renderBreadcrumbs();updateNavigation();
 updateRootControls();
 if(announce)setStatus(`Editing root: ${labelFor(el)} · content cannot be moved outside`);
}
function updateRootControls(){
 const label=$('rootLabel');if(!label)return;
 label.textContent=editingRoot ? labelFor(editingRoot) : 'body';
 $('setRootBtn').disabled=!selected||selected===doc?.body;
 $('resetRootBtn').disabled=!editingRoot||editingRoot===doc?.body;
}
function handleHistoryShortcut(e){
 if(!(e.ctrlKey||e.metaKey)||e.altKey)return false;
 const key=e.key.toLowerCase();
 if(key!=='z'&&key!=='y')return false;
 // Allow the browser's native text history while an in-place edit is active.
 if(editing && editing.el.contains(e.target))return false;
 e.preventDefault();e.stopPropagation();
 restoreHistory(key==='y'||e.shiftKey ? 1 : -1);
 return true;
}
function updateHistoryControls(){
 $('undoBtn').disabled=historyIndex<=0;
 $('redoBtn').disabled=historyIndex<0||historyIndex>=history.length-1;
 $('dirtyIndicator').hidden=!dirty;
 document.title=(dirty?'* ':'')+'HTML Builder';
}
function persistRecovery(){
 try{if(dirty)localStorage.setItem(recoveryKey,JSON.stringify({version:1,html:articleHTML(),editingRootPath:rootPath(),updated:Date.now()}));
 else localStorage.removeItem(recoveryKey);}catch(e){console.warn('Recovery storage unavailable',e);}
}
function resetHistory(){
 const html=articleHTML();history=[{html,path:[],rootPath:rootPath()}];historyIndex=0;savedHTML=html;savedRootPath=rootPath();dirty=false;
 updateHistoryControls();persistRecovery();
}
function recordHistory(){
 if(historyRestoring||!doc)return;
 const html=articleHTML();currentHTML=html;
 if(history[historyIndex]?.html!==html || JSON.stringify(history[historyIndex]?.rootPath)!==JSON.stringify(rootPath())){
  history=history.slice(0,historyIndex+1);
  history.push({html,path:selectionPath(selected),rootPath:rootPath()});
  if(history.length>historyLimit)history.shift();
  historyIndex=history.length-1;
 }
 dirty=html!==savedHTML || JSON.stringify(rootPath())!==JSON.stringify(savedRootPath);updateHistoryControls();persistRecovery();
 setStatus(dirty?'Unsaved changes':'All changes saved');
}
function markDirty(){recordHistory();}
function restoreHistory(direction){
 if(editing)finishEditing(false);
 const next=historyIndex+direction;
 if(next<0||next>=history.length)return;
 historyIndex=next;historyRestoring=true;
 pendingRestorePath=history[next].path;
 pendingRootPath=history[next].rootPath;
 load(history[next].html);
 dirty=history[next].html!==savedHTML || JSON.stringify(history[next].rootPath)!==JSON.stringify(savedRootPath);
 updateHistoryControls();persistRecovery();
}
function setClean(){
 savedHTML=articleHTML();savedRootPath=rootPath();dirty=false;updateHistoryControls();persistRecovery();
}

function load(html){if(editing)finishEditing(true);currentHTML=sanitize(html);selected=null;editingRoot=null;elementIds=new WeakMap();idCounter=0;preview.srcdoc=`<!doctype html><html data-theme="${$('theme').value}"><head><meta charset="utf-8"><style>${previewCSS}</style></head><body>${currentHTML}</body></html>`;}
preview.addEventListener('load',()=>{
 doc=preview.contentDocument;
 indexElements(doc.body);
 if(pendingRootPath!==undefined){editingRoot=fromSelectionPath(pendingRootPath);pendingRootPath=undefined;}
 else editingRoot=doc.body.querySelector('.kb-page')||doc.body;
 setupPreviewDnD();
 doc.addEventListener('click',e=>{
  const target=e.target.closest('body *');
  if(editing){
   if(editing.el.contains(e.target))return;
   finishEditing(false);
  }
  if(target && target!==doc.body){e.preventDefault();e.stopPropagation();selectNode(target);}
 });
 doc.addEventListener('dblclick',e=>{
  const target=e.target.closest('body *');
  if(!target)return;
  const leaf=target.closest('p,h1,h2,h3,h4,h5,h6,li,summary,figcaption,span,a,strong,em');
  if(!leaf || !doc.body.contains(leaf))return;
  e.preventDefault();e.stopPropagation();beginEditing(leaf);
 });
 doc.addEventListener('keydown',e=>{
  if(handleHistoryShortcut(e))return;
  if(!editing)return;
  if(e.key==='Escape'){e.preventDefault();finishEditing(true);}
 });
 doc.addEventListener('selectionchange',saveEditingSelection);

 selectNode(fromSelectionPath(pendingRestorePath));pendingRestorePath=null;historyRestoring=false;
 if(historyIndex<0)resetHistory();
 renderTree();updateRootControls();updateHistoryControls();updateElementActions();setStatus(dirty?'Unsaved changes':'Ready · click an element to select it');
});
function selectNode(node){
 if(editing && node!==editing.el)finishEditing(false);
 if(!node || !doc?.body.contains(node))return;
 if(selected?.isConnected)selected.removeAttribute('data-kb-selected');
 if(selected?.parentElement)lastChildByParent.set(selected.parentElement,selected);
 selected=node;internalId(node);
 if(selected!==doc.body)selected.setAttribute('data-kb-selected','true');
 renderTree();renderProperties();renderBreadcrumbs();updateNavigation();updateRootControls();updateElementActions();
}

// In-place rich-text editing: only the selected text element becomes contenteditable.
// Formatting commands run in the preview document, so the native selection is retained.
function beginEditing(el){
 if(editing)finishEditing(false);
 selectNode(el);
 editing={el,original:el.innerHTML};
 editingSavedRange=null;
 el.setAttribute('contenteditable','true');
 el.setAttribute('data-html-editing','true');
 el.removeAttribute('draggable');
 $('editingLabel').textContent='Editing <'+el.tagName.toLowerCase()+'>';
 $('editingToolbar').hidden=false;updateElementActions();
 el.focus();
 const range=doc.createRange();range.selectNodeContents(el);range.collapse(false);
 const selection=doc.getSelection();selection.removeAllRanges();selection.addRange(range);
 saveEditingSelection();
 setStatus('Editing text · Done to save · Escape to cancel');
}
function saveEditingSelection(){
 if(!editing)return;
 const sel=doc.getSelection();if(!sel?.rangeCount)return;
 const range=sel.getRangeAt(0);
 if(editing.el.contains(range.commonAncestorContainer))editingSavedRange=range.cloneRange();
}
function restoreEditingSelection(){
 if(!editing)return;
 editing.el.focus();
 if(editingSavedRange){
  try{const sel=doc.getSelection();sel.removeAllRanges();sel.addRange(editingSavedRange.cloneRange());}catch(_e){}
 }
}
function finishEditing(cancel=false){
 if(!editing)return;
 const {el,original}=editing;
 if(cancel)el.innerHTML=original;
 el.removeAttribute('contenteditable');el.removeAttribute('data-html-editing');
 editing=null;editingSavedRange=null;
 $('editingToolbar').hidden=true;updateElementActions();
 if(!cancel && el.innerHTML!==original)markDirty();
 renderTree();renderProperties();renderBreadcrumbs();
 setStatus(cancel?'Text edit cancelled':'Text edit finished');
}
function formatEditing(command){
 if(!editing)return;
 if(command==='createLink'){
  saveEditingSelection();
  const saved=editingSavedRange?.cloneRange();
  if(!saved || !editing.el.contains(saved.commonAncestorContainer)){
   setStatus('Select text or position the cursor inside the edited element');return;
  }
  const ancestor=saved.commonAncestorContainer.nodeType===1?saved.commonAncestorContainer:saved.commonAncestorContainer.parentElement;
  const existing=ancestor.closest('a');
  pendingLinkRange=saved;
  pendingLinkExisting=existing && editing.el.contains(existing)?existing:null;
  $('linkUrl').value=pendingLinkExisting?.getAttribute('href')||'https://';
  $('linkText').value=pendingLinkExisting?.textContent||saved.toString()||'';
  $('linkTextRow').hidden=!saved.collapsed&&!pendingLinkExisting;
  $('linkDialog').showModal();
  $('linkUrl').focus();
 }else{
  restoreEditingSelection();
  const applied=doc.execCommand(command,false,null);
  saveEditingSelection();
  if(!applied)setStatus('Formatting command not supported here');
 }
}
$('editingToolbar').addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault();});
$('editingToolbar').addEventListener('click',e=>{
 const button=e.target.closest('[data-format]');if(button)formatEditing(button.dataset.format);
});
$('cancelLink').onclick=()=>{$('linkDialog').close();pendingLinkRange=null;pendingLinkExisting=null;};
$('linkForm').addEventListener('submit',e=>{
 e.preventDefault();
 if(!editing || !pendingLinkRange){$('linkDialog').close();return;}
 const url=$('linkUrl').value.trim();
 if(!url || /^(javascript:|data:|vbscript:)/i.test(url)){setStatus('Invalid link URL');return;}
 const range=pendingLinkRange.cloneRange();
 if(!editing.el.contains(range.commonAncestorContainer)){setStatus('Text selection is no longer available');return;}
 try{
  let link=pendingLinkExisting;
  if(link && link.isConnected){link.setAttribute('href',url);if($('linkText').value.trim())link.textContent=$('linkText').value;}
  else{
   link=doc.createElement('a');link.setAttribute('href',url);
   if(range.collapsed){link.textContent=$('linkText').value.trim()||url;range.insertNode(link);}
   else{link.append(range.extractContents());range.insertNode(link);}
  }
  const after=doc.createRange();after.setStartAfter(link);after.collapse(true);
  editingSavedRange=after.cloneRange();
  $('linkDialog').close();pendingLinkRange=null;pendingLinkExisting=null;
  restoreEditingSelection();setStatus('Link applied · click Done to commit');
 }catch(err){setStatus('Could not insert link: '+err.message);}
});
$('finishEdit').onclick=()=>finishEditing(false);
$('cancelEdit').onclick=()=>finishEditing(true);

function labelFor(el){let name=el.tagName.toLowerCase();if(el.className && typeof el.className==='string')name+='.'+el.className.trim().split(/\s+/).slice(0,2).join('.');const content=el.textContent?.trim().slice(0,28);return `${name}${content?' · '+content:''}`;}
function renderTree(){
 const tree=$('tree');tree.replaceChildren();if(!doc)return;
 const draw=(el,parent,depth)=>{
  if(depth>18)return;
  const row=document.createElement('button');row.className='tree-row'+(el===selected?' selected':'');row.textContent=labelFor(el);row.title=`${internalId(el)} · ${el.tagName.toLowerCase()}${protectedNode(el)?' · protected editing root':''}`;row.onclick=()=>selectNode(el);row.draggable=el!==doc.body&&!protectedNode(el);row.dataset.nodeId=internalId(el);wireTreeDnD(row,el);parent.appendChild(row);
  const kids=[...el.children];if(kids.length){const wrap=document.createElement('div');wrap.className='tree-children';parent.appendChild(wrap);kids.forEach(child=>draw(child,wrap,depth+1));}
 };
 draw(doc.body,tree,0);
}
function field(name,value,onChange,multiline=false){const wrap=document.createElement('div');wrap.className='field';const label=document.createElement('label');label.textContent=name;const input=document.createElement(multiline?'textarea':'input');input.value=value??'';input.addEventListener('change',()=>onChange(input.value));wrap.append(label,input);return wrap;}

function renderBreadcrumbs(){
 const bar=$('breadcrumbs');bar.replaceChildren();if(!doc||!selected)return;
 const chain=[];let n=selected;
 while(n && doc.body.contains(n)){chain.unshift(n);if(n===doc.body)break;n=n.parentElement;}
 for(const [i,el] of chain.entries()){
  if(i){const sep=document.createElement('span');sep.textContent='›';sep.className='crumb-separator';bar.append(sep);}
  const btn=document.createElement('button');btn.className='crumb'+(el===selected?' active':'');
  btn.textContent=el.tagName.toLowerCase()+(el.classList?.length?'.'+[...el.classList].slice(0,1).join(''):'');
  btn.title='Select '+labelFor(el);btn.onclick=()=>selectNode(el);bar.append(btn);
 }
}
function updateNavigation(){
 $('parentBtn').disabled=!selected||selected===doc?.body;
 $('childBtn').disabled=!selected||!selected.children.length;
}
function propertyGroup(box,key,title){
 const group=document.createElement('details');group.className='property-section';group.open=propertyGroupState[key];
 const summary=document.createElement('summary');summary.textContent=title;group.append(summary);
 const content=document.createElement('div');content.className='property-section-content';group.append(content);
 group.addEventListener('toggle',()=>{propertyGroupState[key]=group.open;});
 box.append(group);return content;
}

function updateElementActions(){
 const bar=$('elementActions');
 if(!doc || !selected || selected===doc.body || !selected.isConnected || editing){bar.hidden=true;return;}
 const wrap=document.querySelector('.preview-wrap');
 const frame=preview.getBoundingClientRect();
 const rect=selected.getBoundingClientRect();
 const scale=frame.width/(preview.clientWidth||1);
 const wrapRect=wrap.getBoundingClientRect();
 const left=frame.left-wrapRect.left+wrap.scrollLeft+rect.right*scale+6;
 const top=frame.top-wrapRect.top+wrap.scrollTop+rect.top*scale;
 bar.style.left=Math.max(0,Math.min(left,wrap.scrollWidth-40))+'px';
 bar.style.top=Math.max(0,top)+'px';
 const canModify=!protectedNode(selected) && insideRoot(selected);
 bar.querySelector('[data-action="delete"]').disabled=!canModify;
 bar.querySelector('[data-action="duplicate"]').disabled=!canModify;
 bar.querySelector('[data-action="up"]').disabled=!canModify||!selected.previousElementSibling;
 bar.querySelector('[data-action="down"]').disabled=!canModify||!selected.nextElementSibling;
 bar.hidden=false;
}
$('elementActions').addEventListener('click',e=>{
 const action=e.target.closest('button')?.dataset.action;
 if(!action)return;
 if(action==='delete')deleteSelected();
 else if(action==='duplicate')cloneSelected();
 else if(action==='up')moveSelected(-1);
 else if(action==='down')moveSelected(1);
 updateElementActions();
});
window.addEventListener('resize',updateElementActions);
document.querySelector('.preview-wrap').addEventListener('scroll',updateElementActions,{passive:true});
preview.addEventListener('load',()=>{
 doc?.defaultView?.addEventListener('scroll',updateElementActions,{passive:true});
 doc?.defaultView?.addEventListener('resize',updateElementActions);
});
function renderProperties(){
 const box=$('properties');box.replaceChildren();if(!selected)return;
 const el=selected;
 const meta=document.createElement('strong');meta.textContent=`<${el.tagName.toLowerCase()}>${protectedNode(el)?' · Protected root':''}`;
 const idLabel=document.createElement('div');idLabel.className='internal-id';idLabel.textContent=`Editor ID: ${internalId(el)} (not exported)`;
 box.append(meta,idLabel);
 if(el===doc.body){box.appendChild(document.createTextNode('Select an element to edit its properties.'));return;}
 const apply=fn=>{fn();markDirty();renderTree();renderProperties();renderBreadcrumbs();};
 const general=propertyGroup(box,'general','General properties');
 general.appendChild(field('HTML id attribute',el.id,v=>apply(()=>{if(v)el.id=v;else el.removeAttribute('id');})));
 general.appendChild(field('CSS classes',el.className,v=>apply(()=>el.className=v)));
 general.appendChild(field('Title / tooltip',el.getAttribute('title')||'',v=>apply(()=>{if(v)el.setAttribute('title',v);else el.removeAttribute('title');})));
 if(textElements.has(el.tagName))general.appendChild(field('Text',el.textContent,v=>apply(()=>{el.textContent=v;}),true));
 else if(el.tagName==='IMG'){
  general.appendChild(field('Image URL',el.getAttribute('src')||'',v=>apply(()=>{if(!/^\s*(javascript:|data:)/i.test(v))el.setAttribute('src',v);} )));
  general.appendChild(field('Alt text',el.getAttribute('alt')||'',v=>apply(()=>el.setAttribute('alt',v))));
 }
 if(el.tagName==='A')general.appendChild(field('Link URL',el.getAttribute('href')||'',v=>apply(()=>{if(!/^\s*(javascript:|data:)/i.test(v))el.setAttribute('href',v);} )));
 if(el.tagName==='DETAILS'){
  const row=document.createElement('label');const cb=document.createElement('input');cb.type='checkbox';cb.checked=el.open;cb.onchange=()=>apply(()=>{el.open=cb.checked;});row.append(cb,' Open in preview');general.append(row);
 }
 const layout=propertyGroup(box,'layout','Layout and spacing');
 const styleField=(label,property)=>layout.appendChild(field(label,el.style.getPropertyValue(property),v=>apply(()=>{if(v.trim())el.style.setProperty(property,v.trim());else el.style.removeProperty(property);} )));
 styleField('Display (block, flex, grid...)','display');styleField('Width (px, %, auto...)','width');
 styleField('Padding','padding');styleField('Margin','margin');styleField('Gap','gap');styleField('Text align','text-align');
 const advanced=propertyGroup(box,'advanced','Advanced CSS and HTML');
 advanced.appendChild(field('Inline CSS',el.getAttribute('style')||'',v=>apply(()=>{if(v.trim())el.setAttribute('style',v);else el.removeAttribute('style');}),true));
 advanced.appendChild(field('Element HTML',el.outerHTML,v=>{
  const fragment=doc.createElement('template');fragment.innerHTML=sanitize(v);const replacement=fragment.content.firstElementChild;
  if(!replacement){setStatus('Invalid HTML');return;}
  if(protectedNode(el)){setStatus('Protected root cannot be replaced; edit its attributes instead');return;}
  el.replaceWith(replacement);markDirty();selectNode(replacement);
 },true));
}

function addComponent(name){
 if(!doc)return;
 const template=doc.createElement('template');template.innerHTML=templates[name];const node=template.content.firstElementChild;if(!node)return;
 const target=selected&&insideRoot(selected)?selected:editingRoot||doc.body;internalId(node);
 // Insert into structural containers, otherwise as sibling after current element.
 const containers=new Set(['BODY','DIV','SECTION','ARTICLE','MAIN','ASIDE','DETAILS','UL','OL','FIGURE']);
 if(containers.has(target.tagName)){
   if(target.tagName==='DETAILS' && target.querySelector(':scope > summary')){
    const last=target.lastElementChild; if(last?.tagName==='SUMMARY')last.after(node);else target.append(node);
   }else target.append(node);
 }else if(target.parentElement && target!==editingRoot){target.after(node);}else editingRoot.append(node);
 markDirty();selectNode(node);setStatus(`Added ${name}`);
}
function moveSelected(dir){if(!selected||selected===doc.body||protectedNode(selected))return;const el=selected;if(dir<0 && el.previousElementSibling)el.previousElementSibling.before(el);if(dir>0 && el.nextElementSibling)el.nextElementSibling.after(el);markDirty();selectNode(el);}
function cloneSelected(){if(!selected||selected===doc.body||protectedNode(selected))return;const el=selected.cloneNode(true);el.removeAttribute('data-kb-selected');indexElements(el);selected.after(el);markDirty();selectNode(el);}
function deleteSelected(){if(!selected||selected===doc.body||protectedNode(selected))return;const next=selected.parentElement;selected.remove();markDirty();selectNode(next);}
function openSource(){if(editing)finishEditing(false);$('sourceText').value=articleHTML();$('sourceDialog').showModal();}
function filtersHTML(){return [{name:'HTML',extensions:['html','htm']},{name:'All files',extensions:['*']}];}
function filtersProject(){return [{name:'HTML Builder Project',extensions:['htmlproj']},{name:'JSON project',extensions:['json']},{name:'Legacy KB project',extensions:['kbproj']}];}
async function importFile(project=false){const file=await window.kbFiles.open(project?filtersProject():filtersHTML());if(!file)return;try{
 let html=file.content;if(project){const data=JSON.parse(file.content);if(!data || typeof data.html!=='string')throw Error('Project must contain an HTML string');if(data.format && !['html-builder','kb-article-builder'].includes(data.format))throw Error('Unsupported project format');html=data.html;pendingRootPath=Array.isArray(data.editingRootPath)?data.editingRootPath:undefined;}
 if(!project)pendingRootPath=undefined;
 load(html);history=[];historyIndex=-1;savedHTML=null;dirty=false;persistRecovery();setStatus(`Opened ${file.name}`);
}catch(err){alert('Could not open file: '+err.message);}}
async function exportFile(project=false){const html=articleHTML();const content=project?JSON.stringify({format:'html-builder',version:1,html,editingRootPath:rootPath()},null,2):html;const name=project?'document.htmlproj':'document.html';const path=await window.kbFiles.save({name,content,filters:project?filtersProject():filtersHTML()});if(path){if(project)setClean();setStatus(`${project?'Saved project':'Exported HTML'}: ${path.split(/[\\/]/).pop()}`);}}
for(const name of Object.keys(templates)){const btn=document.createElement('button');btn.textContent='+ '+name;btn.draggable=true;btn.title='Drag into preview or document tree, or click to add';btn.addEventListener('dragstart',e=>startDrag(e,{kind:'template',name}));btn.onclick=()=>addComponent(name);$('components').append(btn);}

// Drag and drop operates on the actual document DOM; internal WeakMap IDs remain stable.
const blockTags = new Set(['DIV','SECTION','ARTICLE','MAIN','ASIDE','HEADER','FOOTER','NAV','DETAILS','FIGURE','BLOCKQUOTE','UL','OL','LI','TABLE','TBODY','THEAD','TFOOT','TR','TD','TH']);
const inlineOnly = new Set(['P','SPAN','A','STRONG','EM','B','I','U','SMALL','CODE','H1','H2','H3','H4','H5','H6','SUMMARY','BUTTON','LABEL']);
function findNodeById(id){
 if(!doc)return null;
 return [doc.body,...doc.body.querySelectorAll('*')].find(el=>internalId(el)===id)||null;
}
function startDrag(e,payload){
 dragPayload=payload;
 e.dataTransfer.effectAllowed=payload.kind==='node'?'move':'copy';
 e.dataTransfer.setData('text/plain','html-builder-drag');
}
function draggedNode(){return dragPayload?.kind==='node'?findNodeById(dragPayload.id):null;}
function nodeFromPayload(){
 if(dragPayload?.kind==='node')return draggedNode();
 if(dragPayload?.kind==='template'){
  const template=doc.createElement('template');template.innerHTML=templates[dragPayload.name];
  return template.content.firstElementChild;
 }
 return null;
}
function canPlace(node,target,position){
 if(!node||!target||!doc.body.contains(target))return false;
 if(!insideRoot(target))return false;
 if(node===doc.body || protectedNode(node))return false;
 if(!insideRoot(target))return false;
 if(dragPayload?.kind==='node' && (node===target||node.contains(target)))return false;
 const parent=position==='inside'?target:target.parentElement;
 if(!parent || !insideRoot(parent))return false;
 if(inlineOnly.has(parent.tagName))return false;
 if(['IMG','BR','HR','INPUT'].includes(parent.tagName))return false;
 if(parent.tagName==='UL'||parent.tagName==='OL')return node.tagName==='LI';
 if(parent.tagName==='TABLE')return ['CAPTION','COLGROUP','THEAD','TBODY','TFOOT','TR'].includes(node.tagName);
 if(['THEAD','TBODY','TFOOT'].includes(parent.tagName))return node.tagName==='TR';
 if(parent.tagName==='TR')return ['TD','TH'].includes(node.tagName);
 if(parent.tagName==='DETAILS' && node.tagName==='SUMMARY')return ![...parent.children].some(el=>el.tagName==='SUMMARY'&&el!==node);
 if(node.tagName==='SUMMARY')return parent.tagName==='DETAILS';
 if(node.tagName==='LI')return ['UL','OL'].includes(parent.tagName);
 if(['TD','TH'].includes(node.tagName))return parent.tagName==='TR';
 if(node.tagName==='TR')return ['TABLE','TBODY','THEAD','TFOOT'].includes(parent.tagName);
 if(target===editingRoot && position!=='inside')return false;
 return true;
}
function placeNode(target,position){
 const node=nodeFromPayload();
 if(!canPlace(node,target,position)){setStatus('Invalid drop location — choose another element or position');return false;}
 // Keep the required summary as the first child of details.
 if(position==='inside'){
  if(target.tagName==='DETAILS'&&target.firstElementChild?.tagName==='SUMMARY')target.append(node);
  else target.append(node);
 }else if(position==='before'){
  if(target.tagName==='SUMMARY'&&target.parentElement?.tagName==='DETAILS')return false;
  target.before(node);
 }else{
  if(target.tagName==='SUMMARY'&&target.parentElement?.tagName==='DETAILS')target.after(node);
  else target.after(node);
 }
 indexElements(node);markDirty();selectNode(node);
 setStatus(`${dragPayload.kind==='template'?'Added '+dragPayload.name:'Moved element'} · ${position} ${target.tagName.toLowerCase()}`);
 return true;
}
function clearTreeHints(){document.querySelectorAll('.drop-before,.drop-after,.drop-inside').forEach(el=>el.classList.remove('drop-before','drop-after','drop-inside'));}
function treeDropPosition(e,row){const r=row.getBoundingClientRect(),y=(e.clientY-r.top)/r.height;return y<.25?'before':y>.75?'after':'inside';}
function wireTreeDnD(row,el){
 row.addEventListener('dragstart',e=>{e.stopPropagation();startDrag(e,{kind:'node',id:internalId(el)});});
 row.addEventListener('dragover',e=>{
  if(!dragPayload)return;const pos=treeDropPosition(e,row),node=nodeFromPayload();
  if(!canPlace(node,el,pos))return;
  e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect=dragPayload.kind==='node'?'move':'copy';
  clearTreeHints();row.classList.add('drop-'+pos);row.dataset.dropPosition=pos;
 });
 row.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();const pos=treeDropPosition(e,row);clearTreeHints();placeNode(el,pos);dragPayload=null;});
 row.addEventListener('dragleave',()=>row.classList.remove('drop-before','drop-after','drop-inside'));
 row.addEventListener('dragend',()=>{clearTreeHints();dragPayload=null;});
}
function clearPreviewHint(){
 if(previewDrop?.target?.isConnected)previewDrop.target.removeAttribute('data-html-drop-target');
 previewDrop=null;
}
function previewTarget(e){
 const el=e.target?.nodeType===1?e.target:e.target?.parentElement;
 return el?.closest('body *')||doc.body;
}
function previewPosition(e,el){
 if(el===doc.body)return 'inside';
 const r=el.getBoundingClientRect();
 if(!r.height)return 'after';
 const fraction=(e.clientY-r.top)/r.height;
 if(fraction<.22)return 'before';
 if(fraction>.78)return 'after';
 return blockTags.has(el.tagName)?'inside':'after';
}
function setupPreviewDnD(){
 doc.addEventListener('dragstart',e=>{
  if(editing){e.preventDefault();return;}
  const el=previewTarget(e);
  if(el===doc.body||protectedNode(el)||!insideRoot(el)){e.preventDefault();return;}
  startDrag(e,{kind:'node',id:internalId(el)});
 });
 doc.addEventListener('dragover',e=>{
  if(!dragPayload)return;
  let el=previewTarget(e),pos=previewPosition(e,el),node=nodeFromPayload();
  // If an inline leaf cannot contain the block, offer insertion next to it.
  if(!canPlace(node,el,pos) && pos==='inside')pos='after';
  if(!canPlace(node,el,pos)){clearPreviewHint();return;}
  e.preventDefault();e.dataTransfer.dropEffect=dragPayload.kind==='node'?'move':'copy';
  if(previewDrop?.target!==el)clearPreviewHint();
  previewDrop={target:el,position:pos};el.setAttribute('data-html-drop-target',pos);
 });
 doc.addEventListener('drop',e=>{
  if(!dragPayload)return;
  e.preventDefault();const target=previewDrop?.target,position=previewDrop?.position;
  clearPreviewHint();if(target&&position)placeNode(target,position);
  dragPayload=null;
 });
 doc.addEventListener('dragleave',e=>{if(!e.relatedTarget||!doc.documentElement.contains(e.relatedTarget))clearPreviewHint();});
 doc.addEventListener('dragend',()=>{clearPreviewHint();dragPayload=null;});
 // Allow moving existing nodes by dragging the currently selected element in preview.
 doc.addEventListener('mousedown',e=>{
  if(editing)return;
  const el=previewTarget(e);
  for(const node of doc.querySelectorAll('[draggable="true"]'))node.removeAttribute('draggable');
  if(el!==doc.body&&!protectedNode(el)&&insideRoot(el))el.setAttribute('draggable','true');
 });
}
window.addEventListener('dragend',()=>{clearTreeHints();clearPreviewHint();dragPayload=null;});

// Workspace-only preference: not part of exported HTML or .htmlproj files.
const sidebarPreferenceKey='html-builder.properties-collapsed';
function setPropertiesCollapsed(collapsed){
 const layout=$('workspaceLayout'),button=$('toggleProperties'),panel=$('propertiesSidebar');
 layout.classList.toggle('properties-collapsed',collapsed);
 button.setAttribute('aria-expanded',String(!collapsed));
 button.setAttribute('aria-label',collapsed?'Expand properties panel':'Collapse properties panel');
 button.title=collapsed?'Expand properties panel':'Collapse properties panel';
 $('sidebarArrow').classList.toggle('point-left',collapsed);
 panel.setAttribute('aria-hidden',String(collapsed));
 if('inert' in panel)panel.inert=collapsed;
 try{localStorage.setItem(sidebarPreferenceKey,String(collapsed));}catch(_e){}
}
let initialCollapsed=false;
try{initialCollapsed=localStorage.getItem(sidebarPreferenceKey)==='true';}catch(_e){}
setPropertiesCollapsed(initialCollapsed);
$('toggleProperties').onclick=()=>setPropertiesCollapsed(!$('workspaceLayout').classList.contains('properties-collapsed'));
window.addEventListener('keydown',e=>{
 if(handleHistoryShortcut(e))return;
 if(e.ctrlKey&&e.shiftKey&&e.code==='KeyP'){
  e.preventDefault();$('toggleProperties').click();
 }
});

$('setRootBtn').onclick=()=>{if(selected&&selected!==doc.body){setEditingRoot(selected);recordHistory();}};
$('resetRootBtn').onclick=()=>{setEditingRoot(doc.body);recordHistory();};
$('newBtn').onclick=()=>{if(dirty&&!confirm('Discard unsaved changes?'))return;history=[];historyIndex=-1;savedHTML=null;dirty=false;persistRecovery();pendingRootPath=undefined;load(defaultHTML);};
$('openBtn').onclick=()=>importFile(false);$('projectBtn').onclick=()=>importFile(true);
$('undoBtn').onclick=()=>restoreHistory(-1);$('redoBtn').onclick=()=>restoreHistory(1);
$('saveProjectBtn').onclick=()=>exportFile(true);$('exportBtn').onclick=()=>exportFile(false);
$('theme').onchange=()=>{if(doc)doc.documentElement.dataset.theme=$('theme').value;};
$('parentBtn').onclick=()=>{if(selected?.parentElement && doc.body.contains(selected.parentElement))selectNode(selected.parentElement);};
$('childBtn').onclick=()=>{if(!selected)return;const last=lastChildByParent.get(selected);selectNode(last?.parentElement===selected?last:selected.firstElementChild);};
$('zoom').onchange=()=>{const stage=$('preview-stage');stage.style.width=(10000/Number($('zoom').value))+'%';stage.style.height=(10000/Number($('zoom').value))+'%';stage.style.transform='scale('+Number($('zoom').value)/100+')';requestAnimationFrame(updateElementActions);};
$('refreshTreeBtn').onclick=renderTree;
$('sourceBtn').onclick=openSource;$('closeSource').onclick=()=>$('sourceDialog').close();
$('copySource').onclick=async()=>{await navigator.clipboard.writeText($('sourceText').value);setStatus('HTML copied');};
$('applySource').onclick=()=>{const html=$('sourceText').value;pendingRootPath=rootPath();preview.addEventListener('load',()=>{recordHistory();setStatus('HTML source applied · unsaved changes');},{once:true});load(html);$('sourceDialog').close();};
window.addEventListener('beforeunload',e=>{if(dirty){persistRecovery();e.preventDefault();e.returnValue='';}});
let recovery=null;
try{const raw=localStorage.getItem(recoveryKey);if(raw){const data=JSON.parse(raw);if(data?.version===1&&typeof data.html==='string')recovery=data;}}catch(_e){}
if(recovery && confirm('An unsaved HTML Builder document was found. Recover it?')){
 pendingRootPath=Array.isArray(recovery.editingRootPath)?recovery.editingRootPath:undefined;load(recovery.html);
 // Mark recovered content as unsaved after the initial iframe load.
 preview.addEventListener('load',()=>{savedHTML=null;dirty=true;updateHistoryControls();persistRecovery();setStatus('Recovered unsaved document · save your project');},{once:true});
}else{
 try{localStorage.removeItem(recoveryKey);}catch(_e){}
 load(defaultHTML);
}

