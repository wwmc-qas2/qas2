// Read text only. Never load linked resources, embedded HTML, macros or formulas.
const CoreOffice=(()=>{
 const children=(e,k)=>[...e.getElementsByTagNameNS('*',k)]
 const txt=(e,k)=>children(e,k).map(v=>v.textContent).join('')
 const E=v=>escapeHtml(String(v??''))
 async function parse(name,url){
   if(!/^data:[^,]*;base64,/.test(url)||url.length>12e6)throw Error('Choose a small local DOCX or XLSX sample.')
   const zip=await JSZip.loadAsync(url.split(',')[1],{base64:true})
   let total=0
   async function xml(path){
     const file=zip.file(path)
     if(!file)return null
     const bytes=await new Promise((resolve,reject)=>{
       const stream=file.internalStream('uint8array'),chunks=[]
       let len=0
       stream.on('data',c=>{
         total+=c.length;len+=c.length
         if(total>6000000){stream.pause();reject(Error('Preview size limit reached.'));return}
         chunks.push(c)
       }).on('error',reject).on('end',()=>{
         const out=new Uint8Array(len);let offset=0
         for(const c of chunks){out.set(c,offset);offset+=c.length}
         resolve(out)
       }).resume()
     })
     const raw=new TextDecoder().decode(bytes)
     if(/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('Unsupported document markup.')
     const doc=new DOMParser().parseFromString(raw,'application/xml')
     if(doc.querySelector('parsererror'))throw Error('Invalid document XML.')
     return doc
   }
   if(/\.docx$/i.test(name)){
     const doc=await xml('word/document.xml')
     if(!doc)throw Error('Missing Word content.')
     const paragraphs=children(doc,'p')
     return '<p>Text preview · first 500 paragraphs</p><article>'+paragraphs.slice(0,500).map(p=>'<p>'+E(txt(p,'t'))+'</p>').join('')+'</article>'
   }
   const shared=await xml('xl/sharedStrings.xml'),strings=shared?children(shared,'si').map(s=>txt(s,'t')):[]
   const paths=Object.keys(zip.files).filter(x=>/^xl\/worksheets\/sheet\d+\.xml$/.test(x)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).slice(0,12)
   if(!paths.length)throw Error('Missing Excel worksheets.')
   let out='<p>Saved values · up to 12 sheets, 200 rows and 32 columns each. Dates may appear as serial numbers.</p>'
   for(const [i,path] of paths.entries()){
     const doc=await xml(path)
     const rows=children(doc,'row').slice(0,200).map(r=>{
       const row=[]
       for(const c of children(r,'c')){
         const letters=(c.getAttribute('r')||'').match(/^[A-Z]+/)?.[0]
         const col=letters?[...letters].reduce((n,l)=>n*26+l.charCodeAt(0)-64,0)-1:row.length
         if(col<0||col>=32)continue
         const t=c.getAttribute('t'),v=txt(c,'v')
         row[col]=t==='s'?strings[Number(v)]:t==='inlineStr'?txt(c,'t'):v
       }
       return '<tr><th>'+E(r.getAttribute('r'))+'</th>'+Array.from(row,v=>'<td>'+E(v)+'</td>').join('')+'</tr>'
     })
     out+='<details '+(i?'':'open')+'><summary>'+E(path.split('/').pop().split('.')[0])+'</summary><div class="qscroll"><table>'+rows.join('')+'</table></div></details>'
   }
   return out
 }
 async function preview(x){
   const user=currentUser?.username
   CoreNav.dialog(x.title,'<p id="q-office">Preparing local preview…</p>')
   const target=document.getElementById('q-office')
   try{
     const html=await parse(x.file_name,x.file_data)
     if(currentUser?.username===user&&target.isConnected)target.outerHTML='<div class="qo">'+html+'</div>'
   }catch(e){target.textContent='Preview unavailable. '+e.message}
 }
 return {parse,preview}
})()
