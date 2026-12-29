const CoreExports=(()=>{
 const xml=s=>escapeHtml(String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,''))
 function download(blob,name){
   const el=document.createElement('a')
   el.href=URL.createObjectURL(blob);el.download=name;el.click()
   setTimeout(()=>URL.revokeObjectURL(el.href),30000)
 }
 async function excel(rows){
   const z=new JSZip(),base='http://schemas.openxmlformats.org/',rel=base+'officeDocument/2006/relationships',ns=base+'spreadsheetml/2006/main'
   const links=(type,path)=>`<Relationships xmlns="${base}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${path}"/></Relationships>`
   z.file('[Content_Types].xml',`<Types xmlns="${base}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`)
   z.file('_rels/.rels',links('officeDocument','xl/workbook.xml'))
   z.file('xl/workbook.xml',`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="CORE Training" sheetId="1" r:id="rId1"/></sheets></workbook>`)
   z.file('xl/_rels/workbook.xml.rels',links('worksheet','worksheets/sheet1.xml'))
   const content=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{
     const a=String.fromCharCode(65+j)+(i+1)
     if(typeof v==='number'&&Number.isFinite(v))return `<c r="${a}"><v>${v}</v></c>`
     return `<c r="${a}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`
   }).join('')+'</row>').join('')
   const cols=rows[0].map((_,i)=>`<col min="${i+1}" max="${i+1}" width="${Math.min(72,rows.reduce((n,r)=>Math.max(n,String(r[i]??'').length+3),16))}" customWidth="1"/>`).join('')
   z.file('xl/worksheets/sheet1.xml',`<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${content}</sheetData><autoFilter ref="A1:${String.fromCharCode(64+rows[0].length)}${rows.length}"/></worksheet>`)
   return z.generateAsync({type:'uint8array',compression:'DEFLATE'})
 }
 const table=rows=>'<table><thead><tr>'+rows[0].map(v=>'<th>'+xml(v)+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(1).map(row=>'<tr>'+row.map(v=>'<td>'+xml(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 function printReport(title,rows){
   const paper=document.createElement('section')
   paper.id='core-paper'
   paper.innerHTML='<small>WWMC · QASSIM 2 / CORE · TRAINING ONLY</small><h1>'+xml(title)+'</h1>'+table(rows)+'<p>Generated '+xml(new Date().toLocaleString('en-GB',{timeZone:'Asia/Riyadh'}))+' · Riyadh</p>'
   document.body.append(paper);document.body.classList.add('core-print')
   const clear=()=>{document.body.classList.remove('core-print');paper.remove()}
   window.addEventListener('afterprint',clear,{once:true})
   try{window.print()}catch(e){clear();throw e}
 }
 return {download,table,excel,printReport}
})()
