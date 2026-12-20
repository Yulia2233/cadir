const format = x => x == null ? '无测值' : x.toFixed(5)
const pct = x => (x*100).toFixed(2)+'%'
const status = {
  equivalent:'几何一致', geometry_mismatch:'几何偏差', geometry_check_failed:'几何未核实',
  geometry_baseline_unverified:'基准未核实', geometry_check_timeout:'几何核验超时',
  entry_missing:'无可写入口', edit_failed:'原生编辑失败', source_no_geometric_change:'源几何未变',
  backend_failed:'建模失败'
}
export function openBenchmark(data,{icon,esc,save,Download,X,Search}){
  const panel=document.getElementById('benchReport')
  const {solidworks:sw,previous:old,freecad:fc,models,edits,results}=data
  const fu=data.fusion
  const nearZero=r=>r.iou!==''&&r.iou!=null&&Number(r.iou)<1e-4
  const noOriginal=r=>r.rr==='True'&&!r.iou
  const recovered=fu?.results.filter(r=>nearZero(r)&&r.review_method&&r.review_method!=='protocol')||[]
  const rawMissing=fu?.results.filter(noOriginal)||[]
  const editReview=t=>t.edited_control_iou!==''&&t.edited_control_iou!=null
  const editLow=t=>editReview(t)&&Number(t.edited_control_iou)<.99
  const reviewedEdits=fu?.edits.filter(editReview)||[]
  const fusionLine=fu? `<tr><td>Autodesk Fusion</td><td><b>${fu.pending?'评测中':pct(fu.esr)}</b> <small>${fu.passed}/${edits} 通过</small></td>
    <td>${fu.processed===models?pct(fu.rr):'已测 '+fu.processed+' 件'} <small>${fu.rebuilt}/${models} 通过</small></td>
    <td>${format(fu.iou)} <small>${fu.measured} 个测值</small></td><td>${fu.edited_check?.measured?`${fu.edited_check.equivalent}/${fu.edited_check.measured}<small>编辑后实体有测值</small>`:'待测'}</td></tr>`:''
  const score=m=>`${format(m.mean)} <small>${m.count} 个测值</small>`
  const line=(name,m)=>`<tr><td>${name}</td><td><b>${pct(m.esr)}</b> <small>${m.passed}/${edits}</small></td>
    <td>${pct(m.rr)} <small>${m.rebuilt}/${models}</small></td>
    <td>${format(m.iou)} <small>${m.measured} 个测值</small></td><td>${m.strict}/${edits}</td></tr>`
  panel.innerHTML=`<div class="dialoghead"><h2 id="benchTitle">跨平台原生编辑实测</h2>
    <button id="endBench" aria-label="关闭">${icon(X,21)}</button></div>
    <p class="benchScope">${models} 个模型 · 每件两项原生编辑 · 每个平台 ${edits} 项任务</p>
    <div class="tablewrap"><table class="benchTotals"><thead><tr><th>平台与批次</th><th>编辑成功率 ESR</th>
    <th>重建成功率 RR</th><th>原协议 IoU</th><th>编辑后几何一致</th></tr></thead><tbody>
    ${fusionLine}${line('FreeCAD',fc)}${line('SolidWorks',sw)}</tbody></table></div>
    ${fu?`<div class="benchTools"><b>Fusion 实机记录</b>
       <button id="fuModels">${icon(Download,16)}重建与 IoU · ${models} 件</button>
       <button id="fuEdits">${icon(Download,16)}原生编辑 · ${edits} 项</button></div>
       <details id="fuReview"><summary>Fusion 逐件核验 · ${fu.rebuilt} 件重建通过 · ${edits-fu.passed-fu.pending} 项编辑未通过</summary>
       <p>${fu.evidence.geometry} 项最终几何变化，${fu.evidence.feature_only} 项仅原生特征尺寸变化。重建后 IoU 与编辑成功率分别统计。</p>
       <p>原协议中，${rawMissing.length} 件无测值，${recovered.length} 件 IoU 低于 0.0001 且已复核。${recovered.length?`这组近零值复核后最低为 ${format(Math.min(...recovered.map(r=>Number(r.reviewed_iou))))}。`:''}全部模型的复核均值为 ${format(fu.reviewed.mean)}（${fu.reviewed.count} 件）。</p>
       ${fu.step_pair?`<p>原协议比较重开后的 STEP 和源程序实体。另将源实体也导出为 STEP 后比较，两份 STEP 的平均 IoU 为 ${format(fu.step_pair.mean)}，共 ${fu.step_pair.measured} 件有测值。</p>`:''}
       ${fu.edited_check?.measured?`<p>编辑后原协议有 ${fu.edited_check.measured} 项取得测值，${fu.edited_check.equivalent} 项通过几何一致性检查。另有 ${reviewedEdits.length} 项取得截面复核值，其中 ${reviewedEdits.filter(editLow).length} 项低于 0.99。复核项与原协议有重叠，筛选阈值不参与 ESR 判定。</p>`:''}
       <div class="benchTools"><b id="fuCount"></b><label>${icon(Search,16)}<input type="search" id="fuQuery" placeholder="模型、参数或任务 ID" aria-label="查找 Fusion 模型"></label>
       <select id="fuFilter" aria-label="Fusion 核验结果"><option value="all">全部模型</option><option value="failed">编辑未通过</option>
       <option value="feature">仅特征尺寸变化</option><option value="different">编辑后原协议未通过</option>
       <option value="editMissing">编辑后原协议缺测</option><option value="editLow">编辑后复核 IoU 低于 0.99</option>
       <option value="nearZero">原协议近零值</option><option value="rawMissing">原协议缺测</option>
       <option value="missing">复核后仍缺测</option><option value="reviewed">有独立复核</option><option value="low">复核后 IoU 低于 0.99</option></select>
       <button id="fuExport">${icon(Download,16)}导出模型</button><button id="fuExportTasks">${icon(Download,16)}导出任务</button></div>
       <div class="tablewrap" style="max-height:390px;overflow:auto"><table><thead><tr><th>模型</th><th>重建</th><th>原协议 IoU</th><th>复核后 IoU</th><th>编辑任务</th></tr></thead><tbody id="fuRows"></tbody></table></div>
       </details>`:''}
    ${fu?.paired_edit?.verified?`<details id="pairedEdit"><summary>参考尺寸替换后的三平台同题复测 · ${fu.paired_edit.results.length}/6 项通过</summary>
      <p>${esc(fu.paired_edit.model)} 的原任务 ${esc(fu.paired_edit.old_tasks.join('、'))} 修改的是参考尺寸，源几何不随之变化。复测改用源程序明确设为驱动的孔半径 hole_r，按正负 5% 分别编辑。三个平台从同一份本机原生基准文件各自运行两项任务，其余 998 项沿用原逐项记录。原始任务及批次统计仍保留，下面的整批 ESR 表示用替换任务更新两项后的结果。</p>
      <div class="tablewrap" style="max-height:360px;overflow:auto"><table><thead><tr><th>平台</th><th>原 ESR</th><th>替换后整批 ESR</th><th>严格几何一致</th></tr></thead><tbody>
      ${['freecad','solidworks','fusion'].map(side=>{const s=fu.paired_edit.platforms[side];return `<tr><td>${esc(side)}</td><td>${s.previous_passed}/1,000（${pct(s.previous_passed/1000)}）</td><td><b>${s.passed}/1,000（${pct(s.esr)}）</b></td><td>${s.strict}/1,000${side==='fusion'?'，原协议编辑后 IoU 有效测值 '+s.edited_check.measured+' 项':''}</td></tr>`}).join('')}</tbody></table></div>
      <div class="tablewrap" style="max-height:360px;overflow:auto"><table><thead><tr><th>平台</th><th>替换任务</th><th>新任务 ID</th><th>目标值读回</th><th>ESR</th><th>编辑后 IoU</th><th>几何一致</th></tr></thead><tbody id="pairedTasks">
      ${fu.paired_edit.results.map(r=>`<tr><td>${esc(({freecad:'FreeCAD',solidworks:'SolidWorks',fusion:'Fusion'})[r.platform])}</td><td>${esc(r.name)} · ${esc(r.before_mm)} → ${esc(r.target_mm)} mm</td><td><code>${esc(r.task_id)}</code></td><td>${esc(r.readback_mm)} mm</td><td>${r.esr?'通过':'未通过'}</td><td>${format(r.edited_iou)}</td><td>${r.equivalent?'通过':'未通过'}</td></tr>`).join('')}</tbody></table></div>
      <div class="benchTools"><button id="pairedEditCsv">${icon(Download,16)}下载六项任务</button></div>
      <p>此对照中 FreeCAD 将尺寸映射为命名式样尺寸，SolidWorks 将尺寸读回为草图约束，Fusion 将其读回为径向尺寸。SolidWorks 的另一个旧 ESR 失败任务已通过尺寸名称同步修复。</p></details>`:''}
    <div class="reviewLine"><b>复核 IoU <small>含近似测量</small></b>
      <span>SolidWorks <b>${score(sw.reviewed)}</b></span><span>FreeCAD <b>${score(fc.reviewed)}</b></span>${fu?.reviewed?`<span>Fusion <b>${score(fu.reviewed)}</b></span>`:''}</div>
    <div class="repairLine">FreeCAD 有 ${fc.assisted} 项经几何签名重绑后通过，单列于原生 ESR 之外。</div>
    <details id="checksBench"><summary>几何复核与辅助修复明细</summary>
    <p>FreeCAD 和 SolidWorks 共 26 项缺测和 20 项近零值采用收敛的网格射线积分，其他测值保留原结果。FreeCAD 一项多工具切除已修复并重测，原生自交已消除，STEP 读回仍有异常标记。</p>
    ${fu?`<p>Fusion 复核后采用原协议 ${fu.reviewed.methods.protocol||0} 件、双向交差集分段积分 ${fu.reviewed.methods.integrated_brep||0} 件、双向实体求交 ${fu.reviewed.methods.bidirectional_brep||0} 件、源程序实体复核 ${fu.reviewed.methods.source_program||0} 件、闭合网格 ${fu.reviewed.methods.converged_mesh||0} 件、STEP 截面积分 ${fu.reviewed.methods.directional_sections||0} 件、原生 F3D 截面积分 ${fu.reviewed.methods.archive_sections||0} 件。未取得可靠测值的 ${fu.rebuilt-fu.reviewed.count} 件不计入均值。</p>`:''}
    <p>剔除容差恢复、多实体、拓扑或数值核验异常项后，SolidWorks 为 ${score(sw.no_flag)}，FreeCAD 为 ${score(fc.no_flag)}。FreeCAD 辅助修复均经保存、重开和重算。</p>
    <div class="benchTools"><button id="csvReview">${icon(Download,16)}IoU 复核 · ${data.review.length} 项</button>
    <button id="csvRepair">${icon(Download,16)}FreeCAD 重绑 · ${data.repaired.length} 项</button></div></details>
    <details><summary>指标与复测范围</summary><p>每个模型两项编辑。RR 要求原生文件保存、重开、重算及实体检查通过。IoU 为重开后与源模型的体积交并比，仅对有测值的模型取平均。ESR 要求原生写入、读回、下游重建通过，并观察到特征或结果变化。编辑后几何一致还需对改参后的源模型核验交并比、体积与包围盒。改参后重新生成文件不计入 ESR。</p>
    <p>本次复测覆盖原有失败模型的两个编辑方向。单接口示例使用独立样例，单独统计。</p></details>
    <div class="benchLead"><div><small>SolidWorks · 编辑成功率 ESR</small>
    <strong>${pct(sw.esr)}</strong><span class="ok">提高 ${((sw.esr-old.esr)*100).toFixed(2)} 个百分点</span></div>
    <div><b>${data.recovered} 项恢复通过 · ${data.regressed} 项回退</b>
    <p>累计复测 ${data.rerun_models} 个模型的 ${data.rerun_tasks} 项编辑，含原先失败的 ${results.filter(r=>!r.prior).length} 项。<br>其余 ${models-data.rerun_models} 个模型的原生编辑沿用原记录。</p></div></div>
    <div class="tablewrap"><table class="benchTotals"><thead><tr><th>SolidWorks</th><th>编辑成功率 ESR</th><th>重建成功率 RR</th><th>原协议 IoU</th><th>编辑后几何一致</th></tr></thead><tbody>
    ${line('SolidWorks 更新后',sw)}${line('SolidWorks 更新前',old)}</tbody></table></div>
    <div class="benchTools"><h2>SolidWorks 复测 <small id="nBench"></small></h2>
    <label>${icon(Search,16)}<input type="search" id="qBench" placeholder="参数或任务 ID" aria-label="参数或任务 ID"></label>
    <select id="fBench" aria-label="复测状态"><option value="all">全部任务</option><option value="fixed">恢复通过</option><option value="failed">仍未通过</option><option value="paired">原已通过</option></select>
    <button id="csvBench">${icon(Download,16)}导出明细</button></div>
    <div class="tablewrap"><table><thead><tr><th>参数与任务 ID</th><th>原值 → 目标值</th><th>原生编辑</th><th>复测结果</th><th>编辑后 IoU</th></tr></thead><tbody id="bRows"></tbody></table></div>`
  const at=id=>panel.querySelector('#'+id)
  const filters={all:()=>true,fixed:r=>r.passed&&!r.prior,failed:r=>!r.passed,paired:r=>r.prior}
  let shown=[]
  function filter(){
    const q=at('qBench').value.trim().toLowerCase()
    shown=results.filter(r=>filters[at('fBench').value](r)&&(r.parameter+' '+r.task_id).toLowerCase().includes(q))
    at('nBench').textContent=shown.length+' 项'
    at('bRows').innerHTML=shown.map(r=>`<tr><td><code>${esc(r.parameter)}</code><small>${esc(r.task_id)}</small></td>
      <td>${r.before} → ${r.after} ${esc(r.unit)}</td>
      <td class="${r.passed?'ok':'issue'}">${r.passed?(r.prior?'保持通过':'恢复通过'):(r.prior?'回退':'未通过')}</td>
      <td>${esc(status[r.status]||r.status)}</td><td>${format(r.edited_iou)}</td></tr>`).join('') || '<tr><td colspan="5">没有符合条件的任务</td></tr>'
    at('csvBench').disabled=!shown.length
  }
  at('qBench').oninput=at('fBench').onchange=filter
  function download(rows,filename){
    const keys=Object.keys(rows[0])
    save('\uFEFF'+[keys,...rows.map(r=>keys.map(k=>r[k]))].map(a=>a.map(s=>'"'+String(s??'').replaceAll('"','""')+'"').join(',')).join('\r\n'),filename)
  }
  at('csvBench').onclick=()=>download(shown,'SolidWorks-retest.csv')
  if(fu){
    at('fuModels').onclick=()=>download(fu.results,'Fusion-models.csv')
    at('fuEdits').onclick=()=>download(fu.edits,'Fusion-edits.csv')
    const byModel=new Map()
    for(const t of fu.edits){
      if(!byModel.has(t.model))byModel.set(t.model,[])
      byModel.get(t.model).push(t)
    }
    const methods={protocol:'原协议',converged_mesh:'闭合网格',integrated_brep:'双向交差集分段积分',bidirectional_brep:'双向实体求交',directional_sections:'截面积分',archive_sections:'F3D 截面积分',source_program:'源程序实体复核'}
    const states={downstream_rebuild_failed:'下游重建失败',unbound:'缺少驱动关系',rebuild_failed:'基准重建失败',entry_missing:'缺少编辑入口',no_geometry_change:'未观察到变化',pending:'待测'}
    const onlyFeature=t=>t.esr==='True'&&t.geometry_changed!=='True'
    const outcome=t=>t.diagnosis==='source_reference_dimension'?'源端参考尺寸，改值后源几何未变':
      t.esr==='True'?(onlyFeature(t)?'特征尺寸变化':'最终几何变化'):states[t.status]||t.status
    const difference=t=>t.edited_equivalent==='False'
    const matchTask={failed:t=>t.esr==='False'&&t.status!=='pending',feature:onlyFeature,different:difference,
      editMissing:t=>t.edited_iou===''&&t.status!=='pending',editLow}
    const match={all:()=>true,
      nearZero,rawMissing:noOriginal,missing:r=>r.rr==='True'&&!r.reviewed_iou,
      reviewed:r=>r.review_method&&r.review_method!=='protocol',low:r=>r.reviewed_iou&&Number(r.reviewed_iou)<.99}
    const value=x=>x===''||x==null?'无测值':Number(x)>0&&Number(x)<0.0001?Number(x).toExponential(3):format(Number(x))
    function filterFusion(){
      const q=at('fuQuery').value.trim().toLowerCase()
      const mode=at('fuFilter').value
      const selected=new Map()
      const rows=fu.results.filter(r=>{
        if(match[mode]&&!match[mode](r))return false
        const tasks=byModel.get(r.model).filter(t=>(!matchTask[mode]||matchTask[mode](t))&&
          (!q||[r.model,t.name,t.task_id,t.argument].join(' ').toLowerCase().includes(q)))
        if(tasks.length)selected.set(r.model,tasks)
        return tasks.length>0
      })
      const tasks=Array.from(selected.values()).flat()
      at('fuCount').textContent=rows.length+' 件'
      at('fuExport').disabled=!rows.length
      at('fuExport').onclick=()=>download(rows,'Fusion-selection.csv')
      at('fuExportTasks').disabled=!tasks.length
      at('fuExportTasks').innerHTML=icon(Download,16)+'导出任务 · '+tasks.length+' 项'
      at('fuExportTasks').onclick=()=>download(tasks,'Fusion-selected-edits.csv')
      at('fuRows').innerHTML=rows.map(r=>`<tr><td style="max-width:260px;overflow-wrap:anywhere;white-space:normal"><code>${esc(r.model)}</code></td>
        <td>${r.rr==='True'?'通过':r.rr?'未通过':'待测'}</td><td>${value(r.iou)}</td>
        <td>${value(r.reviewed_iou)}<small>${methods[r.review_method]||''}</small></td>
        <td>${selected.get(r.model).map(t=>`<div title="${esc(t.task_id)}">${esc(t.argument||t.name)} · ${esc(t.before)} → ${esc(t.after)} ${esc(t.unit)}
        <small class="${t.esr==='True'?'ok':'issue'}">${esc(outcome(t))}</small>
        ${t.esr==='True'?`<small class="${difference(t)?'issue':''}">编辑后 IoU ${value(t.edited_iou)}${difference(t)?' · 原协议未通过':''}</small>`:''}
        ${editReview(t)?`<small class="${editLow(t)?'issue':''}">截面复核 ${value(t.edited_control_iou)}</small>`:''}</div>`).join('')}</td></tr>`).join('')||'<tr><td colspan="5">没有符合条件的记录</td></tr>'
    }
    at('fuFilter').onchange=at('fuQuery').oninput=filterFusion
    at('fuReview').ontoggle=()=>{if(at('fuReview').open)filterFusion()}
  }
  at('csvReview').onclick=()=>download(data.review,'IoU-review.csv')
  at('csvRepair').onclick=()=>download(data.repaired,'FreeCAD-assisted.csv')
  if(fu?.paired_edit?.verified){
    at('pairedEditCsv').onclick=()=>download(fu.paired_edit.results,'three-platform-driving-pair.csv')
  }
  at('endBench').onclick=()=>panel.close()
  filter()
  panel.showModal()
  panel.scrollTop=0
}
