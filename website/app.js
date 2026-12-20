import {viewer,unpack} from './viewer.js'
import groups from './data/groups.json'
import rows from './data/rows.json'
import benchmark from './data/benchmark.json'
import {Search,Download,Copy,Info,Menu,Scan,Box,Boxes,Layers,ChevronRight,ChevronDown,FileCode,FileArchive,ArrowRight,Maximize,Minimize,ExternalLink,X,Check,SlidersHorizontal} from 'lucide'
const $=id=>document.getElementById(id)
import {openBenchmark} from './benchmark.js'
const {cadirExamples:examples,cadirMeshes:meshes}=window
$('benchmark').onclick=()=>openBenchmark(benchmark, {icon,esc,save,Download,X,Search})
const icon=(spec,size=17)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${spec.map(([tag,attrs])=>`<${tag} ${Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')}/>`).join('')}</svg>`
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const platform={source:'SimpleCAD',fc:'FreeCAD',sw:'SolidWorks',fu:'Fusion 360'}
const sides=['fc','sw']
const mappingSides=['fc','sw','fu']
const label=(s,style='')=>`<span class="label ${style}">${esc(s)}</span>`
const button=(id,title,spec)=>`<button id="${id}" title="${title}" aria-label="${title}">${icon(spec)}</button>`
const mark=$('mark').getContext('2d')
for(let j=0;j<17;j++)for(let i=0;i<17;i++){
 const x=i-8,y=j-8
 if(Math.abs(x)<7&&Math.abs(y)+Math.abs(x)*.55<8.7&&Math.abs(y+Math.abs(x)*.55-1)>0.5&&!(x==0&&y>0)){
 mark.fillStyle=(y<-Math.abs(x)*.55+1?'#0a1d39':x>0?'#49627e':'#0d2948')
 mark.fillRect(i*4.5,j*4.5,3.7,3.7)
 }}
$('searchicon').innerHTML=icon(Search)
$('menu').innerHTML=icon(Menu,20)
$('about').innerHTML=icon(Info,19)
$('export').innerHTML=icon(Download)+'下载示例'
$('group').innerHTML=groups.map((g,i)=>`<option value="${i}">${g}</option>`).join('')
const render=viewer($('viewport'))
let item,ex,side='fc',file='code',mode=false,selected=[],openGroups=new Set([1,2])
const partial=r=>r.levels.some(v=>['语义记录','随草图处理','未支持'].includes(v))||/近似|不保留|未保留|不支持|无独立|仅保留|退化|冻结|不能|无目标|不创建|只保留|固定为|未映射|降级/.test([r.fn,r.sn,JSON.stringify(r.params)].join(''))
const states={pass:'实测通过',partial:'局部通过',fail:'修改失败',invalid_profile:'下游失效',unchanged:'下游未变化',no_binding:'无独立绑定',unverified:'对应待确认',source:'源端参数',ref:'输入引用'}
function number(v){
 if(v==null)return '未读回'
 if(typeof v==='number')return String(Number(v.toFixed(6)))
 return String(v)
}
function editEvidence(r,key,k){
 const e=r.edits?.[k]?.[key]
 if(!e)return ''
 const path=e.path?'<code>'+esc(e.path)+'</code>':''
 const values=e.before!=null?'<div class="editvalues">'+number(e.before)+' → '+number(e.after)+'　读回 '+number(e.read)+' '+esc(e.unit||'')+'</div>':''
 return '<details class="evidence '+e.status+'"><summary>'+icon(ChevronRight,12)+states[e.status]+'</summary>'+values+path+'<div>'+esc(e.note||'原生文件写入并重建，几何变化已核对。')+'</div></details>'
}
function editCounts(set,k){
 const counts={}
 for(const r of set)for(const e of Object.values(r.edits?.[k]||{}))counts[e.status]=(counts[e.status]||0)+1
 return Object.entries(states).filter(([key])=>counts[key]).map(([key,name])=>'<span class="'+key+'">'+name+' '+counts[key]+'</span>').join('')
}
function editSummary(set){
 const n=set.reduce((s,r)=>s+Object.keys(r.edits?.fc||{}).length,0)
 if(!n)return ''
 return '<div class="editstats"><h3>原生参数修改 <small>'+n+' 项 / 平台</small></h3>'+sides.map(k=>'<div><b>'+platform[k]+'</b>'+editCounts(set,k)+'</div>').join('')+
 '<p>按示例重开原生文件，核对写入、读回、重建及几何或特征状态变化。局部通过仅覆盖指定分量、组合操作或存在初始几何偏差的示例。对应待确认表示原生对象有变化，但尚未验证源参数等价性。无独立绑定只描述本例。</p></div>'
}
function tree(k){
 const features=ex.trees[k]
 const rows=features.map(f=>{
  const hint=f.constraints!=null?f.constraints+' 条约束':f.segments!=null?f.segments+' 个元素 · '+f.relations.length+' 条关系':''
  const fixed=['Part::Feature','BaseBody','RefSurface'].includes(f.type)
  return '<li title="'+esc(f.name)+'"><code>'+esc(f.type)+'</code><small>'+(fixed?'独立几何':hint)+'</small></li>'
 }).join('')
 return '<div><strong>'+platform[k]+'</strong><ol>'+rows+'</ol></div>'
}
function verification(data,r){
 const vol=k=>data[k].volume.toFixed(4)
 const metric=(title,src,fn)=>'<tr><td>'+title+'</td><td>'+src+'</td>'+sides.map(k=>'<td>'+fn(k)+'</td>').join('')+'</tr>'
 const docs=[
  ['FreeCAD 曲线','https://freecad.github.io/SourceDoc/d2/d4f/classPart_1_1BSplineCurvePy.html'],
  ['FreeCAD 曲面','https://freecad.github.io/SourceDoc/d5/dca/classPart_1_1BSplineSurfacePy.html'],
  ['SolidWorks 样条','https://help.solidworks.com/2021/english/api/sldworksapi/SOLIDWORKS.Interop.sldworks~SOLIDWORKS.Interop.sldworks.ISketchManager~CreateSplinesByEqnParams2.html'],
  ['SolidWorks 螺旋线','https://help.solidworks.com/2026/english/api/sldworksapi/SolidWorks.Interop.sldworks~SolidWorks.Interop.sldworks.IHelixFeatureData_members.html'],
  ['SolidWorks 布尔操作','https://help.solidworks.com/2026/english/api/swconst/SolidWorks.Interop.swconst~SolidWorks.Interop.swconst.swCombineBodiesOperationType_e.html'],
  ['SolidWorks 导入','https://help.solidworks.com/2022/English/api/sldworksapi/SolidWorks.Interop.sldworks~SolidWorks.Interop.sldworks.ISldWorks~LoadFile4.html']
 ]
 return '<details id="verification"><summary>'+icon(ChevronRight,15)+'原生特征与几何核验 · '+esc(r.example)+(ex.verified?'<small>两端通过</small>':'<small class="deviation">几何偏差</small>')+'</summary>'+
 '<div class="featuretrees">'+sides.map(tree).join('')+'</div><p>原生文件重开后读取的建模对象，省略系统目录和默认基准。独立几何可能没有上游参数关联。特征存在不代表所有参数都可编辑。</p>'+
 '<table><thead><tr><th>检查项</th><th>源模型</th><th>FreeCAD</th><th>SolidWorks</th></tr></thead><tbody>'+
 metric('有效实体数','1',()=>1)+metric('体积 (mm³)',vol('source'),vol)+
 metric('体积相对误差','基准',k=>data[k].volume_error.toExponential(2))+
 metric('质心及边界最大偏差 (mm)','基准',k=>data[k].delta.toExponential(2))+
 '</tbody></table><p>源端与 SolidWorks 读取 STEP，FreeCAD 重开原生文件并重算。每端要求一个有效实体，体积相对误差不超过 0.01%，质心和包围盒各坐标偏差不超过 0.01 mm。</p>'+
 (r.g===5?'<p>FreeCAD 另通过工作平面改参与下游重算测试。</p>':'')+
 '<p>接口参考　'+docs.map(([name,url])=>'<a target="_blank" rel="noopener" href="'+url+'">'+name+' '+icon(ExternalLink,12)+'</a>').join('　')+'</p></details>'
}
function filter(){
 const g=+$('group').value,f=$('filter').value,q=$('q').value.toLowerCase().trim()
 selected=rows.filter(r=>{
 let a=examples[r.example],has=k=>!!meshes[r.example+'/'+k]
 return (!g||g===r.g)&&(!q||JSON.stringify(r).toLowerCase().includes(q))&&(!f||({editable:sides.some(s=>Object.values(r.edits?.[s]||{}).some(e=>['pass','partial'].includes(e.status))),unverified:sides.some(s=>Object.values(r.edits?.[s]||{}).some(e=>e.status==='unverified')),rejected:sides.some(s=>Object.values(r.edits?.[s]||{}).some(e=>['fail','invalid_profile','unchanged','no_binding'].includes(e.status))),verified:!!a.verified,deviation:!!a.audit&&!a.verified,static:!!a.static,both:has('fc')&&has('sw'),fc:has('fc'),sw:has('sw'),fusion_draft:!r.fusion?.status||r.fusion.status.includes('草案'),missing:r.levels.includes('未支持'),partial:partial(r),script:sides.some(k=>a[k]==='仅脚本')})[f])
 })
 $('list').innerHTML=groups.slice(1).map((g,i)=>{
 const list=selected.filter(r=>r.g===i+1)
 if(!list.length)return ''
 return `<details data-group="${i+1}" ${openGroups.has(i+1)||q||+$('group').value||f?'open':''}><summary>${icon(ChevronRight,14)}${g} <small>${list.length}</small></summary>${list.map(r=>`<button class="entry ${item===r?'on':''}" data-api="${r.id}"><b>${esc(r.title)}</b><span>${r.id}</span></button>`).join('')}</details>`
 }).join('')||'<p class="none">没有符合条件的接口</p>'
 $('count').innerHTML=`<span>${selected.length} / ${rows.length} 条记录</span><button id="clear">重置筛选</button>`
 $('clear').onclick=()=>{$('q').value=$('filter').value='';$('group').value=0;filter()}
 if(mode)matrix()
}
$('list').addEventListener('toggle',e=>{
 if($('q').value||+$('group').value||$('filter').value)return
 const d=e.target;d.open?openGroups.add(+d.dataset.group):openGroups.delete(+d.dataset.group)
},true)
$('group').onchange=$('filter').onchange=$('q').oninput=filter
$('q').onkeydown=e=>{if(e.key==='Enter'&&selected.length)choose(selected[0].id)}
function fusionCode(r){
 const m=r.fusion||{}
 const file=examples[r.example].files.manifest
 if(file) return [
  '# Autodesk Fusion Python script · local SimpleCADAPI adapter',
  '# '+r.id+'  '+(m.api||''),
  'import os, sys, json, zlib, base64',
  '# Set CADIR_ROOT to the cadir checkout before launching Fusion.',
  'sys.path.insert(0, os.environ["CADIR_ROOT"])',
  'from simplecadapi_translators.fusion_translator.runtime import FusionGraphRebuilder',
  'from simplecadapi_translators.fusion_translator.source_frames import bind_rotations',
  'import adsk.core, adsk.fusion',
  'def run(context):',
  '    app = adsk.core.Application.get()',
  '    doc = app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)',
  '    design = adsk.fusion.Design.cast(app.activeProduct)',
  '    design.designType = adsk.fusion.DesignTypes.ParametricDesignType',
  '    payload = json.loads(zlib.decompress(base64.b64decode(DATA)))',
  '    bind_rotations(payload)',
  '    part, = payload["definitions"]',
  '    FusionGraphRebuilder(design).rebuild(part["graph"],part["expression_graph"],part["result_node_ids"])',
  '    if not design.computeAll():',
  '        raise RuntimeError("Fusion recompute failed")',
  '    app.activeViewport.fit()',
  'DATA = (', ...file.match(/.{1,90}/g).map(s=>'    "'+s+'"'), ')'
 ].join('\n')
 return [
  '# SimpleCADAPI to Fusion 360 mapping status',
  'import adsk.core',
  'import adsk.fusion',
  '',
  '# SimpleCADAPI operation: '+r.id,
  '# Candidate Fusion API: '+(m.api||'待接入'),
  '# Status: '+(m.status||'待接入')+' · '+(m.verification||'尚未验证'),
  '# Strategy: '+(m.strategy||'暂无映射说明'),
  '# Parameter mapping:',
  ...Object.entries(m.params||{}).map(([key,value])=>'#   '+key+': '+value),
  '',
  'def run(context):',
  '    app = adsk.core.Application.get()',
  '    design = adsk.fusion.Design.cast(app.activeProduct)',
  '    if design is None:',
  '        raise RuntimeError("Open a Fusion 360 design first")',
  '    component = design.rootComponent',
  '    # This page documents the route and evidence. It does not generate this operation.',
  '    return component',
  ''
 ].join('\n')
}
function fusionStatusTone(m){
 const status=m.status||''
 return status.includes('实机验证')?'':status.includes('节点级')?'warn':status.includes('运行时已实现')?'warn':'warn'
}
function fusionGsmSummary(m){
 const g=m.gsm
 if(!g)return ''
 const w=g.weights||{},t=g.thresholds||{}
 return '<div class="result">共享几何签名匹配（GSM）<span>权重 bbox / 中心 / 长度或面积 / 端点 / 法向 = '+[w.bbox,w.center,w.measure,w.endpoints,w.normal].join(' / ')+'；单位 '+esc(g.units||'mm')+'。精确阈值 '+t.exact+'，近似阈值 '+t.approximate+'，候选分离阈值 '+t.separation+' + '+t.relative_separation+' × 最优分数。线段组误差 '+t.group_error+'，端点连接容差 '+t.connection_error+'。实现 '+esc(g.source||'')+'</span></div>'
}
function appendFusionDetail(r){
 const m=r.fusion||{}
 const passed=m.status==='示例实机验证'
 const route=document.createElement('div')
 route.className='route'
 route.innerHTML='<div class="platform"><span class="symbol fu">F</span>'+platform.fu+' '+label(m.status||'映射草案',fusionStatusTone(m))+'</div>'+
  '<h3>'+esc(m.api||'待接入')+'</h3><p>'+esc(m.strategy||'当前没有已核验的 Fusion API 映射。')+'</p>'+
  '<div class="result '+(passed?'ok':'issue')+'">'+(passed?icon(Check,15):icon(Info,14))+esc(m.example_status||'暂无 Fusion 实机示例')+'<span>'+esc(m.verification||'尚未验证')+' '+esc(m.limitation||'')+' '+esc(m.example_note||'')+'</span></div>'+fusionGsmSummary(m)
 $('routes').appendChild(route)
 const table=$('parameters').querySelector('table')
 if(table){
  const header=document.createElement('th')
  header.textContent='Fusion 360（'+(m.status||'待验证')+'）'
  table.tHead.rows[0].appendChild(header)
  const keys=Object.keys(r.defaults)
  Array.from(table.tBodies[0].rows).forEach((row,index)=>{
   const cell=document.createElement('td')
   cell.textContent=(m.params||{})[keys[index]]||'此参数暂无独立映射。'
   const note=document.createElement('small')
   const test=m.edit_tests?.[keys[index]]
   note.textContent=test?`关联编辑 ${test.passed}/${test.tasks} 通过 · ${test.tasks-(test.coupled||0)} 项单独 · ${test.coupled||0} 项联动`:'基准任务未覆盖此参数'
   cell.appendChild(note)
   for(const test of (m.dimension_tests||[]).filter(t=>t.argument===keys[index])){
     const report=document.createElement('small')
     const labels={unbound:'无驱动关系',downstream_rebuild_failed:'下游重建失败',entry_missing:'无参数入口',edit_failed:'写入失败',no_geometry_change:'未观察到变化'}
     report.className=test.status==='passed'?'ok':'issue'
     const result=test.status==='passed'?(test.geometry?'几何变化':'仅尺寸变化'):(labels[test.status]||test.status)
     report.textContent=`独立示例 · ${test.name} · ${test.before} → ${test.after} ${test.unit} · ${result}`
     report.title=test.readback?'读回 '+test.readback:test.reason||result
     cell.appendChild(report)
   }
   row.appendChild(cell)
  })
 }else{
  $('parameters').insertAdjacentHTML('beforeend','<p>Fusion 360 参数映射：'+esc(m.status||'待接入')+'。'+esc(m.verification||'尚未验证。')+'</p>')
 }
 const trace=document.createElement('p')
 trace.textContent='Fusion 360　'+(m.api||'待接入')+' · '+(m.status||'待接入')+' · '+(m.verification||'尚未验证')
 $('trace').appendChild(trace)
}
function choose(id){
 const r=rows.find(x=>x.id===id)||rows.find(x=>x.id==='cut_rsolid')
 item=r;ex=examples[r.example];openGroups.add(r.g);file='code'
 if(location.hash!=='#'+r.id)history.pushState({},'', '#'+r.id)
 document.body.classList.remove('drawer')
 display(false);filter()
 $('heading').innerHTML=`<div class="path">SimpleCADAPI ${icon(ChevronRight,13)} ${groups[r.g]} ${icon(ChevronRight,13)} <span>${r.title}</span></div><h1>${r.id}<span>()</span>${button('copyName','复制接口名',Copy)}</h1>`
 $('copyName').onclick=()=>copy(r.id)
 $('routes').innerHTML=sides.map((k,i)=>`<div class="route"><div class="platform"><span class="symbol ${k}">${k==='fc'?'F':'S'}</span>${platform[k]} ${label(r.levels[i],r.levels[i]==='未支持'?'warn':'')}</div><h3>${esc(r[k])}</h3><p>${esc(r[i?'sn':'fn'])}</p><div class="result ${(ex.audit?ex.audit[k].passed:!!ex.files[k==='fc'?'FCStd':'SLDPRT'])?'ok':'issue'}">${(ex.audit?ex.audit[k].passed:!!ex.files[k==='fc'?'FCStd':'SLDPRT'])?icon(Check,15):icon(Info,14)}${r.g===8&&!ex.files[k==='fc'?'FCStd':'SLDPRT']?'暂未评测 · '+ex[k]:ex[k]}${ex[k+'Why']?'<span>'+esc(ex[k+'Why'])+'</span>':''}</div></div>`).join('')
 $('parameters').innerHTML=`${editSummary([r])}<h2>参数映射 <small>${Object.keys(r.params).length}</small></h2>${Object.keys(r.params).length?`<div class="tablewrap"><table><thead><tr><th>SimpleCADAPI</th><th>FreeCAD</th><th>SolidWorks</th></tr></thead><tbody>${Object.keys(r.defaults).map(key=>`<tr><td><code>${r.defaults[key]==='*'?'*':''}${key}</code>${r.defaults[key]&&r.defaults[key]!=='*'?'<small>默认 '+esc(r.defaults[key])+'</small>':''}</td>${r.params[key].map((v,i)=>'<td>'+esc(v)+editEvidence(r,key,sides[i])+'</td>').join('')}</tr>`).join('')}</tbody></table></div>`:'<p>此操作没有输入参数。</p>'}`
 $('trace').innerHTML=`<h2>操作记录</h2><p>${r.ops.length?r.ops.map(esc).join(' → '):'源端处理，不单独生成几何节点。'}</p>${r.id==='make_select_rshell'?'<p>内部回放操作。本例仅通过 QL 查询已有壳，未生成壳选择节点。</p>':''}<p>simplecadapi_translators/operation_registry.py</p>${sides.map((k,i)=>'<p>'+platform[k]+'　'+[...new Set(r.methods[i].filter(Boolean))].join(' · ')+'</p>').join('')}`
 const steps=Object.entries(r.steps)
 document.querySelector('#verification')?.remove()
 if(ex.audit) $('routes').insertAdjacentHTML('afterend',verification(ex.audit,r))
 $('trace').querySelector('p').textContent=steps.length?'示例记录　'+steps.map(([k,n])=>k+(n>1?' × '+n:'')).join(' → '):'本例未单独记录该节点。'+(r.ops.length?' 适配器声明　'+r.ops.join(' → '):'')
 if(partial(r)&&!r.levels.includes('未支持'))$('heading').querySelector('.path').insertAdjacentHTML('beforeend',label('部分映射','warn'))
 setView(meshes[r.example+'/fc']?'fc':meshes[r.example+'/sw']?'sw':'source',false)
 program();appendFusionDetail(r);$('main').scrollTop=0
 const active=document.querySelector('.entry.on')
 if(active){active.scrollIntoView({block:'nearest'});if(!$('q').value)$('list').scrollTop+=100}
}
function setView(s,keep=true){
 side=s
 const m=meshes[item.example+'/'+s]
 $('tabs').innerHTML=Object.keys(platform).map(k=>`<button class="${side===k?'selected':''}" data-side="${k}">${platform[k]}${meshes[item.example+'/'+k]?'':'<span class="absent"></span>'}</button>`).join('')
 $('tools').innerHTML=button('reset','恢复等测视图',Scan)+button('wire','显示或隐藏轮廓',Box)+button('expand','切换大视图',$('viewport').classList.contains('big')?Minimize:Maximize)
 $('reset').onclick=render.reset
 $('wire').onclick=()=>{$('wire').classList.toggle('off',!render.edges())}
 $('expand').onclick=()=>{$('viewport').classList.toggle('big');$('expand').innerHTML=icon($('viewport').classList.contains('big')?Minimize:Maximize)}
 $('tools').hidden=!m
 $('dimensions').innerHTML=m?`${m.dims.map(x=>+x.toFixed(2)).join(' × ')} mm`:''
 $('axis').innerHTML=m?`<b>${s==='source'?'SOURCE':s==='fc'?'FCSTD':s==='sw'?'SLDPRT / STEP':'FUSION 360'}</b>`:''
 $('empty').hidden=!!m
 if(!m)$('empty').innerHTML=s==='fu'?`<strong>Fusion · ${esc(item.fusion.example_status)}</strong><p>${esc(item.fusion.example_note||'')}</p>`:`<strong>${platform[s]} · ${ex[s]}</strong><p>${esc(ex[s+'Why'])}</p>`
 render.show(m,keep)
}
function pretty(src){
 return src.split('\n').map(l=>{
 if(l.length<62||!l.includes('('))return l
 const pos=l.indexOf('(')
 let depth=0,cols=[],str=''
 for(const c of l.slice(pos+1,-1)){
 if(c===','&&!depth){cols.push(str.trim());str='';continue}
 if('([{'.includes(c))depth++
 if(')]}'.includes(c))depth--
 str+=c
 }
 cols.push(str.trim())
 return l.slice(0,pos+1)+'\n    '+cols.join(',\n    ')+'\n)'
 }).join('\n')
}
function source(){
 if(file==='fu')return fusionCode(item)
 if(file==='code')return pretty(ex.code)
 return new TextDecoder().decode(unpack(ex.files[file]))
}
function program(){
 $('codetabs').innerHTML=`<select id="script" aria-label="代码类型">${Object.entries({code:'SimpleCADAPI',py:'完整程序',fc:'FreeCAD 脚本',sw:'SolidWorks 脚本'}).filter(([k])=>k==='code'||ex.files[k]).map(([k,v])=>`<option value="${k}" ${k===file?'selected':''}>${v}</option>`).join('')}</select><span>Python</span>${button('copycode','复制代码',Copy)}`
 const fusionOption=document.createElement('option')
 fusionOption.value='fu'
 fusionOption.textContent=ex.files.manifest?'Fusion 重建脚本 · 本地适配器':'Fusion 映射说明'
 $('script').appendChild(fusionOption)
 if(file==='fu')$('script').value='fu'
 $('script').onchange=e=>{file=e.target.value;program()}
 $('copycode').onclick=()=>copy(source())
 let lines=source().split('\n'),focus=lines.findIndex(l=>l.includes('.'+item.id+'('))
 if(file==='sw'||file==='fc'){focus=lines.findLastIndex(l=>l.includes(item.ops.at(-1)||item.id))}
 const start=lines.length>250?Math.max(0,focus-10):0
 $('code').innerHTML=lines.slice(start,start+250).map((l,i)=>{
 let t=esc(l).replace(/(\b(?:import|as|from|def|return|True|False|None|with|for|in)\b)|(\b\d+\.?\d*\b)|(\b\w+)(?=\()|(&quot;.*?&quot;)/g,(m,a,b,c)=>`<i class="${a?'kw':b?'num':c?'func':'str'}">${m}</i>`)
 if(l.trim().startsWith('#'))t='<i class="comment">'+esc(l)+'</i>'
 return `<span class="line ${i+start===focus?'focus':''}"><em>${i+start+1}</em><span>${t||' '}</span></span>`
 }).join('')
 const hit=$('code').querySelector('.focus')
 $('code').scrollTop=hit?Math.max(0,hit.offsetTop-110):0
 $('sourceinfo').innerHTML=`<span>${icon(FileCode,15)} ${item.example}${file==='code'?' · 示例片段':lines.length>250?' · 脚本节选':' · 完整程序'}</span><button id="download">${icon(Download,15)}${file==='code'?'程序包':'完整文件'}</button>`
 if(file==='fu')$('sourceinfo').querySelector('span').lastChild.textContent=' · '+(item.fusion?.status||'映射状态待确认')
 $('download').onclick=()=>download(file==='code'?'zip':file)
}
function save(bytes,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes]));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function download(k){
 if(k==='fu'){
  save(new TextEncoder().encode(fusionCode(item)),item.id+'_Fusion.py')
  return
 }
 const ext={fc:'_FreeCAD.py',sw:'_SolidWorks.py',py:'.py',zip:'.zip',FCStd:'.FCStd',SLDPRT:'.SLDPRT',f3d:'.f3d',named:'_dimensions.f3d'}
 if(['py','fc','sw'].includes(k)) return save(unpack(ex.files[k]),item.example+ext[k])
 const link=document.createElement('a')
 link.href=ex.files[k]
 link.download=item.example+ext[k]
 link.click()
}
function matrix(){
 $('matrix').innerHTML=`<h1>映射总表 <small>${selected.length}</small></h1>${editSummary(selected)}<p>Fusion 列逐项列出映射方式及实机证据。实机验证覆盖特定案例与输入，不代表该操作的所有参数组合均已验证。</p><div class="tablewrap"><table><thead><tr><th>SimpleCADAPI</th><th>FreeCAD</th><th>SolidWorks</th><th>Fusion 360 · 映射状态</th></tr></thead><tbody>${selected.map(r=>`<tr data-api="${r.id}"><td><button>${r.title} ${icon(ArrowRight,14)}</button><code>${r.id}</code></td>${sides.map((k,i)=>`<td>${esc(r[k])}<small>${r.levels[i]} · ${examples[r.example][k]}</small><div class="editrow">${editCounts([r],k)}</div></td>`).join('')}<td><code>${esc(r.fusion?.api||'待接入')}</code><small>${esc(r.fusion?.status||'映射草案')} · ${esc(r.fusion?.route_type||'候选路线')}</small><div>${esc(r.fusion?.example_status||'Fusion 示例待接入')}</div></td></tr>`).join('')}</tbody></table></div>`
 $('main').scrollTop=0
}
function display(all){
 mode=all;$('doc').hidden=all;$('matrix').hidden=!all
 $('overview').classList.toggle('active',all);$('detail').classList.toggle('active',!all)
 $('export').innerHTML=icon(Download)+(all?'导出总表':'下载示例')
 if(all)matrix()
}
function modal(title,content){
 $('modal').innerHTML=`<div class="dialoghead"><h2>${title}</h2>${button('close','关闭',X)}</div>${content}`
 $('close').onclick=()=>$('modal').close();$('modal').showModal()
}
$('export').onclick=()=>{
 if(mode){
 const csv=[['API','名称','参数','FreeCAD','SolidWorks','Fusion 360 API','Fusion 路线类型','Fusion 映射状态','Fusion 验证状态','Fusion 参数说明','Fusion 限制','Fusion 示例状态','Fusion 独立尺寸实测','Fusion 重建脚本或说明','FreeCAD 示例','SolidWorks 示例',...sides.flatMap(k=>['状态','原生入口','原值','目标','读回','单位','备注'].map(v=>platform[k]+v))],...selected.flatMap(r=>Object.entries(r.params).concat(Object.keys(r.params).length?[]:[['',['','']]]).map(([k,p])=>[r.id,r.title,k,...p,r.fusion?.api||'待接入',r.fusion?.route_type||'映射草案',r.fusion?.status||'待接入',r.fusion?.verification||'尚未验证',r.fusion?.params?.[k]||'暂无参数映射说明',r.fusion?.limitation||'',r.fusion?.example_status||'暂无 Fusion 实机示例',JSON.stringify((r.fusion?.dimension_tests||[]).filter(t=>t.argument===k)),fusionCode(r),examples[r.example].fc,examples[r.example].sw,...sides.flatMap(s=>{const e=r.edits?.[s]?.[k];return e?[states[e.status],e.path,e.before,e.after,e.read,e.unit,e.note].map(x=>String(x??'')):Array(7).fill('')})]))]
 save('\uFEFF'+csv.map(row=>row.map(s=>'"'+s.replaceAll('"','""')+'"').join(',')).join('\r\n'),'SimpleCAD-mapping.csv');return
 }
 const opts={zip:'源程序与模型包',FCStd:'FreeCAD 原生模型',SLDPRT:'SolidWorks 原生零件',f3d:'Fusion 原生模型',named:'Fusion 命名尺寸示例',fc:'FreeCAD 脚本',sw:'SolidWorks 脚本'}
 modal('下载示例',`<p>${item.title} · ${item.example}</p>`+Object.keys(opts).filter(k=>ex.files[k]).map(k=>`<button class="dl" data-file="${k}">${icon(k==='zip'?FileArchive:FileCode)}${opts[k]} <span>${k==='fc'||k==='sw'?'.py':k==='named'?'.f3d':'.'+k}</span>${icon(Download)}</button>`).join(''))
}
$('about').onclick=()=>modal('数据与验证范围',`<p>SimpleCADAPI 2.3.0.post1 · CADIR</p><p>SDK 的 188 项公开覆盖记录，以及 11 个相关建模与查询接口。包含 6 种内部拓扑选择记录。多个接口可对应同一份完整程序。</p><p>${Object.keys(examples).length} 份源程序。FreeCAD 1.1.1 取得 ${Object.values(examples).filter(x=>x.files.FCStd).length} 份原生模型，SolidWorks 2023 SP5 取得 ${Object.values(examples).filter(x=>x.files.SLDPRT).length} 份原生零件。</p><p>${Object.values(examples).filter(x=>x.verified).length} 组模型通过两端几何核验。共 ${Object.values(examples).filter(x=>x.audit).length} 组完成双平台原生文件重开与几何检查，零件与装配分类未纳入本轮。原生路径、组合映射、语义记录来自适配器声明。模型已生成仅表示保存了目标文件且能读取几何。几何核验不覆盖全部输入组合和特征编辑。</p><p>Autodesk Fusion 取得 ${Object.values(examples).filter(x=>x.files.f3d).length} 份通过保存、重开和实体检查的 F3D。参数栏按固定评测中涉及该字段的任务汇总。联动任务可能涉及多个特征，单项通过仅说明该变量的编辑结果满足判据。</p><p>预览分别来自源端 STL、FreeCAD 实体网格和 SolidWorks 导出的 STEP 以及重开 Fusion 文件后导出的 STEP。尺寸为三角网格轴对齐包围盒，单位 mm。</p>`)
$('overview').onclick=()=>display(true);$('detail').onclick=()=>display(false)
$('menu').onclick=()=>document.body.classList.toggle('drawer')
$('brand').onclick=()=>{$('clear').click();choose('cut_rsolid')}
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-api],[data-side],[data-file]')
 if(t?.dataset.api)choose(t.dataset.api)
 if(t?.dataset.side)setView(t.dataset.side)
 if(t?.dataset.file)download(t.dataset.file)
 if(e.target===$('modal'))$('modal').close()
})
document.addEventListener('keydown',e=>{if(e.key==='Escape'){document.body.classList.remove('drawer');$('viewport').classList.remove('big')}})
let timer
async function copy(s){
 try{await navigator.clipboard.writeText(s);$('toast').textContent='已复制'}
 catch{$('toast').textContent='浏览器未允许复制'}
 clearTimeout(timer);$('toast').classList.add('show');timer=setTimeout(()=>$('toast').classList.remove('show'),1800)
}
window.onpopstate=()=>choose(location.hash.slice(1))
choose(location.hash.slice(1))
