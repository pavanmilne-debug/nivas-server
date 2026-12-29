const $=q=>document.querySelector(q),cards=(id,a)=>$(id).innerHTML=a.map(x=>`<div class="card">${x}</div>`).join('');
cards('#stats',[['2','residences'],['84','beds'],['3','meals a day'],['24/7','warden support']].map(([a,b])=>`<div class="price">${a}</div>${b}`));
cards('#am',[['High-speed Wi-Fi','Rooms and study areas'],['Daily housekeeping','Common areas and washrooms'],['CCTV and entry register','Entrances and corridors'],['Laundry','Washing machines on each floor'],['Power backup','Lights, fans and Wi-Fi'],['Hot water and drinking water','Geysers and filtered water']].map(([a,b])=>`<h3>${a}</h3>${b}`));
function plan(m){$('#tabs').innerHTML=['Non-AC','AC'].map((t,i)=>`<button class="${i==m?'on':''}" onclick="plan(${i})">${t}</button>`).join('');cards('#plans',[['Two sharing',9500,'Spacious, with attached washroom'],['Three sharing',8200,'Our most balanced option'],['Four sharing',7000,'Best value for students']].map(([n,p,d])=>`<h3>${n}</h3><div class="price">₹${(p+m*2000).toLocaleString('en-IN')}</div><p>per month, meals included<br>${d}</p><a class="btn o" href="#visit">Enquire</a>`))}
plan(0);
const f=$('#f');f.d.min=new Date().toLocaleDateString('en-CA');
function updateFormProgress(){
  const fields=[f.n,f.p,f.b,f.d],complete=fields.filter(x=>x && x.value.trim()).length;
  document.querySelectorAll('#formProgress span').forEach((step,i)=>step.classList.toggle('on',i<=complete));
  document.querySelectorAll('#formProgress i').forEach((line,i)=>line.classList.toggle('on',i<complete));
}
fieldsForProgress=[f.n,f.p,f.b,f.d];fieldsForProgress.forEach(field=>field?.addEventListener('input',updateFormProgress));updateFormProgress();
f.onsubmit=e=>{e.preventDefault();$('#out').innerHTML='<p><b>Not sent yet.</b> Copy this message and send it to the hostel.</p><textarea rows="4" readonly></textarea>';$('#out textarea').value=`Hello, I am ${f.n.value}. I would like to visit ${f.b.value} on ${f.d.value}. My phone number is ${f.p.value}.`};

