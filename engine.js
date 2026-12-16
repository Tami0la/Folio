const {PDFDocument,rgb,StandardFonts}=PDFLib
const head=/^(?:professional summary|summary(?: of qualifications)?|profile|objective|career objective|technical skills|skills|core competencies|qualifications|education|(?:professional |work |relevant |volunteer )?experience|(?:academic |personal |selected )?projects|certifications|activities|interests|references|awards|extracurricular activities)$/i
const bullet=/^[•●▪◦➢\-–\uf0b7]\s*/
const clean=s=>s.replace(/[^\x20-\x7e\xa0-\xff•–—’‘“”]/gu,c=>c==='ﬁ'?'fi':c==='ﬂ'?'fl':' ')
function parse(text){
let lines=text.split('\n').map(s=>s.trim().replace(/:$/,'')).filter(Boolean)
let n=lines.findIndex(s=>head.test(s))
if(n<1)n=Math.max(1,lines.findIndex(s=>/@/.test(s))+1)
return {name:lines[0],contact:lines.slice(1,n),rest:lines.slice(n)}
}
async function make(text,letter=false){
let doc=await PDFDocument.create(),normal=await doc.embedFont('Helvetica'),bold=await doc.embedFont('Helvetica-Bold'),page=doc.addPage([612,792]),y=744
let ink=rgb(.13,.17,.25),navy=rgb(.12,.2,.35),muted=rgb(.28,.33,.42)
function draw(s,size=11,f=normal,color=ink,center=false){
let indent=bullet.test(s)?13:0, line=''
function flush(){
if(y<42){page=doc.addPage([612,792]);y=741}
page.drawText(line,{x:center?(612-f.widthOfTextAtSize(line,size))/2:48+indent,y,size,font:f,color});y-=size*(letter?1.52:1.35);line=''
}
if(indent&&y>=42)page.drawText('•',{x:48,y,size,font:f,color})
for(let w of clean(s.replace(bullet,'')).split(/\s+/)){
if(f.widthOfTextAtSize(line+' '+w,size)>516-indent&&line)flush()
line+=(line?' ':'')+w}flush()
}
let {name,contact,rest}=parse(text)
if(letter){let a=text.split('\n\n');let top=a.shift().split('\n');name=top.shift();contact=top;rest=a}
y-=12;draw(name,25,bold,navy,true);y+=3
contact.forEach(s=>draw(s,10.5,normal,muted,true));y-=9
if(letter){page.drawLine({start:{x:48,y},end:{x:564,y},color:navy});y-=30}
for(let s of rest){
if(!letter&&head.test(s)){if(y<93){page=doc.addPage([612,792]);y=748}
y-=11;draw(s.toUpperCase(),12,bold,navy);page.drawLine({start:{x:48,y:y+10},end:{x:564,y:y+10},color:navy,thickness:.8});y-=5}
else if(letter){s.split('\n').forEach(l=>draw(l,11.5));y-=13}
else if(s.includes(' | ')&&/\d{4}/.test(s)&&!bullet.test(s)){let parts=s.split(' | '),date=clean(parts.pop());y-=5;if(y<52){page=doc.addPage([612,792]);y=742}
page.drawText(date,{x:564-normal.widthOfTextAtSize(date,10),y,font:normal,size:10,color:muted});draw(parts.join(' | '),11.5,bold)}
else{draw(s,11,(!bullet.test(s)&&s.length<53&&!s.includes(':'))?bold:normal);y-=3}
}
return doc.save()
}
const stop=new Set('the and job are have will for with from their your our that this work working team skills years ability experience knowledge strong other all related such using including role position into through can more must about you within required responsibilities who support student co-op opportunity good able excellent highly'.split(' '))
function terms(s){return [...new Set((s.toLowerCase().match(/[a-z][a-z0-9+#.-]+/g)||[]).map(s=>s.replace(/\.$/,'')).filter(x=>!stop.has(x)&&(x.length>2||['qa','it','ai','ui','ux'].includes(x))))]}
function tailor(text,job,role,company){
const {name,contact,rest}=parse(text),target=role+' position'+(company?' at '+company:'')
const keys=terms(job+' '+role),top=terms(role)
const score=s=>terms(s).reduce((a,w)=>a+(top.includes(w)?5:keys.includes(w)?1:0),0)
const rank=(a,b)=>score(b)-score(a)
let evidence=[],out=[],skills=[],section=''
for(let i=0;i<rest.length;){
let s=rest[i]
if(head.test(s)){section=s;out.push(s);i++;continue}
if(bullet.test(s)){
let group=[]
while(i<rest.length&&bullet.test(rest[i])){
let t=rest[i++]
while(i<rest.length&&!head.test(rest[i])&&!bullet.test(rest[i])&&!/\d{4}| \| /.test(rest[i])&&(/^[a-z]/.test(rest[i])||(!/[.!?]$/.test(t)&&rest[i].length>48)))t+=' '+rest[i++]
group.push(t)
if(/skills|competencies/i.test(section))skills.push(t)
else if(t.length>40&&!t.includes(':'))evidence.push(t.replace(bullet,''))
}out.push(...group.sort(rank));continue}
if(/skills|competencies/i.test(section))skills.push(s)
out.push(s);i++
}
const all=terms(rest.join(' ')),matches=keys.filter(k=>all.includes(k)).sort((a,b)=>Number(top.includes(b))-Number(top.includes(a)))
const labels=matches.map(k=>rest.join(' ').split(/[\s,;:()\/]+/).find(x=>x.toLowerCase()===k)||k)
const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a.at(-1)
const specific=skills.flatMap(s=>s.replace(bullet,'').split(':').at(-1).split(/[,;|]/)).map(s=>s.trim()).filter(s=>s&&s.length<39&&score(s)).sort(rank)
let focus=list([...new Set(specific)].slice(0,3))
let summary='Seeking the '+target+'.'+(focus?' Relevant skills include '+focus+'.':'')
let idx=out.findIndex(s=>/summary|profile|objective/i.test(s)&&head.test(s))
if(idx<0)out.unshift('Professional Summary',summary)
else {let end=idx+1;while(end<out.length&&!head.test(out[end])&&!bullet.test(out[end]))end++
let original=out.slice(idx+1,end).join(' ').split(/(?<=[.!?])\s+/).filter(s=>!/^I am seeking|^Seeking |^Eager |^Looking /i.test(s))
summary=[original.shift(),summary,...original.sort(rank).slice(0,1)].filter(Boolean).join(' ');out.splice(idx+1,end-idx-1,summary)}
let header=[name,...contact].join('\n')
let examples=evidence.sort(rank).slice(0,3).map(s=>'I '+s.charAt(0).toLowerCase()+s.slice(1).replace(/[.]+$/,'')+'.')
let letter=[header,new Date().toLocaleDateString('en-CA',{month:'long',day:'numeric',year:'numeric'}),'Dear Hiring Manager,','I am applying for the '+target+'.'+(focus?' I would bring experience with '+focus+' to your team.':''),examples.slice(0,2).join(' ')||'My background includes '+(skills[0]?.replace(bullet,'')||rest.find(s=>!head.test(s))||'the experience outlined in my resume')+'.',examples[2], 'I would welcome the opportunity to discuss how my background could contribute to '+(company||'your team')+'. Thank you for your time and consideration.','Sincerely,\n'+name].filter(Boolean).join('\n\n')
return {resume:header+'\n'+out.join('\n'),cover:letter,summary,matches:labels.slice(0,9),score}
}
async function preserve(master,result){
let {bytes,rows}=master
if(!bytes||!rows)return
let h=rows.findIndex(r=>head.test(r.s)&&/summary|profile|objective/i.test(r.s)),end=rows.findIndex((r,i)=>i>h&&head.test(r.s))
if(h<0||end<h+2||rows[end].p!==rows[h].p)return
let area=rows.slice(h+1,end),first=area[0],last=area.at(-1)
if(area.some(r=>bullet.test(r.s)||Math.abs(r.x-first.x)>16)||first.y<last.y)return
let doc=await PDFDocument.load(bytes),page=doc.getPage(first.p),font=await doc.embedFont(first.serif?'Times-Roman':'Helvetica')
let width=Math.max(...area.map(r=>r.w)),height=first.y-last.y+first.size*1.25
let words=clean(result.summary).split(/\s+/),lines=[],size=first.size
for(;size>=8;size-=.25){
lines=[''];for(let w of words){let l=(lines.at(-1)+' '+w).trim();if(font.widthOfTextAtSize(l,size)>width)lines.push(w);else lines[lines.length-1]=l}
if(lines.length*size*1.15<=height)break}
if(size<8)return

// Match the decoded summary against complete PDF text operators before removing it.
let view=await window.pdfReader.getDocument({data:bytes.slice()}).promise
let ops=await (await view.getPage(first.p+1)).getOperatorList()
let norm=s=>s.normalize('NFKC').replace(/\s/g,'')
let chunks=[]
ops.fnArray.forEach((id,i)=>{if(id===window.pdfReader.OPS.showText)chunks.push(norm(ops.argsArray[i][0].map(x=>x.unicode||'').join('')))})
view.destroy()
let needle=norm(area.map(r=>r.s).join('')),a=chunks.join('').indexOf(needle)
if(!needle||a<0)return
let offsets=[0];for(let t of chunks)offsets.push(offsets.at(-1)+t.length)
let from=offsets.indexOf(a),to=offsets.indexOf(a+needle.length)
if(from<0||to<=from)return
let ctx=doc.context,streams=page.node.Contents(),index=0
let sources=streams instanceof PDFLib.PDFArray?streams.asArray().map(ref=>ctx.lookup(ref)):[streams]
let newStreams=sources.map(stream=>{
let data=PDFLib.decodePDFRawStream(stream).decode(),raw=''
for(let j=0;j<data.length;j+=8192)raw+=String.fromCharCode(...data.subarray(j,j+8192))
let replaced=raw.replace(/(?:\((?:\\[\s\S]|[^\\()])*\)|<[a-fA-F0-9\s]+>|\[(?:\((?:\\[\s\S]|[^\\()])*\)|[^\]()])*\])\s*T[jJ]\b/g,m=>{
let n=index++;return n>=from&&n<to?'() Tj':m})
return ctx.register(ctx.flateStream(Uint8Array.from(replaced,c=>c.charCodeAt(0))))
})
if(index!==chunks.length)return
page.node.set(PDFLib.PDFName.of('Contents'),ctx.obj(newStreams))

lines.forEach((s,i)=>page.drawText(s,{x:first.x,y:first.y-i*size*1.15,size,font}))
return doc.save()
}

