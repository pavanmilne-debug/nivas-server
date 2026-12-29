const TODAY=new Date().toLocaleDateString('en-CA'),NEXT=new Date(+TODAY.slice(0,4),+TODAY.slice(5,7),1).toLocaleDateString('en-CA').slice(0,7),$=q=>document.querySelector(q),esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';'),$$=n=>'₹'+(+n).toLocaleString('en-IN'),sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const formatPeriod=v=>{
  if(!/^\d{4}-\d{2}$/.test(String(v)))return esc(v);
  const [year,month]=String(v).split('-').map(Number);
  const day=Number(TODAY.slice(8,10)||1);
  return new Date(year,month-1,day).toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'});
};
const rows=(s,k)=>s.split(';').map((r,i)=>Object.fromEntries(r.split('|').map((v,j)=>[k.split(',')[j],isNaN(v)||v===''?v:+v]).concat([['id',i+1]])));
function seed(){const S={
props:rows('Gachibowli|Gachibowli, Hyderabad|Manager A;Madhapur|Madhapur, Hyderabad|Manager B','n,addr,mgr'),
rooms:rows('1|101|9500|2;1|102|7800|2;1|103|7500|3;2|201|8200|3;2|202|8500|3','p,no,rent,beds'),
res:rows('Arjun (demo)|9000000001|1|1|9500|16400|Verified|Active;Bharat (demo)|9000000002|1|2|9500|15000|Verified|Active;Charan (demo)|9000000003|2|1|7800|12000|Verified|Notice;Deepak (demo)|9000000004|3|1|7800|12000|Pending|Active;Esha (demo)|9000000005|4|1|8200|13000|Verified|Active;Farah (demo)|9000000006|5|1|8500|14000|Pending|Active','n,ph,r,b,rent,dep,kyc,st'),
inv:rows('1|2026-12|Rent|9500|9500;2|2026-12|Rent|9500|4500;3|2026-12|Rent|7800|7800;4|2026-12|Rent|7800|0;5|2026-12|Rent|8200|8200;6|2026-12|Rent|8500|0','res,per,type,amt,paid'),
pay:rows('1|9500|UPI|2026-12-03|101|Arjun (demo);2|4500|Cash|2026-12-04|101|Bharat (demo);3|7800|Bank|2026-12-05|102|Charan (demo);5|8200|UPI|2026-12-06|201|Esha (demo)','inv,amt,m,d,room,n'),
exp:rows('2026-12-02|Internet|Utilities|1|1799|Paid;2026-12-05|Water|Utilities|2|1200|Paid;2026-12-10|Groceries|Food|1|8400|Paid;2026-12-15|Staff pay|Salary|1|12000|Paid','d,t,cat,p,amt,st'),
book:rows('Guest One|4|2|2027-01-02|2000|Confirmed;Guest Two|3|2|2027-01-05|2000|Confirmed;Guest Three|2|2|2027-01-10|1000|Pending','n,r,b,date,token,st'),
tick:rows('Fan not working|1|Electrical|Low|In Progress|Technician;Bathroom leak|4|Plumbing|High|Open|','t,r,cat,pri,st,who'),
meter:rows('1|1420|1488|Pending;2|900|952|Pending;4|700|745|Billed;5|500|538|Billed','r,prev,cur,st'),
task:rows('Common area sweep|1|Staff A|1|2026-12-28;Washroom cleaning|1|Staff B|2|2026-12-26;Kitchen deep clean|2|Staff C|7|2026-12-28;Terrace|2|Staff A|1|2026-12-27','t,p,who,every,last'),
vis:rows('Visitor A|1|Family|10:15|11:30;Visitor B|5|Delivery|14:05|','n,res,why,in,out'),
meals:'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday'.split(',').map(d=>({d,B:'Idli',L:'Rice, dal, curry',D:'Roti, sabzi'})),
plates:{B:5,L:4,D:6},block:{},exits:{3:{date:'2027-01-05',why:'Job relocation'}},done:[],log:[{d:TODAY,who:'System',cat:'System',m:'Demo data loaded'}]};return S}
let S,role,page='Overview',prop=0,q='';try{S=JSON.parse(localStorage.cozy)}catch(e){}S=S||seed();
const save=()=>{try{localStorage.cozy=JSON.stringify(S)}catch(e){}};
const log=(cat,m)=>S.log.unshift({d:new Date().toLocaleString('en-IN'),who:role,cat,m});
const by=(k,id)=>S[k].find(x=>x.id==id),room=id=>by('rooms',id),pn=id=>by('props',id).n,rl=id=>pn(room(id).p)+' '+room(id).no,inP=p=>!prop||p==prop,inR=r=>inP(room(r).p),resIn=id=>inR(by('res',id).r),nid=a=>Math.max(0,...a.map(x=>x.id))+1;
const occ=(r,b)=>S.res.find(x=>x.st!='Left'&&x.r==r&&x.b==b),held=(r,b)=>S.book.find(x=>['Pending','Confirmed'].includes(x.st)&&x.r==r&&x.b==b),state=(r,b)=>occ(r,b)?.st.replace('Active','Occupied')||(held(r,b)?'Held':S.block[r+'-'+b]||'Vacant');
const free=()=>S.rooms.filter(r=>inP(r.p)).flatMap(r=>[...Array(r.beds)].map((_,i)=>[r.id+'-'+(i+1),rl(r.id)+', bed '+(i+1)+' ('+$$(r.rent)+')',state(r.id,i+1)])).filter(x=>x[2]=='Vacant');
const btn=(t,a,c='')=>`<button class="${c}" onclick="${a}">${t}</button>`;
const table=(h,r)=>`<div class="scroll"><table><tr>${h.split(',').map(x=>`<th>${x}</th>`).join('')}</tr>${r.filter(x=>x.join(' ').replace(/<[^>]*>/g,'').toLowerCase().includes(q)).map(x=>`<tr>${x.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="9">No matching records.</td></tr>`}</table></div>`;
const cards=a=>`<div class="grid">${a.join('')}</div>`,kpi=(l,v,go)=>`<button class="card kpi" onclick="go('${go}')"><span class="muted">${l}</span><b>${v}</b></button>`;
function form(title,fields,done){const d=$('#d');d.innerHTML=`<form><h3>${title}</h3>${fields.map(([k,l,t='text',v=''])=>`<label>${l}${Array.isArray(t)?`<select name="${k}">${t.map(o=>{o=[].concat(o);return`<option value="${esc(o[0])}">${esc(o[1]??o[0])}</option>`}).join('')}</select>`:`<input name="${k}" type="${t}" value="${esc(v)}" ${t=='number'?'min="0" step="any"':''} required>`}</label>`).join('')}<p class="bad" id="er"></p><button class="p">Save</button> <button type="button" onclick="d.close()">Cancel</button></form>`;
d.firstChild.onsubmit=e=>{e.preventDefault();const er=done(Object.fromEntries(new FormData(e.target)));if(er)$('#er').textContent=er;else{d.close();save();render()}};d.showModal()}
const act=fn=>{fn();save();render()},go=p=>{if(can(p)){page=p;q='';render()}};
const stats=()=>{const rm=S.rooms.filter(r=>inP(r.p)),beds=sum(rm,r=>r.beds),used=S.res.filter(x=>x.st!='Left'&&inR(x.r)).length,iv=S.inv.filter(i=>resIn(i.res)),billed=sum(iv,i=>i.amt),due=sum(iv,i=>i.amt-i.paid);const l=ledger(),inn=sum(l.filter(x=>x[3]>0),x=>x[3]),out=-sum(l.filter(x=>x[3]<0),x=>x[3]);return{beds,used,billed,due,inn,out,pc:beds?(used/beds*100).toFixed(1):0,unpaid:iv.filter(i=>i.paid<i.amt).length}};
const ledger=()=>[...S.pay.filter(p=>p.m!='Deposit'&&resIn(by('inv',p.inv).res)).flatMap(p=>[[p.d,'RC-'+p.id,'Collection, '+p.n,p.amt],...(p.rev?[[p.rev,'RV-'+p.id,'Reversal: '+p.why,-p.amt]]:[])]),...S.exp.filter(e=>inP(e.p)&&(e.st=='Paid'||e.st=='Reversed')).flatMap(e=>[[e.d,'EX-'+e.id,e.t,-e.amt],...(e.st=='Reversed'?[[TODAY,'RV-EX-'+e.id,'Reversal: '+e.t,e.amt]]:[])])].sort((a,b)=>a[0].localeCompare(b[0]));
const due=t=>new Date(TODAY)-new Date(t.last)>=t.every*864e5;
function payInv(i,amt,m){i.paid+=amt;const r=by('res',i.res);S.pay.push({id:nid(S.pay),inv:i.id,amt,m,d:TODAY,n:r.n,room:room(r.r).no});log('Payment',`${$$(amt)} ${m} from ${r.n}`)}
const A={
addProp:()=>form('Add property',[['n','Name'],['addr','Address'],['mgr','Manager']],v=>{if(S.props.some(p=>p.n==v.n))return'That name already exists.';S.props.push({id:nid(S.props),...v});log('Property','Added '+v.n)}),
addRoom:()=>form('Add room',[['p','Property',S.props.map(p=>[p.id,p.n])],['no','Room number'],['beds','Beds','number',2],['rent','Monthly rent','number']],v=>{if(S.rooms.some(r=>r.p==v.p&&r.no==v.no))return'Room number already used.';if(!(v.beds>=1&&v.beds%1==0))return'Enter a whole number of beds.';S.rooms.push({id:nid(S.rooms),p:+v.p,no:v.no,beds:+v.beds,rent:+v.rent});log('Property','Added room '+v.no)}),
bed:(k)=>act(()=>{S.block[k]?delete S.block[k]:S.block[k]='Maintenance';log('Operations','Bed status changed '+k)}),
addRes:(bk)=>{const b=bk&&by('book',bk),f=b?[[b.r+'-'+b.b,rl(b.r)+', bed '+b.b]]:free();if(!f.length)return alertBox('No vacant bed in this property.');form(b?'Check in '+esc(b.n):'Add resident',[['n','Full name','text',b?.n],['ph','Phone (10 digits)','tel'],['bed','Bed',f],['rent','Monthly rent','number',room(f[0][0].split('-')[0]).rent],['dep','Security deposit','number',10000],['inv','First invoice',['Create for this month','Skip']]],v=>{if(!/^\d{10}$/.test(v.ph))return'Phone must be 10 digits.';if(S.res.some(x=>x.st!='Left'&&x.ph==v.ph))return'This phone already has an active stay.';const[r,bn]=v.bed.split('-').map(Number),id=nid(S.res);S.res.push({id,n:v.n,ph:v.ph,r,b:bn,rent:+v.rent,dep:+v.dep,kyc:'Pending',st:'Active'});if(v.inv!='Skip')S.inv.push({id:nid(S.inv),res:id,per:TODAY.slice(0,7),type:'Rent',amt:+v.rent,paid:0});if(b){b.st='Checked in'}log('Resident','Checked in '+v.n+(b?', token '+$$(b.token)+' held in deposit':''))})},
kyc:id=>act(()=>{by('res',id).kyc='Verified';log('Resident','KYC verified for '+by('res',id).n)}),
notice:id=>form('Schedule move-out',[['date','Exit date','date',TODAY],['why','Reason']],v=>{by('res',id).st='Notice';S.exits[id]=v;log('Resident','Notice for '+by('res',id).n)}),
settle:id=>{const r=by('res',id),iv=S.inv.filter(i=>i.res==id&&i.paid<i.amt),d=sum(iv,i=>i.amt-i.paid);form(`Settle ${esc(r.n)}: deposit ${$$(r.dep)}, unpaid ${$$(d)}`,[['ded','Approved deductions','number',0],['ref','Refund transfer reference'],['ok','Room inspected and keys returned',['No','Yes']]],v=>{const f=r.dep-d-v.ded;if(v.ok!='Yes')return'Complete the inspection first.';if(f<0)return'Dues exceed the deposit. Collect '+$$(-f)+' first.';iv.forEach(i=>payInv(i,i.amt-i.paid,'Deposit'));r.st='Left';S.block[r.r+'-'+r.b]='Cleaning';S.done.push({n:r.n,f,ref:v.ref,d:TODAY});delete S.exits[id];log('Resident',`${r.n} moved out, refund ${$$(f)}`)})},
addBook:()=>{const f=free();if(!f.length)return alertBox('No vacant bed to hold.');form('New booking',[['n','Guest name'],['bed','Bed to hold',f],['date','Check-in date','date',TODAY],['token','Token amount','number',1000]],v=>{const[r,b]=v.bed.split('-').map(Number);S.book.push({id:nid(S.book),n:v.n,r,b,date:v.date,token:+v.token,st:'Pending'});log('Resident','Bed held for '+v.n)})},
bk:(id,st)=>act(()=>{by('book',id).st=st;log('Resident','Booking '+st+': '+by('book',id).n)}),
pay:id=>{const i=by('inv',id);form('Record payment',[['amt','Amount','number',i.amt-i.paid],['m','Method',['UPI','Cash','Bank']]],v=>{const a=+v.amt;if(!(a>0&&a<=i.amt-i.paid))return'Enter up to '+$$(i.amt-i.paid)+'.';payInv(i,a,v.m)})},
remind:id=>{const i=by('inv',id);alertBox(`Copy this reminder: Hi ${esc(by('res',i.res).n)}, ${$$(i.amt-i.paid)} is pending for ${formatPeriod(i.per)}. Thank you, NivasDesk.`)},
gen:()=>act(()=>{let n=0,s=0;S.res.filter(r=>r.st!='Left'&&inR(r.r)).forEach(r=>{if(S.inv.some(i=>i.res==r.id&&i.per==NEXT&&i.type=='Rent')||(r.st=='Notice'&&S.exits[r.id]?.date<NEXT+'-01'))s++;else{S.inv.push({id:nid(S.inv),res:r.id,per:NEXT,type:'Rent',amt:r.rent,paid:0});n++}});log('Payment',`${NEXT} billing: ${n} created, ${s} skipped`);setTimeout(()=>alertBox(`${n} invoices created, ${s} skipped.`))}),
rcpt:id=>{const p=by('pay',id);alertBox(`<b>NivasDesk receipt RC-${p.id}</b><br>${esc(p.n)}, room ${esc(p.room)}<br>${$$(p.amt)} by ${p.m} on ${p.d}${p.rev?'<br><b class="bad">Reversed</b>':''}`)},
rev:id=>form('Reverse receipt RC-'+id,[['why','Reason']],v=>{const p=by('pay',id);p.rev=TODAY;p.why=v.why;by('inv',p.inv).paid-=p.amt;log('Payment','Reversed RC-'+id+': '+v.why)}),
addExp:()=>form('Add expense',[['t','Title or vendor'],['cat','Category',['Utilities','Food','Salary','Repairs','Other']],['p','Property',S.props.map(p=>[p.id,p.n])],['amt','Amount','number']],v=>{if(!(v.amt>0))return'Amount must be above zero.';if(S.exp.some(e=>e.t==v.t&&e.amt==v.amt&&e.p==v.p&&e.d==TODAY))return'Possible duplicate of an expense entered today.';S.exp.push({id:nid(S.exp),d:TODAY,t:v.t,cat:v.cat,p:+v.p,amt:+v.amt,st:'Submitted'});log('Operations','Expense submitted: '+v.t)}),
exp:(id,st)=>act(()=>{const e=by('exp',id);e.st=st;if(st=='Paid')e.d=TODAY;log('Payment',`Expense ${st}: ${e.t}`)}),
addTick:()=>form('Log complaint',[['t','Problem'],['r','Room',S.rooms.filter(r=>inP(r.p)).map(r=>[r.id,rl(r.id)])],['cat','Category',['Electrical','Plumbing','Cleaning','Other']],['pri','Priority',['Low','Medium','High']]],v=>{S.tick.push({id:nid(S.tick),...v,r:+v.r,st:'Open',who:''});log('Operations','Ticket: '+v.t)}),
tick:(id,k,val)=>act(()=>{by('tick',id)[k]=val;log('Operations',`Ticket ${id} ${k}: ${val}`)}),
addRead:()=>form('Add meter reading',[['r','Room',S.rooms.filter(r=>inP(r.p)).map(r=>[r.id,rl(r.id)])],['cur','Current reading','number']],v=>{const last=S.meter.filter(m=>m.r==v.r).pop(),prev=last?last.cur:0;if(+v.cur<prev)return'Lower than previous reading '+prev+'.';S.meter.push({id:nid(S.meter),r:+v.r,prev,cur:+v.cur,st:'Pending'})}),
bill:id=>act(()=>{const m=by('meter',id),who=S.res.filter(r=>r.r==m.r&&r.st!='Left'),t=Math.round((m.cur-m.prev)*900);if(m.st=='Billed'||!who.length)return alertBox('No occupant to bill.');who.forEach((r,i)=>S.inv.push({id:nid(S.inv),res:r.id,per:TODAY.slice(0,7),type:'Electricity',amt:(Math.floor(t/who.length)+(i<t%who.length?1:0))/100,paid:0}));m.st='Billed';log('Payment','Electricity billed for '+rl(m.r))}),
meal:(i,k,v)=>act(()=>{S.meals[i][k]=v;log('Operations','Menu updated: '+S.meals[i].d)}),
plate:(k,n)=>act(()=>S.plates[k]=Math.max(0,S.plates[k]+n)),
addVis:()=>form('Check in visitor',[['n','Visitor name'],['res','Meeting',S.res.filter(r=>r.st!='Left'&&inR(r.r)).map(r=>[r.id,r.n])],['why','Purpose']],v=>{S.vis.push({id:nid(S.vis),...v,in:new Date().toTimeString().slice(0,5),out:''});log('Operations','Visitor in: '+v.n)}),
out:id=>act(()=>{by('vis',id).out=new Date().toTimeString().slice(0,5);log('Operations','Visitor out')}),
addTask:()=>form('Add task',[['t','Task or location'],['p','Property',S.props.map(p=>[p.id,p.n])],['who','Assignee'],['every','Repeat every (days)','number',1]],v=>{S.task.push({id:nid(S.task),t:v.t,p:+v.p,who:v.who,every:+v.every||1,last:'2000-01-01'})}),
done:id=>act(()=>{const t=by('task',id);t.last=TODAY;log('Operations','Task done: '+t.t)}),
clean:k=>act(()=>{delete S.block[k];log('Operations','Bed cleared '+k)})};
function alertBox(h){$('#d').innerHTML=`<p>${h}</p><button onclick="d.close()">Close</button>`;$('#d').showModal()}
const V={
Overview(){const s=stats(),t=S.tick.filter(x=>x.st!='Resolved'&&inR(x.r)).length,pb=S.book.filter(b=>b.st=='Pending'&&inR(b.r)).length,hk=S.task.filter(x=>inP(x.p)&&due(x)).length;
return cards([kpi(`Occupancy (${s.used}/${s.beds})`,s.pc+'%','Rooms & beds'),kpi('Collected',$$(s.inn),'Ledger'),kpi('Dues',$$(s.due),'Payments'),kpi('Net cash flow',$$(s.inn-s.out),'Reports'),kpi('Active tickets',t,'Maintenance')])+
`<div class="grid"><div class="card"><h3>Action queue</h3>${[[s.unpaid+' unpaid invoices','Payments'],[t+' active tickets','Maintenance'],[pb+' pending bookings','Bookings'],[hk+' cleaning tasks due','Housekeeping']].map(([a,p])=>btn(a,`go('${p}')`)).join(' ')}</div><div class="card"><h3>Recent activity</h3>${S.log.slice(0,4).map(l=>`<div>${esc(l.m)}</div>`).join('')}</div></div>
<div class="card"><h3>Collections and expenses</h3><p class="muted">Jul to Nov are sample figures for all properties. Dec is calculated.</p>${[['Jul',24,18],['Aug',26,20],['Sep',27,21],['Oct',28,22],['Nov',29,22],['Dec',s.inn/1000,s.out/1000]].map(([m,a,b])=>`<div>${m} ₹${a.toFixed(1)}k / ₹${b.toFixed(1)}k<div style="height:7px;width:${Math.min(a*2,100)}%;background:var(--teal)"></div><div style="height:7px;width:${Math.min(b*2,100)}%;background:var(--warn)"></div></div>`).join('')}</div>`},
Properties:()=>btn('Add property','A.addProp()','p')+'<p></p>'+cards(S.props.filter(p=>inP(p.id)).map(p=>{const r=S.rooms.filter(r=>r.p==p.id),b=sum(r,x=>x.beds),o=S.res.filter(x=>x.st!='Left'&&room(x.r).p==p.id).length;return`<div class="card"><h3>${esc(p.n)}</h3><p>${esc(p.addr)}<br>Manager: ${esc(p.mgr)}</p>${r.length} rooms, ${o}/${b} beds (${b?(o/b*100).toFixed(1):0}%)</div>`})),
'Rooms & beds':()=>btn('Add room','A.addRoom()','p')+'<p></p>'+cards(S.rooms.filter(r=>inP(r.p)).map(r=>`<div class="card"><h3>${esc(rl(r.id))}</h3><span class="muted">${r.beds} sharing, ${$$(r.rent)} a month</span>${[...Array(r.beds)].map((_,i)=>{const k=r.id+'-'+(i+1),s=state(r.id,i+1),o=occ(r.id,i+1);return`<div class="bed ${s}"><span>Bed ${i+1}: ${esc(o?.n||s)}</span>${s=='Vacant'?btn('Block',`A.bed('${k}')`):s=='Maintenance'?btn('Release',`A.bed('${k}')`):s=='Cleaning'?btn('Mark clean',`A.clean('${k}')`):''}</div>`}).join('')}</div>`)),
Residents:()=>btn('Add resident','A.addRes()','p')+'<p></p>'+table('Name,Bed,Phone,Rent,KYC,Status,Actions',S.res.filter(r=>inR(r.r)).map(r=>[esc(r.n),esc(rl(r.r))+' / '+r.b,'••••••'+String(r.ph).slice(-4),$$(r.rent),r.kyc,r.st,(r.kyc=='Pending'?btn('Verify KYC',`A.kyc(${r.id})`):'')+(r.st=='Active'?btn('Move out',`A.notice(${r.id})`):'')])),
Bookings:()=>btn('New booking','A.addBook()','p')+'<p></p>'+table('Guest,Bed,Check-in,Token,Status,Actions',S.book.filter(b=>inR(b.r)).map(b=>[esc(b.n),esc(rl(b.r))+' / '+b.b,b.date,$$(b.token),b.st,b.st=='Pending'?btn('Confirm',`A.bk(${b.id},'Confirmed')`)+btn('Cancel',`A.bk(${b.id},'Cancelled')`):b.st=='Confirmed'?btn('Check in',`A.addRes(${b.id})`)+btn('Cancel',`A.bk(${b.id},'Cancelled')`):''])),
'Move-outs':()=>table('Resident,Exit date,Reason,Deposit,Action',S.res.filter(r=>r.st=='Notice'&&inR(r.r)).map(r=>[esc(r.n),S.exits[r.id].date,esc(S.exits[r.id].why),$$(r.dep),btn('Settle and refund',`A.settle(${r.id})`)]))+'<h3>Completed</h3>'+table('Resident,Date,Refund,Reference',S.done.map(x=>[esc(x.n),x.d,$$(x.f),esc(x.ref)])),
Payments:()=>btn('Generate next month invoices','A.gen()','p')+'<p></p>'+table('Invoice,Resident,Billing period,Type,Amount,Paid,Balance,Actions',S.inv.filter(i=>resIn(i.res)).map(i=>['INV-'+i.id,esc(by('res',i.res).n),formatPeriod(i.per),i.type,$$(i.amt),$$(i.paid),$$(i.amt-i.paid),i.paid<i.amt?btn('Pay',`A.pay(${i.id})`)+btn('Reminder',`A.remind(${i.id})`):'Paid'])),
Receipts:()=>table('Receipt,Resident,Date,Method,Amount,Actions',S.pay.filter(p=>resIn(by('inv',p.inv).res)).map(p=>['RC-'+p.id,esc(p.n),p.d,p.m,$$(p.amt),btn('View',`A.rcpt(${p.id})`)+(p.rev?' Reversed':p.m!='Deposit'?btn('Reverse',`A.rev(${p.id})`):'')])),
Ledger:()=>table('Date,Reference,Description,Amount',ledger().map(l=>[l[0],l[1],esc(l[2]),`<span class="${l[3]<0?'bad':''}">${$$(l[3])}</span>`])),
Expenses:()=>btn('Add expense','A.addExp()','p')+'<p></p>'+table('Date,Title,Category,Property,Amount,Status,Actions',S.exp.filter(e=>inP(e.p)).map(e=>[e.d,esc(e.t),e.cat,esc(pn(e.p)),$$(e.amt),e.st,e.st=='Submitted'?btn('Approve',`A.exp(${e.id},'Approved')`)+btn('Reject',`A.exp(${e.id},'Rejected')`):e.st=='Approved'?btn('Mark paid',`A.exp(${e.id},'Paid')`):e.st=='Paid'?btn('Reverse',`A.exp(${e.id},'Reversed')`):''])),
Reports(){const s=stats();return cards([kpi('Billed',$$(s.billed),'Payments'),kpi('Collected',$$(s.inn),'Ledger'),kpi('Expenses paid',$$(s.out),'Expenses'),kpi('Receivable',$$(s.due),'Payments'),kpi('Net cash flow (not profit)',$$(s.inn-s.out),'Ledger')])+table('Property,Occupied,Beds,Occupancy',S.props.filter(p=>inP(p.id)).map(p=>{const b=sum(S.rooms.filter(r=>r.p==p.id),r=>r.beds),o=S.res.filter(x=>x.st!='Left'&&room(x.r).p==p.id).length;return[esc(p.n),o,b,(b?(o/b*100).toFixed(1):0)+'%']}))},
Maintenance:()=>btn('Log complaint','A.addTick()','p')+'<p></p>'+table('Ticket,Problem,Room,Priority,Status,Assignee',S.tick.filter(t=>inR(t.r)).map(t=>['T-'+t.id,esc(t.t),esc(rl(t.r)),t.pri,`<select onchange="A.tick(${t.id},'st',this.value)">${['Open','In Progress','Resolved'].map(o=>`<option ${o==t.st?'selected':''}>${o}</option>`).join('')}</select>`,`<input value="${esc(t.who)}" onchange="A.tick(${t.id},'who',this.value)">`])),
Electricity:()=>btn('Add reading','A.addRead()','p')+'<p class="muted">₹9 per kWh, split equally between occupants.</p>'+table('Room,Previous,Current,kWh,Amount,Status',S.meter.filter(m=>inR(m.r)).map(m=>[esc(rl(m.r)),m.prev,m.cur,m.cur-m.prev,$$((m.cur-m.prev)*9),m.st=='Billed'?'Billed':btn('Bill residents',`A.bill(${m.id})`)])),
'Dining & meals':()=>`<p>Plates today (shared across properties): ${Object.entries({B:'Breakfast',L:'Lunch',D:'Dinner'}).map(([k,n])=>`${n} ${btn('−',`A.plate('${k}',-1)`)} <b>${S.plates[k]}</b> ${btn('+',`A.plate('${k}',1)`)}`).join(' &nbsp; ')}</p>`+table('Day,Breakfast,Lunch,Dinner',S.meals.map((m,i)=>[m.d,...['B','L','D'].map(k=>`<input aria-label="${m.d} ${k}" value="${esc(m[k])}" onchange="A.meal(${i},'${k}',this.value)">`)])),
Visitors:()=>btn('Check in visitor','A.addVis()','p')+'<p></p>'+table('Visitor,Meeting,Purpose,In,Out',S.vis.filter(v=>resIn(v.res)).map(v=>[esc(v.n),esc(by('res',v.res).n),esc(v.why),v.in,v.out||btn('Check out',`A.out(${v.id})`)])),
Housekeeping:()=>btn('Add task','A.addTask()','p')+'<p></p>'+table('Task,Property,Assignee,Every,Last done,Status',S.task.filter(t=>inP(t.p)).map(t=>[esc(t.t),esc(pn(t.p)),esc(t.who),t.every+' days',t.last<'2001'?'Never':t.last,due(t)?btn('Mark done',`A.done(${t.id})`):'Done'])),
'Audit log':()=>table('Time,Role,Category,Event',S.log.map(l=>[l.d,l.who,l.cat,esc(l.m)]))};
const groups={Workspace:['Overview','Properties','Rooms & beds','Residents','Bookings','Move-outs'],Finance:['Payments','Receipts','Ledger','Expenses','Reports'],Operations:['Maintenance','Electricity','Dining & meals','Visitors','Housekeeping'],Governance:['Audit log']};
const R={Owner:Object.keys(V),'Property manager':['Overview','Rooms & beds','Residents','Bookings','Move-outs','Maintenance','Housekeeping'],'Front desk':['Rooms & beds','Residents','Bookings','Visitors'],Accountant:['Payments','Receipts','Ledger','Expenses','Reports'],Security:['Visitors'],Housekeeping:['Maintenance','Housekeeping'],Kitchen:['Dining & meals']};
const can=p=>R[role].includes(p);
function render(){if(!role){$('#app').innerHTML=`<form class="login card"><h1>NivasDesk</h1><p class="muted">Demo sign-in: any email and 8+ characters. Use sample details only.</p><input type="email" placeholder="Work email" aria-label="Work email" required><input type="password" id="pw" minlength="8" placeholder="Password" aria-label="Password" required><label><input type="checkbox" style="width:auto" onchange="pw.type=this.checked?'text':'password'"> Show password</label><select aria-label="Role">${Object.keys(R).map(r=>`<option>${r}</option>`).join('')}</select><p></p><button class="p">Sign in</button></form>`;$('.login').onsubmit=e=>{e.preventDefault();role=e.target.querySelector('select').value;page=R[role][0];render()};return}
$('#app').innerHTML=`<nav><h2>CozyBunk</h2>${Object.entries(groups).map(([g,a])=>a.some(can)?`<small>${g}</small>`+a.filter(can).map(p=>btn(p,`go('${p}')`,p==page?'on':'')).join(''):'').join('')}</nav><main><div class="bar"><h1>${page}</h1><select aria-label="Property" onchange="prop=+this.value;render()"><option value="0">All properties</option>${S.props.map(p=>`<option value="${p.id}" ${p.id==prop?'selected':''}>${esc(p.n)}</option>`).join('')}</select><input placeholder="Search tables" aria-label="Search tables" value="${esc(q)}" onchange="q=this.value.toLowerCase();render()">${btn('Theme',"theme()")}${btn('Sign out',"role=0;prop=0;render()")}</div>${V[page]()}</main>`}
function theme(){const e=document.documentElement;e.dataset.theme=(e.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))=='dark'?'light':'dark'}
S.staff=S.staff||rows('Staff A|Cleaner|1|12000|Present;Staff B|Cook|1|15000|Present;Staff C|Guard|2|13000|On leave','n,job,p,pay,st');
S.stock=S.stock||rows('Mattresses|1|4|2;Bedsheets|1|6|10;Gas cylinders|2|1|2;Keys|2|9|5','n,p,qty,min');
S.note=S.note||[{d:TODAY,t:'Water tank cleaning',m:'No water on Sunday from 10 to 12.'}];S.inc=S.inc||[];
let me=0;const props=()=>S.props.map(p=>[p.id,p.n]),live=()=>S.res.filter(r=>r.st!='Left'&&inR(r.r));
Object.assign(A,{
addNote:()=>form('Post notice',[['t','Title'],['m','Message']],v=>{S.note.unshift({d:TODAY,...v});log('Operations','Notice posted: '+v.t)}),
copyNote:i=>copy(S.note[i].t+': '+S.note[i].m),
addStaff:()=>form('Add staff',[['n','Name'],['job','Job'],['p','Property',props()],['pay','Monthly salary','number']],v=>{S.staff.push({id:nid(S.staff),...v,p:+v.p,pay:+v.pay,st:'Present'});log('Operations','Staff added: '+v.n)}),
duty:id=>act(()=>{const s=by('staff',id);s.st=s.st=='Present'?'On leave':'Present';log('Operations',s.n+' marked '+s.st)}),
salary:id=>act(()=>{const s=by('staff',id),t='Salary: '+s.n+' '+TODAY.slice(0,7);if(S.exp.some(e=>e.t==t&&e.st!='Rejected'))return setTimeout(()=>alertBox('Salary already added this month.'));S.exp.push({id:nid(S.exp),d:TODAY,t,cat:'Salary',p:s.p,amt:s.pay,st:'Submitted'});log('Payment',t+' sent for approval')}),
addStock:()=>form('Add item',[['n','Item'],['p','Property',props()],['qty','Quantity','number'],['min','Alert below','number']],v=>{S.stock.push({id:nid(S.stock),n:v.n,p:+v.p,qty:+v.qty,min:+v.min});log('Operations','Item added: '+v.n)}),
qty:(id,n)=>act(()=>{const x=by('stock',id);x.qty=Math.max(0,x.qty+n);log('Operations',x.n+' stock '+x.qty)}),
addInc:()=>form('Report incident',[['t','What happened'],['p','Property',props()],['sev','Severity',['Low','Medium','High']]],v=>{S.inc.push({id:nid(S.inc),...v,p:+v.p,d:TODAY,st:'Open'});log('Operations','Incident: '+v.t)}),
closeInc:id=>act(()=>{by('inc',id).st='Resolved';log('Operations','Incident resolved')}),
move:()=>{const f=free();if(!f.length||!live().length)return alertBox('No vacant bed or resident available.');form('Transfer resident',[['id','Resident',live().map(r=>[r.id,r.n])],['bed','New bed',f],['rent','New monthly rent','number']],v=>{const r=by('res',v.id);S.block[r.r+'-'+r.b]='Cleaning';[r.r,r.b]=v.bed.split('-').map(Number);r.rent=+v.rent;log('Resident',r.n+' moved to '+rl(r.r))})},
myTicket:()=>form('Raise a complaint',[['t','Problem'],['cat','Category',['Electrical','Plumbing','Cleaning','Other']]],v=>{S.tick.push({id:nid(S.tick),...v,r:by('res',me).r,pri:'Medium',st:'Open',who:''});log('Operations','Resident complaint: '+v.t)}),
export:()=>copy([...document.querySelectorAll('main tr')].map(tr=>[...tr.cells].map(c=>'"'+c.innerText.replace(/"/g,'""').replace(/^[=+@]/,"'$&")+'"').join(',')).join('\n'))});
function copy(t){alertBox('Copy this text<textarea>'+esc(t)+'</textarea>');$('#d textarea').select();navigator.clipboard?.writeText(t).catch(()=>{})}
const add=(t,a)=>btn(t,a,'p')+'<p></p>';
Object.assign(V,{
Notices:()=>add('Post notice','A.addNote()')+cards(S.note.map((n,i)=>`<div class="card"><h3>${esc(n.t)}</h3><p>${esc(n.m)}</p><span class="muted">${n.d}</span> ${btn('Copy for WhatsApp',`A.copyNote(${i})`)}</div>`)),
Staff:()=>add('Add staff','A.addStaff()')+table('Name,Job,Property,Salary,Duty,Actions',S.staff.filter(s=>inP(s.p)).map(s=>[esc(s.n),esc(s.job),esc(pn(s.p)),$$(s.pay),s.st,btn('Change duty',`A.duty(${s.id})`)+btn('Add salary',`A.salary(${s.id})`)])),
Inventory:()=>add('Add item','A.addStock()')+table('Item,Property,Quantity,Status',S.stock.filter(x=>inP(x.p)).map(x=>[esc(x.n),esc(pn(x.p)),btn('−',`A.qty(${x.id},-1)`)+' '+x.qty+' '+btn('+',`A.qty(${x.id},1)`),x.qty<x.min?'Low':'OK'])),
Incidents:()=>add('Report incident','A.addInc()')+table('Date,Incident,Property,Severity,Status,Action',S.inc.filter(x=>inP(x.p)).map(x=>[x.d,esc(x.t),esc(pn(x.p)),x.sev,x.st,x.st=='Open'?btn('Resolve',`A.closeInc(${x.id})`):''])),
'My portal':()=>{const l=S.res.filter(r=>r.st!='Left');if(!l.some(r=>r.id==me))me=l[0]?.id;const r=by('res',me);if(!r)return'No active residents.';return`<p>Demo view of <select aria-label="Resident" onchange="me=+this.value;render()">${l.map(x=>`<option value="${x.id}" ${x.id==me?'selected':''}>${esc(x.n)}</option>`).join('')}</select></p>${add('Raise a complaint','A.myTicket()')}<h3>My invoices, ${esc(rl(r.r))}</h3>${table('Billing period,Type,Amount,Balance',S.inv.filter(i=>i.res==me).map(i=>[formatPeriod(i.per),i.type,$$(i.amt),$$(i.amt-i.paid)]))}<h3>My complaints in this room</h3>${table('Problem,Status',S.tick.filter(t=>t.r==r.r).map(t=>[esc(t.t),t.st]))}<h3>Notices</h3>${S.note.map(n=>`<p><b>${esc(n.t)}</b>: ${esc(n.m)}</p>`).join('')}`}});
const oldO=V.Overview,oldR=V.Residents;
V.Residents=()=>btn('Transfer resident','A.move()')+' '+oldR();
V.Overview=()=>cards(S.props.filter(p=>inP(p.id)).map(p=>{const b=sum(S.rooms.filter(r=>r.p==p.id),r=>r.beds),n=S.res.filter(r=>r.st!='Left'&&room(r.r).p==p.id).length,c=b?Math.round(n/b*100):0;return`<div class="card"><h3>${esc(p.n)}</h3><div class="ring" style="background:conic-gradient(#8b5cf6 ${c}%,var(--line) 0)"><b>${c}%</b></div><p>${n} of ${b} beds filled</p></div>`}))+`<p>${btn('Add resident','A.addRes()','p')} ${btn('New booking','A.addBook()','p')} ${btn('Log complaint','A.addTick()','p')} ${btn('Post notice','A.addNote()','p')}</p>`+oldO();
groups.Community=['Notices','Staff','Inventory','Incidents','My portal'];R.Owner=Object.keys(V);R['Property manager'].push('Notices','Staff','Inventory','Incidents');R['Front desk'].push('Notices');R.Resident=['My portal'];
const icon={Overview:'📊',Properties:'🏢','Rooms & beds':'🛏️',Residents:'👥',Bookings:'📅','Move-outs':'🧳',Payments:'💳',Receipts:'🧾',Ledger:'📒',Expenses:'💸',Reports:'📈',Maintenance:'🔧',Electricity:'⚡','Dining & meals':'🍛',Visitors:'🚪',Housekeeping:'🧹','Audit log':'🔍',Notices:'📣',Staff:'🧑‍🍳',Inventory:'📦',Incidents:'🚨','My portal':'🙋'};
const base=render;render=()=>{base();if(!role)return;document.querySelectorAll('nav button').forEach(b=>b.prepend((icon[b.textContent]||'')+' '));document.querySelectorAll('td').forEach(td=>{const t=td.textContent;if(!td.children.length&&/^(Paid|Active|Verified|Confirmed|Present|Resolved|OK|Pending|Notice|Submitted|Approved|In Progress|On leave|Open|High|Low)$/.test(t))td.innerHTML=`<span class="tag ${/Open|High|^Low$/.test(t)?'r':/Pending|Notice|Submitted|Progress|leave/.test(t)?'w':''}">${t}</span>`});if($('main table'))$('.bar').insertAdjacentHTML('beforeend',btn('Export CSV','A.export()'))};
document.body.insertAdjacentHTML('beforeend','<div id="toast" role="status"></div>');let seen=S.log[0],timer;const ping=()=>setTimeout(()=>{if(S.log[0]!==seen){seen=S.log[0];$('#toast').textContent='✅ '+seen.m;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',2500)}});['click','submit','change'].forEach(e=>document.addEventListener(e,ping));
S.leave=S.leave||[];S.roll=S.roll||{};
Object.assign(A,{
addLeave:()=>{if(!live().length)return alertBox('Add a resident first.');form('Leave / outpass request',[['res','Resident',live().map(r=>[r.id,r.n])],['from','From','date',TODAY],['to','To','date',TODAY],['why','Reason']],v=>{if(v.to<v.from)return'End date is before start date.';S.leave.push({id:nid(S.leave),...v,res:+v.res,st:'Pending'});log('Resident','Leave requested')})},
leave:(id,st)=>act(()=>{by('leave',id).st=st;log('Resident','Leave '+st)}),
roll:(id,val)=>act(()=>{(S.roll[TODAY]=S.roll[TODAY]||{})[id]=val;log('Operations',by('res',id).n+' marked '+val)}),
backup:()=>copy(JSON.stringify(S)),
restore:()=>form('Restore backup (replaces current data)',[['t','Paste backup text']],v=>{try{const d=JSON.parse(v.t);if(!['props','rooms','res','inv','pay','log'].every(k=>Array.isArray(d[k])))throw 0;localStorage.cozy=v.t;location.reload()}catch(e){return'Could not restore this backup.'}}),
fresh:()=>form('Delete all data and start empty',[['ok','Type DELETE to confirm']],v=>{if(v.ok!='DELETE')return'Type DELETE in capitals.';for(const k in S)if(Array.isArray(S[k]))S[k]=[];Object.assign(S,{block:{},exits:{},roll:{},plates:{B:0,L:0,D:0},fresh:1});S.meals.forEach(m=>m.B=m.L=m.D='');prop=0})});
Object.assign(V,{
'Leave requests':()=>add('New request','A.addLeave()')+table('Resident,From,To,Reason,Status,Action',S.leave.filter(x=>resIn(x.res)).map(x=>[esc(by('res',x.res).n),esc(x.from),esc(x.to),esc(x.why),x.st,x.st=='Pending'?btn('Approve',`A.leave(${x.id},'Approved')`)+btn('Reject',`A.leave(${x.id},'Rejected')`):''])),
'Night attendance':()=>`<p>${TODAY}</p>`+table('Resident,Room,Today,Mark',live().map(r=>[esc(r.n),esc(rl(r.r)),S.roll[TODAY]?.[r.id]||'Not marked',btn('In',`A.roll(${r.id},'In')`)+btn('Out',`A.roll(${r.id},'Out')`)])),
Settings:()=>cards([`<div class="card"><h3>Backup</h3><p>Copy your data and keep it safe.</p>${btn('Backup','A.backup()','p')} ${btn('Restore','A.restore()')}</div>`,`<div class="card"><h3>Start fresh</h3><p>Remove all records, then add your property and rooms.</p>${btn('Delete all data','A.fresh()')}</div>`])});
groups.Community.push('Leave requests','Night attendance');groups.Governance.push('Settings');R.Owner.push('Leave requests','Night attendance','Settings');R['Property manager'].push('Leave requests','Night attendance');R.Security.push('Night attendance');
Object.assign(icon,{'Leave requests':'\ud83d\udcdd','Night attendance':'\ud83c\udf19',Settings:'\u2699\ufe0f'});
const withChart=V.Overview;V.Overview=()=>{const h=withChart();return S.fresh?h.split('<div class="card"><h3>Collections and expenses')[0]:h};
S.parcel=S.parcel||[];S.rate=S.rate||[];
function party(){for(let i=0;i<24;i++){const s=document.createElement('span');s.className='pop';s.textContent=['\ud83c\udf89','\u2b50','\ud83d\udcb0','\ud83c\udf88'][i%4];s.style.left=Math.random()*95+'vw';s.style.animationDelay=Math.random()/2+'s';document.body.append(s);setTimeout(()=>s.remove(),2300)}}
const pay0=payInv;payInv=(...a)=>{pay0(...a);party()};
Object.assign(A,{
addParcel:()=>{if(!live().length)return alertBox('Add a resident first.');form('Parcel received',[['res','For',live().map(r=>[r.id,r.n])],['from','Courier or sender']],v=>{S.parcel.push({id:nid(S.parcel),res:+v.res,from:v.from,d:TODAY,st:'Waiting'});log('Operations','Parcel received from '+v.from)})},
give:id=>act(()=>{by('parcel',id).st='Collected';log('Operations','Parcel handed over')}),
star:(m,n)=>act(()=>{S.rate.push({id:nid(S.rate),m,n,d:TODAY});log('Operations',m+' rated '+n+' stars');if(n==5)party()})});
Object.assign(V,{
Home:()=>cards(R[role].filter(p=>p!='Home').map(p=>`<button class="tile" onclick="go('${p}')"><i>${icon[p]||''}</i>${p}</button>`)),
'Complaint board':()=>add('Log complaint','A.addTick()')+'<p class="muted">Drag a card to another column, or use its button.</p><div class="cols">'+['Open','In Progress','Resolved'].map((s,i,a)=>`<section ondragover="event.preventDefault()" ondrop="A.tick(+event.dataTransfer.getData('t'),'st','${s}')"><h3>${['\ud83d\ude1f','\ud83d\udee0\ufe0f','\ud83d\ude04'][i]} ${s}</h3>${S.tick.filter(t=>t.st==s&&inR(t.r)).map(t=>`<div class="card" draggable="true" ondragstart="event.dataTransfer.setData('t',${t.id})"><b>${esc(t.t)}</b><br>${esc(rl(t.r))}, ${t.pri}<br>${btn(i<2?'Move to '+a[i+1]:'Reopen',`A.tick(${t.id},'st','${a[(i+1)%3]}')`)}</div>`).join('')||'<p class="muted">Nothing here</p>'}</section>`).join('')+'</div>',
Parcels:()=>add('Add parcel','A.addParcel()')+table('Date,Resident,From,Status,Action',S.parcel.filter(x=>resIn(x.res)).map(x=>[x.d,esc(by('res',x.res).n),esc(x.from),x.st,x.st=='Waiting'?btn('Hand over',`A.give(${x.id})`):''])),
'Food ratings':()=>cards(['Breakfast','Lunch','Dinner'].map(m=>{const r=S.rate.filter(x=>x.m==m);return`<div class="card"><h3>${m}</h3><p>${r.length?(sum(r,x=>x.n)/r.length).toFixed(1)+' of 5 from '+r.length:'No ratings yet'}</p>${[1,2,3,4,5].map(n=>btn(n+'\u2b50',`A.star('${m}',${n})`)).join(' ')}</div>`}))});
Object.assign(icon,{Home:'\ud83c\udfe0','Complaint board':'\ud83d\udccc',Parcels:'\ud83d\udce6','Food ratings':'\u2b50',Inventory:'\ud83e\uddfa'});
groups.Workspace.unshift('Home');groups.Operations.push('Complaint board','Parcels','Food ratings');R.Owner.push('Complaint board','Parcels','Food ratings');R['Property manager'].push('Complaint board','Parcels','Food ratings');R.Security.push('Parcels');R.Resident.push('Food ratings');R.Kitchen.push('Food ratings');for(const k in R)R[k].unshift('Home');
let tip=0;const base2=render;render=()=>{base2();if(!role)return;const cur=Object.keys(groups).find(g=>groups[g].includes(page));$('nav').innerHTML=`<h2>\ud83d\udecf\ufe0f CozyBunk</h2><div class="row">${Object.keys(groups).filter(g=>groups[g].some(can)).map(g=>btn(g,`go('${groups[g].find(can)}')`,g==cur?'on':'')).join('')}</div><div class="row">${groups[cur].filter(can).map(p=>btn((icon[p]||'')+' '+p,`go('${p}')`,p==page?'on':'')).join('')}</div>`;
const s=stats(),tips=['Tap a section above to get started.',$$(s.due)+' is still to be collected.',(s.beds-s.used)+' beds are not occupied.',S.parcel.filter(x=>x.st=='Waiting').length+' parcels are waiting.'];$('.bar').insertAdjacentHTML('afterend',`<div class="mascot"><button aria-label="Next tip" onclick="tip++;render()">\ud83e\udd89</button><div class="card">${role=='Owner'?tips[tip%4]:'Hello! Have a good day.'}</div></div>`);
document.querySelectorAll('.bed').forEach(el=>el.onclick=e=>{if(e.target.closest('button'))return;const t=el.firstElementChild.textContent,r=live().find(x=>t.endsWith(': '+x.n));alertBox(r?`<b>${esc(r.n)}</b><br>Rent ${$$(r.rent)}<br>Dues ${$$(sum(S.inv.filter(i=>i.res==r.id),i=>i.amt-i.paid))}<br>KYC ${r.kyc}`:esc(t))})};
party=()=>{};for(const k in icon)delete icon[k];S.vendor=S.vendor||[];
Object.assign(A,{
profile:id=>{const r=by('res',id);alertBox(`<b>${esc(r.n)}</b> (${esc(rl(r.r))}, bed ${r.b})<br>Phone ${esc(r.ph)}, KYC ${r.kyc}, ${r.st}<br>Rent ${$$(r.rent)}, deposit ${$$(r.dep)}${table('Period,Type,Amount,Balance',S.inv.filter(i=>i.res==id).map(i=>[i.per,i.type,$$(i.amt),$$(i.amt-i.paid)]))}${btn('Edit details',`d.close();A.edit(${id})`)}`)},
edit:id=>{const r=by('res',id);form('Edit resident',[['n','Full name','text',r.n],['ph','Phone','tel',r.ph],['rent','Monthly rent','number',r.rent]],v=>{if(!/^\d{10}$/.test(v.ph))return'Phone must be 10 digits.';Object.assign(r,{n:v.n,ph:v.ph,rent:+v.rent});log('Resident','Updated '+v.n)})},
fee:id=>form('Add late fee',[['amt','Amount','number',200]],v=>{if(!(v.amt>0))return'Enter an amount above zero.';const per=TODAY.slice(0,7);if(S.inv.some(i=>i.res==id&&i.per==per&&i.type=='Late fee'))return'Late fee already added this month.';S.inv.push({id:nid(S.inv),res:id,per,type:'Late fee',amt:+v.amt,paid:0});log('Payment','Late fee for '+by('res',id).n)}),
addVendor:()=>form('Add vendor',[['n','Vendor name'],['job','Service'],['ph','Phone','tel']],v=>{S.vendor.push({id:nid(S.vendor),...v});log('Operations','Vendor added: '+v.n)})});
const bars=(title,list)=>{const top=Math.max(1,...list.map(x=>x[1]));return`<div class="card"><h3>${title}</h3>${list.map(([n,v])=>`<div>${esc(n)}: ${$$(v)}<div class="meter" style="width:${v/top*100}%"></div></div>`).join('')||'No data yet'}</div>`};
Object.assign(V,{
'Dues follow-up':()=>table('Resident,Room,Outstanding,Actions',S.res.filter(r=>inR(r.r)).map(r=>({r,open:S.inv.filter(i=>i.res==r.id&&i.paid<i.amt)})).filter(x=>x.open.length).map(({r,open})=>[esc(r.n),esc(rl(r.r)),$$(sum(open,i=>i.amt-i.paid)),btn('Collect',`A.pay(${open[0].id})`)+btn('Reminder',`A.remind(${open[0].id})`)+btn('Late fee',`A.fee(${r.id})`)])),
'Deposit register':()=>table('Resident,Room,Status,Deposit held',live().map(r=>[esc(r.n),esc(rl(r.r)),r.st,$$(r.dep)]))+`<p><b>Total held: ${$$(sum(live(),r=>r.dep))}</b></p>`,
Vendors:()=>add('Add vendor','A.addVendor()')+table('Vendor,Service,Phone',S.vendor.map(x=>[esc(x.n),esc(x.job),esc(x.ph)]))});
groups.Finance.push('Dues follow-up','Deposit register');groups.Community.push('Vendors');R.Owner.push('Dues follow-up','Deposit register','Vendors');R.Accountant.push('Dues follow-up','Deposit register');R['Property manager'].push('Vendors');
const plainRes=V.Residents;V.Residents=()=>{let h=plainRes();live().forEach(r=>h=h.replace(`<td>${esc(r.n)}</td>`,`<td><button class="link" onclick="A.profile(${r.id})">${esc(r.n)}</button></td>`));return h};
const plainOver=V.Overview;V.Overview=()=>{const c={};S.exp.filter(e=>e.st=='Paid'&&inP(e.p)).forEach(e=>c[e.cat]=(c[e.cat]||0)+e.amt);const iv=S.inv.filter(i=>resIn(i.res));return plainOver()+'<p></p>'+cards([bars('Expenses by category',Object.entries(c)),bars('Invoice status',[['Received',sum(iv,i=>i.paid)],['Outstanding',sum(iv,i=>i.amt-i.paid)]])])};
const base3=render;render=()=>{base3();if(!role)return;$('.mascot')?.remove();document.querySelectorAll('main th').forEach(th=>{th.title='Sort';th.onclick=()=>{const t=th.closest('table'),i=th.cellIndex,dir=th.dataset.d=='1'?-1:1;th.dataset.d=dir==1?'1':'';[...t.rows].slice(1).sort((a,b)=>dir*(a.cells[i]?.innerText||'').localeCompare(b.cells[i]?.innerText||'',undefined,{numeric:true})).forEach(x=>x.parentNode.append(x))}})};
A.find=v=>{v=v.trim().toLowerCase();if(!v)return;const r=live().find(x=>[x.n,x.ph,rl(x.r)].join(' ').toLowerCase().includes(v));r&&can('Residents')?A.profile(r.id):alertBox('No matching resident found.')};
const alerts=()=>[[S.inv.filter(i=>i.paid<i.amt&&resIn(i.res)).length,'unpaid invoices','Payments'],[S.tick.filter(t=>t.st!='Resolved'&&inR(t.r)).length,'open complaints','Maintenance'],[(S.leave||[]).filter(x=>x.st=='Pending'&&resIn(x.res)).length,'leave requests waiting','Leave requests'],[S.exp.filter(e=>e.st=='Submitted'&&inP(e.p)).length,'expenses to approve','Expenses'],[S.stock.filter(x=>x.qty<x.min&&inP(x.p)).length,'items low in stock','Inventory'],[S.parcel.filter(x=>x.st=='Waiting'&&resIn(x.res)).length,'parcels waiting','Parcels']].filter(a=>a[0]&&can(a[2]));
A.bell=()=>alertBox('<b>Needs attention</b><br>'+(alerts().map(([n,t,p])=>btn(n+' '+t,`d.close();go('${p}')`)).join(' ')||'All clear.'));
const base4=render;render=()=>{const y=$('nav')?.scrollTop||0;base4();if(!role)return;$('nav').innerHTML='<h2 class="brand">'+LOGO+'NivasDesk</h2>'+Object.entries(groups).filter(([g,a])=>a.some(can)).map(([g,a])=>`<small>${g}</small><div class="row">${a.filter(can).map(p=>btn(p,`go('${p}')`,p==page?'on':'')).join('')}</div>`).join('');$('nav').scrollTop=y;$('.bar').insertAdjacentHTML('beforeend',(can('Residents')?'<input aria-label="Find resident" placeholder="Find resident or room" onchange="A.find(this.value)">':'')+btn('Alerts ('+alerts().length+')','A.bell()','p'))};
const E={Home:'🏠',Overview:'📊',Properties:'🏢','Rooms & beds':'🛏️',Residents:'👥',Bookings:'📅','Move-outs':'🧳',Payments:'💳',Receipts:'🧾',Ledger:'📒',Expenses:'💸',Reports:'📈','Dues follow-up':'⏰','Deposit register':'🔐',Maintenance:'🔧',Electricity:'⚡','Dining & meals':'🍛',Visitors:'🚪',Housekeeping:'🧹','Complaint board':'📌',Parcels:'📦','Food ratings':'⭐',Notices:'📣',Staff:'🧑‍🍳',Inventory:'🧺',Incidents:'🚨','My portal':'🙋','Leave requests':'📝','Night attendance':'🌙',Vendors:'🤝','Audit log':'🔍',Settings:'⚙️'};
Object.assign(icon,E);
party=()=>{for(let i=0;i<30;i++){const s=document.createElement('span');s.className='pop';s.textContent=['🎉','✨','💰','🎊'][i%4];s.style.left=Math.random()*95+'vw';s.style.animationDelay=Math.random()/2+'s';document.body.append(s);setTimeout(()=>s.remove(),2300)}};
let shown='';const base5=render;render=()=>{base5();if(!role){shown='';return}document.querySelectorAll('nav button').forEach(b=>b.prepend((E[b.textContent]||'•')+' '));$('main h1').prepend((E[page]||'')+' ');if(shown==page)return;shown=page;$('main').classList.add('in');scrollTo(0,0);
if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;document.querySelectorAll('.kpi b').forEach(el=>{const end=el.textContent,n=parseFloat(end.replace(/[^\d.]/g,''));if(!n||end.includes('-'))return;const t0=performance.now(),step=t=>{const p=Math.min(1,(t-t0)/700);el.textContent=p<1?(end.startsWith('₹')?$$(Math.round(n*p)):Math.round(n*p)+(end.endsWith('%')?'%':'')):end;if(p<1)requestAnimationFrame(step)};requestAnimationFrame(step)})};
const LOGO='<svg width="30" height="30" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="12" fill="#fbbf24"/><path d="M9 23 24 10l15 13v15H9z" fill="#312e81"/><path d="M15 34v-9m0 5h18v4m-13-8h11v4H20z" stroke="#fff" stroke-width="2.5" fill="none"/></svg>';
delete V.Home;groups.Workspace=groups.Workspace.filter(p=>p!='Home');for(const k in R)R[k]=R[k].filter(p=>p!='Home');
const SAMPLE={'2026-07':[24000,18000],'2026-08':[26000,20000],'2026-09':[27000,21000],'2026-10':[28000,22000],'2026-11':[29000,22000]};
const donut=(title,list,mid)=>{const col=['#6366f1','#14b8a6','#f59e0b','#ec4899','#3b82f6'],tot=sum(list,x=>x[1])||1;let at=0;const stops=list.map(([n,v],i)=>{const from=at;at+=v/tot*100;return`${col[i%5]} ${from}% ${at}%`}).join(',')||'var(--line) 0 100%';return`<div class="card"><h3>${title}</h3><div class="donut" style="background:conic-gradient(${stops})"><b>${mid}</b></div>${list.map(([n,v],i)=>`<div><span class="dot" style="background:${col[i%5]}"></span>${esc(n)}: ${$$(v)}</div>`).join('')||'No data yet'}</div>`};
V.Overview=()=>{const s=stats(),led=ledger(),iv=S.inv.filter(i=>resIn(i.res)),got=sum(iv,i=>i.paid),cat={};S.exp.filter(e=>e.st=='Paid'&&inP(e.p)).forEach(e=>cat[e.cat]=(cat[e.cat]||0)+e.amt);
const months=[...Array(6)].map((_,i)=>{const d=new Date(+TODAY.slice(0,4),+TODAY.slice(5,7)-6+i,1),k=d.toLocaleDateString('en-CA').slice(0,7),demo=!S.fresh&&!prop&&SAMPLE[k],here=led.filter(l=>l[0].startsWith(k));return{m:d.toLocaleString('en',{month:'short'}),demo,a:demo?demo[0]:sum(here.filter(l=>l[3]>0),l=>l[3]),b:demo?demo[1]:-sum(here.filter(l=>l[3]<0),l=>l[3])}}),top=Math.max(1,...months.flatMap(x=>[x.a,x.b]));
return`<div class="hero">${LOGO}<div><h2>NivasDesk</h2><p>Every bed, rupee and resident on one desk.</p></div></div>`+cards([kpi(`Occupancy (${s.used}/${s.beds})`,s.pc+'%','Rooms & beds'),kpi('Total collected',$$(s.inn),'Ledger'),kpi('Dues',$$(s.due),'Payments'),kpi('Net cash flow',$$(s.inn-s.out),'Reports')])+
`<div class="card"><h3>Money in and out, last 6 months</h3><p><span class="dot" style="background:#4f46e5"></span>Collections <span class="dot" style="background:#be185d"></span>Expenses${months.some(x=>x.demo)?' <span class="muted">Faded months are sample figures.</span>':''}</p><div class="cols6">${months.map(x=>`<div class="${x.demo?'sample':''}"><small>${(x.a/1000).toFixed(0)}k / ${(x.b/1000).toFixed(0)}k</small><div class="pair"><i style="height:${x.a/top*100}%" title="Collections ${$$(x.a)}"></i><i style="height:${x.b/top*100}%" title="Expenses ${$$(x.b)}"></i></div>${x.m}</div>`).join('')}</div></div><p></p>`+
cards([donut('Expenses by category',Object.entries(cat),$$(sum(Object.values(cat),x=>x))),donut('Invoice status',[['Received',got],['Outstanding',s.due]],Math.round(got/(got+s.due||1)*100)+'%'),`<div class="card"><h3>Needs attention</h3>${alerts().map(([n,t,p])=>btn(n+' '+t,`go('${p}')`)).join(' ')||'All clear.'}</div>`,`<div class="card"><h3>Recent activity</h3>${S.log.slice(0,5).map(l=>`<div>${esc(l.m)}</div>`).join('')}</div>`])};
S.lead=S.lead||[];
Object.assign(A,{
addLead:()=>form('New website enquiry',[['n','Name'],['ph','Phone','tel'],['room','Room type',['2 sharing','3 sharing','4 sharing']],['date','Visit date','date',TODAY]],v=>{S.lead.push({id:nid(S.lead),...v,st:'New'});log('Resident','Enquiry from '+v.n)}),
lead:(id,st)=>act(()=>{by('lead',id).st=st;log('Resident','Enquiry marked '+st)}),
share:()=>copy(document.querySelector('#sum').innerText)});
Object.assign(V,{
Enquiries:()=>add('Add enquiry','A.addLead()')+table('Name,Phone,Room,Visit date,Status,Actions',S.lead.map(x=>[esc(x.n),esc(x.ph),esc(x.room),esc(x.date),x.st,x.st=='Joined'||x.st=='Closed'?'':btn('Visited',`A.lead(${x.id},'Visited')`)+btn('Joined',`A.lead(${x.id},'Joined')`)+btn('Close',`A.lead(${x.id},'Closed')`)])),
'Daily summary':()=>{const s=stats(),got=sum(S.pay.filter(p=>p.d==TODAY&&!p.rev&&p.m!='Deposit'&&resIn(by('inv',p.inv).res)),p=>p.amt);return add('Copy to share','A.share()')+`<div class="card" id="sum"><h3>Summary for ${TODAY}</h3><p>Beds filled: ${s.used} of ${s.beds}</p><p>Collected today: ${$$(got)}</p><p>Total dues: ${$$(s.due)}</p>${alerts().map(([n,t])=>`<p>${n} ${t}</p>`).join('')}</div>`}});
groups.Workspace.push('Daily summary','Enquiries');R.Owner.push('Daily summary','Enquiries');R['Property manager'].push('Daily summary','Enquiries');R['Front desk'].push('Enquiries');E.Enquiries=icon.Enquiries='📞';E['Daily summary']=icon['Daily summary']='🗒️';
const MENU=[['Idli, sambar, coconut chutney','Rice, tomato dal, beans poriyal, curd','Chapati, paneer butter masala, rice'],['Vegetable upma, peanut chutney','Sambar rice, potato fry, papad','Jeera rice, dal tadka, egg curry'],['Masala dosa, sambar','Rice, palak dal, cabbage curry, rasam','Roti, chana masala, curd rice'],['Poha, boiled egg or banana','Vegetable pulao, raita, gutti vankaya','Chapati, mixed vegetable kurma, rice'],['Puri, aloo curry','Lemon rice, bendakaya fry, curd','Veg fried rice, gobi Manchurian'],['Pongal, vada, chutney','Rice, dosakaya dal, carrot fry, buttermilk','Phulka, rajma, rice'],['Pesarattu, ginger chutney','Chicken or paneer biryani, raita, sweet','Curd rice, pickle, light curry']];
if(!S.fresh&&S.meals.every(m=>m.B=='Idli')){S.meals.forEach((m,i)=>[m.B,m.L,m.D]=MENU[i]);save()}
V['Dining & meals']=()=>cards([['B','\ud83c\udf05 Breakfast'],['L','\u2600\ufe0f Lunch'],['D','\ud83c\udf19 Dinner']].map(([k,n])=>`<div class="card"><h3>${n}</h3><p class="muted">Plates today</p>${btn('\u2212',`A.plate('${k}',-1)`)} <b style="font-size:28px;margin:0 14px">${S.plates[k]}</b> ${btn('+',`A.plate('${k}',1)`)}</div>`))+'<h2>Weekly menu</h2><p class="muted">Edit any dish and click outside the box to save.</p><div class="week">'+S.meals.map((m,i)=>`<div class="card ${i==(new Date().getDay()+6)%7?'now':''}"><h3>${m.d}</h3>${[['B','Breakfast'],['L','Lunch'],['D','Dinner']].map(([k,n])=>`<label>${n}<textarea onchange="A.meal(${i},'${k}',this.value)">${esc(m[k])}</textarea></label>`).join('')}</div>`).join('')+'</div>';
A.allIn=()=>act(()=>{const d=S.roll[TODAY]=S.roll[TODAY]||{};live().forEach(r=>d[r.id]=d[r.id]||'In');log('Operations','Unmarked residents marked In')});
const roll0=V['Night attendance'];V['Night attendance']=()=>btn('Mark all unmarked as In','A.allIn()','p')+roll0();
const base6=render;render=()=>{base6();if(!role){$('.login h1').innerHTML=LOGO+'NivasDesk';return}
document.querySelectorAll('td').forEach(td=>{const b=td.querySelectorAll(':scope>button:not(.link)');if(b.length<2||td.textContent.includes('\u2212'))return;td.classList.add('acts');b.forEach(x=>{const t=x.textContent;x.classList.add('act',/Collect|^In$|Approve|Confirm|Pay|Visited|Joined|Check in/.test(t)?'good':/Late|^Out$|Reject|Cancel|Close|Reverse/.test(t)?'warnb':'info');const m=(x.getAttribute('onclick')||'').match(/roll\((\d+)/);if(m&&S.roll[TODAY]?.[m[1]]==t)x.classList.add('sel')})});
document.querySelectorAll('.card>h3').forEach(h=>{if(h.textContent=='Needs attention')h.parentNode.classList.add('attn')})};

const savedERPTheme=localStorage.erpTheme;
if(savedERPTheme==='light'||savedERPTheme==='dark')document.documentElement.dataset.theme=savedERPTheme;
const currentTheme=theme;
theme=()=>{currentTheme();localStorage.erpTheme=document.documentElement.dataset.theme||''};

function enhanceERP(){
  if(!role)return;
  const nav=$('nav'),app=$('#app');
  if(nav&&!nav.querySelector('#erpCollapse')){
    nav.insertAdjacentHTML('beforeend','<button id="erpCollapse" aria-label="Collapse navigation"></button>');
  }
  $('#erpCollapse')?.addEventListener('click',()=>{
    app.classList.toggle('erp-collapsed');
    localStorage.erpCollapsed=app.classList.contains('erp-collapsed')?'1':'';
  });
  if(localStorage.erpCollapsed==='1')app.classList.add('erp-collapsed');
  if(localStorage.erpCompact==='1')app.classList.add('compact');
  const bar=$('.bar');
  if(bar&&!bar.querySelector('.live-state')){
    bar.insertAdjacentHTML('beforeend','<span class="live-state" title="Server connection is active"><i></i> Live</span>');
  }
  if(bar&&!bar.querySelector('.command-trigger')){
    bar.insertAdjacentHTML('beforeend','<button class="command-trigger" onclick="openCommands()" aria-label="Open command menu">Quick actions <kbd>⌘K</kbd></button>');
  }
  if(!document.querySelector('#commandPalette')){
    document.body.insertAdjacentHTML('beforeend','<div class="command-palette" id="commandPalette" role="dialog" aria-modal="true" aria-label="Quick actions"><div class="command-dialog"><input id="commandSearch" placeholder="Search pages and actions..." autocomplete="off"><div class="command-list" id="commandList"></div></div></div>');
  }
  if(!document.querySelector('#activityDrawer')){
    document.body.insertAdjacentHTML('beforeend','<aside id="activityDrawer" class="activity-drawer" aria-label="Activity panel"><div class="activity-head"><div><span>Activity</span><h3>Recent updates</h3></div><button onclick="toggleActivity()" aria-label="Close activity panel">×</button></div><div class="activity-list">'+S.log.slice(0,8).map(l=>`<article><i></i><div><b>${esc(l.cat)}</b><p>${esc(l.m)}</p><small>${esc(l.d)}</small></div></article>`).join('')+'</div><button class="activity-clear" onclick="toggleActivity()">Close activity</button></aside><div id="activityShade" class="activity-shade" onclick="toggleActivity()"></div>');
  }
  if(bar&&!bar.querySelector('.activity-trigger')){
    bar.insertAdjacentHTML('beforeend','<button class="activity-trigger" onclick="toggleActivity()" aria-label="Open activity panel">Activity <span>'+Math.min(9,alerts().length)+'</span></button>');
  }
  if(bar&&!bar.querySelector('.premium-tools')){
    bar.insertAdjacentHTML('beforeend','<div class="premium-tools"><select id="erpStatusFilter" aria-label="Filter visible rows"><option value="">All statuses</option><option>Paid</option><option>Pending</option><option>Active</option><option>Open</option><option>Resolved</option></select><button onclick="toggleERPDensity()" id="erpDensity" title="Toggle comfortable/compact rows">Density</button><button onclick="window.print()" title="Print or save report">Print</button></div>');
  }
  const statusFilter=$('#erpStatusFilter');
  statusFilter?.addEventListener('change',()=>filterERPRows(statusFilter.value));
  if(page==='Overview'){
    const main=$('main');
    if(main&&!main.querySelector('.overview-toolbar')){
      $('.hero')?.insertAdjacentHTML('afterend','<div class="overview-toolbar"><div><span class="live-dot"></span><b>Operations live</b><small>Today · '+TODAY+'</small></div><div class="overview-filters"><button class="on" onclick="setERPRange(this,\'Today\')">Today</button><button onclick="setERPRange(this,\'7 days\')">7 days</button><button onclick="setERPRange(this,\'30 days\')">30 days</button><button class="toolbar-refresh" onclick="refreshERP()">↻ Refresh</button></div></div>');
    }
  }
}

function toggleActivity(){
  const drawer=$('#activityDrawer'),shade=$('#activityShade');
  if(!drawer)return;
  drawer.classList.toggle('open');
  shade.classList.toggle('open');
}
function setERPRange(button,label){
  button.parentElement.querySelectorAll('button').forEach(b=>b.classList.remove('on'));
  button.classList.add('on');
  showERPToast('Dashboard range set to '+label);
}
function refreshERP(){
  if(typeof sync==='function')sync();
  showERPToast('Dashboard refreshed');
}
function showERPToast(message){
  let toast=$('#erpToast');
  if(!toast){document.body.insertAdjacentHTML('beforeend','<div id="erpToast" class="erp-toast" role="status"></div>');toast=$('#erpToast')}
  toast.textContent=message;
  toast.classList.add('show');
  clearTimeout(window.erpToastTimer);
  window.erpToastTimer=setTimeout(()=>toast.classList.remove('show'),2200);
}

function openCommands(){
  const palette=$('#commandPalette'),search=$('#commandSearch');
  if(!palette)return;
  palette.classList.add('open');
  renderCommandItems('');
  search.focus();
  search.select();
}
function closeCommands(){
  const palette=$('#commandPalette');
  if(palette)palette.classList.remove('open');
}
function filterERPRows(status){
  document.querySelectorAll('main table tr').forEach((row,index)=>{
    if(index===0)return;
    row.style.display=!status||row.textContent.toLower?.().includes(status.toLower())?'':'none';
  });
}
function toggleERPDensity(){
  const app=$('#app');
  app?.classList.toggle('compact');
  localStorage.erpCompact=app?.classList.contains('compact')?'1':'';
  showERPToast(app?.classList.contains('compact')?'Compact table density':'Comfortable table density');
}
function renderCommandItems(query){
  const list=$('#commandList');
  if(!list)return;
  const pages=R[role].filter(p=>p!='Home').filter(p=>p.toLowerCase().includes(query.toLower()));
  const actions=[
    ['Add resident','A.addRes()','Create a resident record'],
    ['New booking','A.addBook()','Hold a bed'],
    ['Log complaint','A.addTick()','Create a maintenance ticket'],
    ['Post notice','A.addNote()','Send a resident notice']
  ].filter(a=>a[0].toLowerCase().includes(query.toLower()));
  const items=[
    ...pages.map(p=>[p,`go('${p.replace(/'/g,"\\'")}')`,`Open ${p}`]),
    ...actions
  ];
  list.innerHTML=items.length?items.map(([name,action,description])=>`<button class="command-item" onclick="closeCommands();${action}"><span>${E[name]||'•'} ${esc(name)}</span><span>${esc(description)}</span></button>`).join(''):'<div class="command-empty">No matching pages or actions</div>';
}
document.addEventListener('click',e=>{
  if(e.target.id==='commandPalette')closeCommands();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')closeCommands();
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
    e.preventDefault();openCommands();
  }
});
document.addEventListener('input',e=>{
  if(e.target.id==='commandSearch')renderCommandItems(e.target.value.trim());
});

const baseERP=render;
render=()=>{baseERP();enhanceERP()};
addEventListener('keydown',e=>{
  if(!role)return;
  const editing=/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||'');
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();const search=$('.bar input[aria-label="Find resident"],.bar input[aria-label="Search tables"]');search?.focus()}
  if(e.key==='/'&&!editing){e.preventDefault();const search=$('.bar input[aria-label="Find resident"],.bar input[aria-label="Search tables"]');search?.focus()}
});
render();