$('#rooms').insertAdjacentHTML('afterend',`<section id="calc"><div class="w g"><div><span class="k">Cost calculator</span><h2>Plan your budget</h2><p><label>Room<select id="cr"><option value="9500">Two sharing</option><option value="8200">Three sharing</option><option value="7000">Four sharing</option></select></label></p><p><label><input type="checkbox" id="ca" style="width:auto"> Air conditioning (+₹2,000)</label></p><p><label>Months of stay: <b id="mv"></b><input type="range" id="cm" min="1" max="12" value="6"></label></p></div><div class="card" id="res" aria-live="polite"></div></div></section><section id="beds"><div class="w"><span class="k">Availability (sample)</span><h2>Pick a bed</h2><div class="tabs" id="floor"></div><div class="beds" id="map"></div><p id="pick" aria-live="polite">Tap a free bed. Grey beds are taken.</p></div></section>`);
const inr=n=>'₹'+n.toLocaleString('en-IN');
function calc(){const r=+$('#cr').value+($('#ca').checked?2000:0),m=+$('#cm').value;$('#mv').textContent=m;$('#res').innerHTML=`<p>Monthly</p><div class="price">${inr(r)}</div><p>First payment (rent and deposit): <b>${inr(r*2)}</b><br>Rent for ${m} month${m>1?'s':''}: <b>${inr(r*m)}</b><br>Refundable deposit: ${inr(r)}<br>Electricity is extra.</p>`}
['#cr','#ca','#cm'].forEach(i=>$(i).oninput=calc);calc();
function floor(n){$('#floor').innerHTML=[1,2,3].map(i=>`<button class="${i==n?'on':''}" onclick="floor(${i})">Floor ${i}</button>`).join('');$('#map').innerHTML=[...Array(12)].map((_,i)=>`<button ${(i+n)%3==0?'disabled':''} onclick="pick(this,'${n}0${i+1>9?'':''}${Math.floor(i/3)+1}, bed ${'ABC'[i%3]}')">${n}0${Math.floor(i/3)+1}-${'ABC'[i%3]}</button>`).join('')}
function pick(b,t){document.querySelectorAll('#map button').forEach(x=>x.classList.remove('on'));b.classList.add('on');$('#pick').innerHTML=`Selected room ${t}. <a class="btn" href="#visit">Ask to see it</a>`;chosen=t}
let chosen='';floor(1);
const send=f.onsubmit;f.onsubmit=e=>{send(e);if(chosen)$('#out textarea').value+=' I am interested in room '+chosen+'.'};
const MENU=[
  ['Sunday','Masala dosa','Chicken or paneer biryani','Curd rice'],
  ['Monday','Idli sambar','Rice, dal, beans curry','Roti, paneer'],
  ['Tuesday','Vegetable upma','Sambar rice','Chapati, egg curry'],
  ['Wednesday','Plain dosa','Rice, rasam, potato','Roti, mixed veg'],
  ['Thursday','Poha','Veg pulao','Roti, chole'],
  ['Friday','Puri','Rice, sambar, cabbage','Fried rice'],
  ['Saturday','Pongal','Lemon rice','Chapati, kurma']
];
function menu(d){
  $('#menuMatrix').innerHTML=`<div class="menu-row menu-header"><b>Day</b><b>Breakfast<br><small>7:30–9:30 am</small></b><b>Lunch<br><small>12:30–2:00 pm</small></b><b>Dinner<br><small>7:30–9:30 pm</small></b></div>`+
    MENU.map((x,i)=>`<div class="menu-row ${i==d?'today':''}"><b>${x[0]}${i==d?'<small>Today</small>':''}</b><span>${x[1]}</span><span>${x[2]}</span><span>${x[3]}</span></div>`).join('');
}
menu(new Date().getDay());
const seen=new IntersectionObserver(a=>a.forEach(x=>{if(x.isIntersecting)x.target.classList.add('in')}),{threshold:.05});document.querySelectorAll('section:not(.hero)').forEach(s=>{s.classList.add('rv');seen.observe(s)});
const spy=new IntersectionObserver(a=>a.forEach(x=>{if(x.isIntersecting)document.querySelectorAll('header a').forEach(l=>l.classList.toggle('on',l.hash=='#'+x.target.id&&!l.classList.contains('btn')))}),{rootMargin:'-40% 0px -55% 0px'});document.querySelectorAll('section[id]').forEach(s=>spy.observe(s));
$('#dining').insertAdjacentHTML('afterend',`<section id="events"><div class="w"><span class="k">Events and festivals (sample plan)</span><h2>Life at Nivas</h2><p id="next"></p><div class="tabs" id="et"></div><div class="g" id="ev"></div></div></section><section id="week"><div class="w"><span class="k">Every week</span><h2>Resident activities</h2><div class="g" id="wk"></div></div></section>`);
const EV=[['2026-12-31','New Year’s Eve dinner','Celebration','Special dinner, music and games'],['2027-01-15','Sankranti','Festival','Rangoli, kite flying and a festive lunch'],['2027-01-26','Republic Day','Celebration','Flag hoisting and breakfast together'],['2027-02-14','Indoor games cup','Sports','Carrom, chess and table tennis'],['2027-03-22','Holi','Festival','Dry colours and sweets on the terrace'],['2027-04-07','Ugadi','Festival','Ugadi pachadi and a traditional meal']],going=new Set();
const today=new Date().toLocaleDateString('en-CA'),upcoming=EV.filter(e=>e[0]>=today),nice=d=>new Date(d+'T00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
if(upcoming[0]){const n=Math.round((new Date(upcoming[0][0])-new Date(today))/864e5);$('#next').innerHTML=`Next up: <b>${upcoming[0][1]}</b>, ${n?`in ${n} day${n>1?'s':''}`:'today'}.`}
let kind='All';function events(k=kind){kind=k;$('#et').innerHTML=['All','Festival','Celebration','Sports'].map(x=>`<button class="${x==k?'on':''}" onclick="events('${x}')">${x}</button>`).join('');$('#ev').innerHTML=upcoming.filter(e=>k=='All'||e[2]==k).map(e=>`<div class="card"><span class="date">${nice(e[0])}</span><h3>${e[1]}</h3><p>${e[3]}</p><button class="btn ${going.has(e[0])?'':'o'}" onclick="join('${e[0]}')">${going.has(e[0])?'✓ Interested':'I’m interested'}</button></div>`).join('')||'<p>No upcoming events in this group.</p>'}
function join(d){going.has(d)?going.delete(d):going.add(d);events()}
events();
cards('#wk',[['Monday','Study circle, 8 pm'],['Wednesday','Yoga on the terrace, 6:30 am'],['Friday','Movie night, 9 pm'],['Sunday','Cricket and special lunch']].map(([a,b])=>`<h3>${a}</h3>${b}`));
document.querySelector('header .btn').insertAdjacentHTML('beforebegin','<a href="#events">Events</a><button class="btn o" id="mode">Light / dark</button>');
$('#mode').onclick=()=>{const r=document.documentElement,now=r.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');r.dataset.theme=now=='dark'?'light':'dark'};
document.body.insertAdjacentHTML('beforeend','<button class="btn" id="top" aria-label="Back to top">↑</button>');$('#top').onclick=()=>scrollTo({top:0});
spy.observe($('#events'));
$('#events').insertAdjacentHTML('beforebegin',`<section id="day"><div class="w"><span class="k">A day at Nivas (sample)</span><h2>From morning to lights out</h2><div class="g" id="dy"></div></div></section>`);
cards('#dy',[['6:30 am','Hot water and morning tea'],['7:30 am','Breakfast is served'],['9:00 am','Housekeeping rounds'],['7:30 pm','Dinner and common room'],['10:30 pm','Gates close']].map(([a,b])=>`<span class="date">${a}</span><h3>${b}</h3>`));
$('#visit').insertAdjacentHTML('beforebegin',`<section id="compare"><div class="w"><h2>Compare rooms</h2><div class="scroll"><table><tr><th>Feature</th><th>Two sharing</th><th>Three sharing</th><th>Four sharing</th></tr><tr><td>Monthly, non-AC</td><td>₹9,500</td><td>₹8,200</td><td>₹7,000</td></tr><tr><td>Washroom</td><td>Attached</td><td>Attached</td><td>Shared on floor</td></tr><tr><td>Storage</td><td>Wardrobe</td><td>Cupboard</td><td>Locker</td></tr><tr><td>Meals and Wi-Fi</td><td>Included</td><td>Included</td><td>Included</td></tr></table></div></div></section>`);
$('#rooms').after($('#compare'));
const link=h=>document.querySelector('header a[href="'+h+'"]:not(.btn)');link('#rules').before(link('#events'));
$('#top').hidden=true;addEventListener('scroll',()=>$('#top').hidden=scrollY<600);

const progress=$('#scrollProgress'),header=$('header');
function updateScrollFx(){
  const max=document.documentElement.scrollHeight-innerHeight;
  progress.style.width=(max>0?Math.min(100,scrollY/max*100):0)+'%';
  header.classList.toggle('scrolled',scrollY>12);
}
addEventListener('scroll',updateScrollFx,{passive:true});updateScrollFx();

const menuToggle=$('#menuToggle'),mainNav=$('#mainNav');
if(menuToggle&&mainNav){
  menuToggle.onclick=()=>{
    const open=mainNav.classList.toggle('open');
    menuToggle.setAttribute('aria-expanded',open?'true':'false');
    menuToggle.textContent=open?'Close':'Menu';
  };
  mainNav.querySelectorAll('a').forEach(a=>a.onclick=()=>{mainNav.classList.remove('open');menuToggle.setAttribute('aria-expanded','false');menuToggle.textContent='Menu'});
  addEventListener('click',e=>{if(!e.target.closest('header')){mainNav.classList.remove('open');menuToggle.setAttribute('aria-expanded','false');menuToggle.textContent='Menu'}});
}

const storyCards=[...document.querySelectorAll('.story-card')],storyDots=$('#storyDots');
let storyIndex=0,storyTimer;
function showStory(index){
  storyIndex=(index+storyCards.length)%storyCards.length;
  storyCards.forEach((card,i)=>card.classList.toggle('active',i===storyIndex));
  storyDots.querySelectorAll('button').forEach((dot,i)=>dot.classList.toggle('on',i===storyIndex));
}
if(storyCards.length){
  storyDots.innerHTML=storyCards.map((_,i)=>`<button class="${i===0?'on':''}" aria-label="Show resident story ${i+1}" onclick="showStory(${i})"></button>`).join('');
  $('#storyPrev').onclick=()=>{showStory(storyIndex-1);restartStories()};
  $('#storyNext').onclick=()=>{showStory(storyIndex+1);restartStories()};
  function restartStories(){clearInterval(storyTimer);storyTimer=setInterval(()=>showStory(storyIndex+1),6500)}
  restartStories();
  $('#storyStage').onmouseenter=()=>clearInterval(storyTimer);
  $('#storyStage').onmouseleave=restartStories;
  showStory(0);
}

const statRoot=$('#stats');
if(statRoot){
  statRoot.querySelectorAll('.price').forEach((el,i)=>{
    const raw=el.textContent.trim();
    const value=Number.parseInt(raw,10);
    if(!Number.isFinite(value))return;
    el.dataset.value=value;
    el.dataset.suffix=raw.slice(raw.indexOf(String(value))+String(value).length);
  });
  const statObserver=new IntersectionObserver(entries=>{
    if(!entries.some(entry=>entry.isIntersecting))return;
    entries.forEach(entry=>entry.target.querySelectorAll('.price').forEach(el=>{
      const target=Number(el.dataset.value);
      if(!target||el.dataset.animated)return;
      el.dataset.animated='true';
      const start=performance.now(),duration=900;
      function tick(now){
        const progress=Math.min(1,(now-start)/duration),ease=1-Math.pow(1-progress,3);
        el.textContent=Math.round(target*ease)+(el.dataset.suffix||'');
        if(progress<1)requestAnimationFrame(tick);
        else el.textContent=target+(el.dataset.suffix||'');
      }
      requestAnimationFrame(tick);
    }));
    statObserver.disconnect();
  },{threshold:.45});
  statObserver.observe(statRoot);
}

if(matchMedia('(pointer:fine)').matches){
  document.querySelectorAll('.card').forEach(card=>{
    card.onpointermove=e=>{
      const rect=card.getBoundingClientRect(); if(!rect)return;
      card.style.setProperty('--glow-x',(e.clientX-rect.left)+'px');
      card.style.setProperty('--glow-y',(e.clientY-rect.top)+'px');
    };
  });
}

if(!document.querySelector('.floating-visit')){
  document.body.insertAdjacentHTML('beforeend','<a class="btn floating-visit" href="#visit" aria-label="Schedule a visit"><span>✦</span>Schedule a visit</a>');
}

const statsSection=$('#stats')?.closest('section');
if(statsSection&&!document.querySelector('#finder')){
  statsSection.insertAdjacentHTML('afterend',`<section id="finder"><div class="w"><div class="finder-heading"><div><span class="k">Interactive room finder</span><h2>Find the right fit</h2></div><span id="finderCount" class="finder-count">Live sample availability</span></div><div class="finder" role="group" aria-label="Room preferences"><label><span>Branch</span><select id="finderBranch"><option value="Gachibowli">Gachibowli - men</option><option value="Madhapur">Madhapur - women</option></select></label><label><span>Sharing</span><select id="finderSharing"><option value="Two">Two sharing</option><option value="Three">Three sharing</option><option value="Four">Four sharing</option></select></label><label><span>Must have</span><select id="finderNeed"><option value="Attached">Attached washroom</option><option value="Quiet">Quiet floor</option><option value="Lower">Lower floor</option></select></label><button class="btn" id="finderSearch">Show matches</button></div><div id="finderResult" class="finder-result" aria-live="polite"></div></div></section>`);
}
function findRoom(){
  const branch=$('#finderBranch')?.value||'Gachibowli',sharing=$('#finderSharing')?.value||'Two',need=$('#finderNeed')?.value||'Attached';
  const bed=sharing==='Two'?2:sharing==='Three'?3:4;
  const rent=sharing==='Two'?9500:sharing==='Three'?8200:7000;
  const available=branch==='Gachibowli'?(bed===2?3:bed===3?5:7):(bed===2?2:bed===3?4:5);
  const result=$('#finderResult');
  if(result){
    result.innerHTML=`<div class="match-card"><div><span class="match-live"><i></i> ${available} beds available</span><h3>${sharing} sharing at ${branch}</h3><p>${need==='Attached'?'Attached washroom':'Preferred floor'} · furnished · meals included</p></div><div class="match-price"><small>From</small><b>₹${rent.toLocaleString('en-IN')}<span>/month</span></b></div><button class="btn" onclick="document.querySelector('#visit').scrollIntoView({behavior:'smooth'})">Choose this room</button></div>`;
  }
  const count=$('#finderCount');if(count)count.textContent=`${available} matching beds`;
}
$('#finderSearch')?.addEventListener('click',findRoom);
['#finderBranch','#finderSharing','#finderNeed'].forEach(id=>$(id)?.addEventListener('change',findRoom));
findRoom();
