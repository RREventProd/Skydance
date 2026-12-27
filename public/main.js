const $=s=>document.querySelector(s);
const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e};
async function request(path,options){const r=await fetch(path,options);const d=await r.json();if(!r.ok)throw Error(d.error||'Something went wrong.');return d}
function empty(node,text){node.replaceChildren(el('p',text,'empty'))}
let galleryMedia=[],posterMedia=[],viewerItems=[],viewerIndex=0,viewerOpener=null,touchStart=null;
const isVideoKey=key=>/\.(mp4|webm)$/i.test(key);
function galleryItem(item){return {key:item.object_key,caption:item.caption||'',alt:item.alt_text||item.caption||(isVideoKey(item.object_key)?'Skydance gallery video':'Skydance gallery photo'),credit:item.credit||'',video:isVideoKey(item.object_key)}}
function posterItem(item){return {key:item.poster_key,caption:item.title,alt:item.poster_alt||'Poster for '+item.title,credit:item.poster_credit||'',video:false}}
function renderViewer(){
 const item=viewerItems[viewerIndex];if(!item)return;
 const dlg=$('#lightbox'),image=dlg.querySelector('img'),player=dlg.querySelector('video'),src='/media/'+item.key;
 player.pause();player.removeAttribute('src');player.load();image.removeAttribute('src');
 image.hidden=item.video;player.hidden=!item.video;
 if(item.video){player.src=src;player.setAttribute('aria-label',item.alt);player.load()}
 else{image.src=src;image.alt=item.alt}
 $('#viewer-caption').textContent=item.caption;$('#viewer-caption').hidden=!item.caption;
 $('#viewer-credit').textContent=item.credit?(item.video?'Video credit: ':'Photo credit: ')+item.credit:'';$('#viewer-credit').hidden=!item.credit;
 $('#viewer-prev').hidden=viewerItems.length<=1;$('#viewer-next').hidden=viewerItems.length<=1;
}
function openMedia(items,index,opener){
 if(index<0||!items[index])return;viewerItems=items;viewerIndex=index;viewerOpener=opener;renderViewer();$('#lightbox').showModal()
}
function stepMedia(delta){if(viewerItems.length>1){viewerIndex=(viewerIndex+delta+viewerItems.length)%viewerItems.length;renderViewer()}}
function mediaTile(item,index){
 const src='/media/'+item.key,b=el('button','',item.video?'gallery-item gallery-video':'gallery-item'),preview=el(item.video?'video':'img');
 b.type='button';b.setAttribute('aria-label',(item.video?'Open video: ':'Open image: ')+item.alt+(item.credit?', credit: '+item.credit:''));
 preview.src=src+(item.video?'#t=0.1':'');
 if(item.video){preview.muted=true;preview.playsInline=true;preview.preload='metadata';preview.setAttribute('aria-hidden','true')}else{preview.alt=item.alt;preview.loading='lazy'}
 b.append(preview);if(item.video)b.append(el('span','Play video','play-label'));if(item.caption)b.append(el('span',item.caption,'media-caption'));if(item.credit)b.append(el('span',(item.video?'Video credit: ':'Photo credit: ')+item.credit,'media-credit'));
 b.onclick=()=>openMedia(galleryMedia,index,b);return b
}
function eventCard(item,past=false){
 const box=el('article','','event'),date=el('div','','date'),dt=new Date(item.date+'T12:00:00');date.append(el('strong',String(dt.getDate()).padStart(2,'0')),el('span',dt.toLocaleDateString('en-GB',{month:'short',year:'numeric'})));const info=el('div','','event-details');info.append(el('h3',item.title),el('p',[item.venue,item.location,past?null:item.time].filter(Boolean).join(' · ')));if(item.notes)info.append(el('p',item.notes));box.append(date);if(item.poster_key){box.classList.add('has-poster');const poster=el('button','','event-poster'),im=el('img');poster.type='button';im.src='/media/'+item.poster_key;im.alt=item.poster_alt||'Poster for '+item.title;im.loading='lazy';poster.setAttribute('aria-label','View poster: '+im.alt+(item.poster_credit?', credit: '+item.poster_credit:''));poster.append(im);if(item.poster_credit)poster.append(el('span','Photo credit: '+item.poster_credit,'media-credit'));poster.onclick=()=>openMedia(posterMedia,posterMedia.findIndex(p=>p.key===item.poster_key),poster);box.append(poster)}box.append(info);if(!past&&item.tickets_url){const a=el('a','Tickets','button');a.href=item.tickets_url;a.target='_blank';a.rel='noopener noreferrer';box.append(a)}
 return box
}
function renderEvents(events,pastEvents){
 posterMedia=[...events,...pastEvents].filter(item=>item.poster_key).map(posterItem);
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
  ga.replaceChildren();if(!d.gallery.length)empty(ga,'Photos and videos coming soon.');galleryMedia=d.gallery.map(galleryItem);galleryMedia.forEach((item,index)=>ga.append(mediaTile(item,index)));contactAvailable=d.contactAvailable===true;copyAvailable=d.copyAvailable===true;updateCopy();prepareVerification(d.turnstileSiteKey);const headerVideo=matchMedia('(max-width: 800px)').matches?(d.mobileVideo||d.video):(d.video||d.mobileVideo);if(headerVideo){const v=$('#hero-video');applyHeaderCrop(v,d.videoCrop);v.src='/media/'+headerVideo;v.addEventListener('loadeddata',()=>v.closest('.hero').classList.add('has-video'),{once:true});v.defaultMuted=true;v.muted=true;v.addEventListener('volumechange',()=>{if(!v.muted)v.muted=true});v.hidden=false;if(matchMedia('(prefers-reduced-motion: reduce)').matches){v.autoplay=false;v.pause()}else v.play().catch(()=>{})}}catch(e){empty(past,'Past events are temporarily unavailable. Please check back later.');$('#past-events-more').hidden=true;empty(ev,'Events are temporarily unavailable. Please check back later.');empty(ga,'Gallery is temporarily unavailable. Please check back later.')}}
