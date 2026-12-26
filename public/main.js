const $=s=>document.querySelector(s);
const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e};
async function request(path,options){const r=await fetch(path,options);const d=await r.json();if(!r.ok)throw Error(d.error||'Something went wrong.');return d}
function empty(node,text){node.replaceChildren(el('p',text,'empty'))}
function showMedia(src,caption,video=false){
 const dlg=$('#lightbox'),image=dlg.querySelector('img'),player=dlg.querySelector('video');
 player.pause();player.removeAttribute('src');player.load();image.removeAttribute('src');
 image.hidden=video;player.hidden=!video;
 if(video){player.src=src;player.setAttribute('aria-label',caption||'Skydance gallery video');player.load()}
 else{image.src=src;image.alt=caption||'Skydance image'}
 dlg.querySelector('p').textContent=caption||'';dlg.showModal()
}
function mediaTile(key,caption){
 const isVideo=/\.(mp4|webm)$/i.test(key),src='/media/'+key,b=el('button','',isVideo?'gallery-item gallery-video':'gallery-item'),preview=el(isVideo?'video':'img');
 b.type='button';b.setAttribute('aria-label',(isVideo?'Open video: ':'Open image: ')+(caption||'Skydance gallery'));
 preview.src=src+(isVideo?'#t=0.1':'');
 if(isVideo){preview.muted=true;preview.playsInline=true;preview.preload='metadata'}else{preview.alt=caption||'Skydance gallery image';preview.loading='lazy'}
 b.append(preview);if(isVideo)b.append(el('span','Play video','play-label'));if(caption)b.append(el('span',caption,'media-caption'));b.onclick=()=>showMedia(src,caption,isVideo);return b
}
function eventCard(item,past=false){
 const box=el('article','','event'),date=el('div','','date'),dt=new Date(item.date+'T12:00:00');date.append(el('strong',String(dt.getDate()).padStart(2,'0')),el('span',dt.toLocaleDateString('en-GB',{month:'short',year:'numeric'})));const info=el('div','','event-details');info.append(el('h3',item.title),el('p',[item.venue,item.location,past?null:item.time].filter(Boolean).join(' · ')));if(item.notes)info.append(el('p',item.notes));box.append(date);if(item.poster_key){box.classList.add('has-poster');const poster=el('button','','event-poster'),im=el('img');poster.type='button';im.src='/media/'+item.poster_key;im.alt='Poster for '+item.title;im.loading='lazy';poster.setAttribute('aria-label','View poster for '+item.title);poster.append(im);poster.onclick=()=>showMedia(im.src,item.title);box.append(poster)}box.append(info);if(!past&&item.tickets_url){const a=el('a','Tickets','button');a.href=item.tickets_url;a.target='_blank';a.rel='noopener noreferrer';box.append(a)}
 return box
}
function renderEvents(events,pastEvents){
 const upcoming=$('#events-list'),recent=$('#past-events-list'),older=$('#older-events-list'),archive=$('#past-events-more');
 upcoming.replaceChildren(...events.map(item=>eventCard(item)));
 if(!events.length)empty(upcoming,'No upcoming events are currently listed.');
 recent.replaceChildren(...pastEvents.slice(0,2).map(item=>eventCard(item,true)));
 if(!pastEvents.length)empty(recent,'No past events are currently listed.');
 older.replaceChildren();
 archive.hidden=pastEvents.length<=2;
 archive.open=false;
 // Build the remaining archive only when expanded.
 archive.ontoggle=()=>{
  if(archive.open&&!older.childElementCount)older.replaceChildren(...pastEvents.slice(2).map(item=>eventCard(item,true)))
 };
}
const defaultLogoEffect={mode:'shadow',target:'both',color:'#000000',blur:8,opacity:40};
function applyLogoEffect(logo,setting){
 const v={...defaultLogoEffect,...setting};
 if(!['none','shadow','glow'].includes(v.mode)||!['wordmark','tagline','both'].includes(v.target)||typeof v.color!=='string'||!/^#[0-9a-f]{6}$/i.test(v.color)||!Number.isFinite(v.blur)||!Number.isFinite(v.opacity))return;
 const rgb=[1,3,5].map(i=>parseInt(v.color.slice(i,i+2),16));
 const alpha=Math.max(0,Math.min(100,v.opacity))/100,blur=Math.max(0,Math.min(40,v.blur))/8.2;
 const filter=v.mode==='none'?'none':'drop-shadow(0 '+(v.mode==='shadow'?'0.243902cqw':'0')+' '+blur+'cqw rgba('+rgb.join(',')+','+alpha+'))';
 for(const part of ['wordmark','tagline'])logo.querySelector('.hero-logo-'+part).style.filter=(v.target==='both'||v.target===part)?filter:'none';
}
function applyHeaderCrop(video,crop){
 const x=Number.isFinite(crop?.x)?Math.max(0,Math.min(100,crop.x)):50,y=Number.isFinite(crop?.y)?Math.max(0,Math.min(100,crop.y)):50,zoom=Number.isFinite(crop?.zoom)?Math.max(100,Math.min(180,crop.zoom)):100;
 const position=x+'% '+y+'%';
 video.style.objectPosition=position;video.style.transformOrigin=position;video.style.transform='scale('+zoom/100+')';
}
async function load(){
 const ev=$('#events-list'),past=$('#past-events-list'),ga=$('#gallery-list');
 try{
  const d=await request('/api/content');
  renderEvents(d.events,d.pastEvents||[]);
  applyLogoEffect($('.hero-logo'),d.logoEffect);
  ga.replaceChildren();if(!d.gallery.length)empty(ga,'Photos and videos coming soon.');for(const media of d.gallery)ga.append(mediaTile(media.object_key,media.caption));copyAvailable=d.copyAvailable===true;updateCopy();prepareVerification(d.turnstileSiteKey);const headerVideo=matchMedia('(max-width: 800px)').matches?(d.mobileVideo||d.video):(d.video||d.mobileVideo);if(headerVideo){const v=$('#hero-video');applyHeaderCrop(v,d.videoCrop);v.src='/media/'+headerVideo;v.addEventListener('loadeddata',()=>v.closest('.hero').classList.add('has-video'),{once:true});v.defaultMuted=true;v.muted=true;v.addEventListener('volumechange',()=>{if(!v.muted)v.muted=true});v.hidden=false;if(matchMedia('(prefers-reduced-motion: reduce)').matches){v.autoplay=false;v.pause()}else v.play().catch(()=>{})}}catch(e){empty(past,'Past events are temporarily unavailable. Please check back later.');$('#past-events-more').hidden=true;empty(ev,'Events are temporarily unavailable. Please check back later.');empty(ga,'Gallery is temporarily unavailable. Please check back later.')}}
$('#lightbox button').onclick=()=>$('#lightbox').close();
$('#lightbox').addEventListener('close',()=>{const v=$('#lightbox video');v.pause();v.removeAttribute('src');v.load()});
let copyAvailable=false,verificationToken='',verificationWidget=null,verificationState='loading';
function prepareVerification(sitekey){
 const container=$('#contact-verification');
 if(!sitekey){verificationState='unavailable';return}
 container.hidden=false;
 window.skydanceTurnstileReady=()=>{
  try{
   verificationWidget=window.turnstile.render(container,{sitekey,action:'contact',theme:'dark',size:'flexible',callback:token=>{verificationToken=token;verificationState='ready'},'expired-callback':()=>{verificationToken='';verificationState='loading'},'error-callback':()=>{verificationToken='';verificationState='unavailable'},'timeout-callback':()=>{verificationToken='';verificationState='loading'}});
  }catch{verificationState='unavailable'}
 };
 const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?onload=skydanceTurnstileReady&render=explicit';script.async=true;script.onerror=()=>{verificationState='unavailable'};document.head.append(script);
}
const contactForm=$('#contact-form');
function updateCopy(){const c=contactForm.elements.copy,hasMessage=contactForm.elements.message.value.trim().length>0;c.disabled=!copyAvailable||!hasMessage;if(c.disabled)c.checked=false;const note=$('#copy-note');note.hidden=copyAvailable&&hasMessage;note.textContent=copyAvailable?'Enter a message to request an email copy.':'Email copies are not available yet.'}
contactForm.elements.message.addEventListener('input',updateCopy);updateCopy();
$('#year').textContent=new Date().getFullYear();load();
$('#contact-form').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button'),s=$('#form-status'),data=Object.fromEntries(new FormData(f));data.consent=f.elements.consent.checked;data.copy=f.elements.copy.checked;s.className='status';if(!verificationToken){s.classList.add('error');s.textContent=verificationState==='unavailable'?'Contact verification is unavailable. Please try again later.':'Please complete the security check before submitting.';return}data.turnstile_token=verificationToken;b.disabled=true;try{const result=await request('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});s.textContent=result.message;f.reset();updateCopy()}catch(err){s.classList.add('error');s.textContent=err.message}finally{b.disabled=false;verificationToken='';verificationState='loading';try{if(verificationWidget!==null)window.turnstile.reset(verificationWidget)}catch{verificationState='unavailable'}}});