$('#viewer-close').onclick=()=>$('#lightbox').close();
$('#viewer-prev').onclick=()=>stepMedia(-1);
$('#viewer-next').onclick=()=>stepMedia(1);
$('#lightbox').addEventListener('keydown',event=>{
 if(event.target.tagName==='VIDEO')return;
 if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();stepMedia(event.key==='ArrowLeft'?-1:1)}
});
const viewerStage=$('.viewer-stage');
viewerStage.addEventListener('touchstart',event=>{
 if(event.target.tagName==='VIDEO'||event.target.closest('button')||event.touches.length!==1){touchStart=null;return}
 const t=event.touches[0];touchStart={x:t.clientX,y:t.clientY}
},{passive:true});
viewerStage.addEventListener('touchend',event=>{
 if(!touchStart)return;const t=event.changedTouches[0];if(t){const dx=t.clientX-touchStart.x,dy=t.clientY-touchStart.y;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.3)stepMedia(dx<0?1:-1)}touchStart=null
},{passive:true});
viewerStage.addEventListener('touchcancel',()=>{touchStart=null},{passive:true});
$('#lightbox').addEventListener('close',()=>{const v=$('#lightbox video'),im=$('#lightbox img');v.pause();v.removeAttribute('src');v.load();im.removeAttribute('src');touchStart=null;if(viewerOpener?.isConnected)viewerOpener.focus();viewerOpener=null});

let contactAvailable=false,copyAvailable=false,verificationToken='',verificationWidget=null,verificationState='loading';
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
function updateCopy(){const c=contactForm.elements.copy,hasMessage=contactForm.elements.message.value.trim().length>0;c.disabled=!copyAvailable||!hasMessage;if(c.disabled)c.checked=false;const note=$('#copy-note');note.hidden=copyAvailable&&hasMessage;note.textContent=copyAvailable?'Enter a message to request an email copy.':'Email copies are not available yet.';contactForm.querySelector('button[type=submit]').textContent=!hasMessage&&contactForm.elements.consent.checked?'Join mailing list':'Submit'}
contactForm.elements.message.addEventListener('input',updateCopy);contactForm.elements.consent.addEventListener('change',updateCopy);updateCopy();
function hasContactAction(form){
 if(form.elements.message.value.trim()||form.elements.consent.checked)return true;
 const status=$('#form-status');
 status.className='status error';
 status.textContent='Please enter a message or tick the mailing list checkbox.';
 form.elements.message.focus();
 return false
}
contactForm.querySelector('button[type=submit]').addEventListener('click',event=>{if(!hasContactAction(contactForm))event.preventDefault()});
$('#year').textContent=new Date().getFullYear();load();
$('#contact-form').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button'),s=$('#form-status'),data=Object.fromEntries(new FormData(f));data.consent=f.elements.consent.checked;data.message=(data.message||'').trim();data.copy=Boolean(data.message)&&f.elements.copy.checked;s.className='status';if(!hasContactAction(f))return;if(data.message&&!contactAvailable){s.classList.add('error');s.textContent='Contact email is not available yet. Please try again later.';return}if(!verificationToken){s.classList.add('error');s.textContent=verificationState==='unavailable'?'Contact verification is unavailable. Please try again later.':'Please complete the security check before submitting.';return}data.turnstile_token=verificationToken;b.disabled=true;try{const result=await request('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});s.textContent=result.message;f.reset();updateCopy()}catch(err){s.classList.add('error');s.textContent=err.message}finally{b.disabled=false;verificationToken='';verificationState='loading';try{if(verificationWidget!==null)window.turnstile.reset(verificationWidget)}catch{verificationState='unavailable'}}});
