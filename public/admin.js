const $=s=>document.querySelector(s), status=$('#admin-status');
let data={};function msg(t,error=false){status.textContent=t;status.classList.toggle('error',error)}
const e=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
async function api(path='',method='GET',body){const opt={method};if(body instanceof FormData)opt.body=body;else if(body){opt.headers={'Content-Type':'application/json'};opt.body=JSON.stringify(body)}const r=await fetch('/admin/api/'+path,opt);const d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');return d}
function btn(label,fn,danger=false){const b=e('button',label,'subbutton'+(danger?' danger':''));b.type='button';b.onclick=fn;return b}
function record(target,title,detail,actions=[],image){const row=e('div','','record'),body=e('div');body.append(e('strong',title),e('p',detail));if(image){const isVideo=/\.(mp4|webm)$/i.test(image),im=e(isVideo?'video':'img');im.src=image;if(isVideo){im.muted=true;im.playsInline=true;im.preload='metadata'}else im.alt='';row.append(im)}row.append(body);const act=e('div','','actions');act.append(...actions);row.append(act);target.append(row)}
async function run(fn,success){try{await fn();await load();msg(success)}catch(err){msg(err.message,true)}}
function remove(path,id){if(confirm('Remove this item?'))run(()=>api(path,'DELETE',{id}),'Removed.')}
function render(){for(const id of ['events-records','gallery-records','subscriber-records','message-records','video-record'])$('#'+id).replaceChildren();for(const item of data.events)record($('#events-records'),item.title,[item.date,item.venue,item.location,item.time].filter(Boolean).join(' · '),[btn('Edit',()=>{const f=$('#event-form');for(const k of ['id','title','date','venue','location','time','tickets_url','notes'])f.elements[k].value=item[k];f.elements.poster.value='';$('#cancel-event').hidden=false;showPoster(item.poster_key);f.scrollIntoView({behavior:'smooth'})}),btn('Delete',()=>remove('events',item.id),true)],item.poster_key?'/media/'+item.poster_key:null);for(const item of data.gallery)record($('#gallery-records'),item.caption||(/\.(mp4|webm)$/i.test(item.object_key)?'Untitled video':'Untitled photo'),item.created_at,[btn('Edit caption',()=>{const v=prompt('Caption / description',item.caption);if(v!==null)run(()=>api('gallery','PUT',{id:item.id,caption:v}),'Caption updated.')}),btn('Delete',()=>remove('gallery',item.id),true)],'/media/'+item.object_key);for(const item of data.subscribers)record($('#subscriber-records'),item.name,item.email+' · '+item.subscribed_at,[btn('Edit name',()=>{const name=prompt('Subscriber name',item.name);if(name)run(()=>api('subscribers','PUT',{email:item.email,name}),'Subscriber updated.')}),btn('Remove',()=>remove('subscribers',item.email),true)]);for(const item of data.messages){const reply=e('a','Reply','subbutton');reply.href='mailto:'+item.email;record($('#message-records'),item.name+' · '+item.email,item.received_at+'\n'+item.message,[reply,btn('Delete',()=>remove('messages',item.id),true)])}if(data.video)record($('#video-record'),'Current header video',data.video,[btn('Remove video',()=>remove('video','hero'),true)]);else $('#video-record').append(e('p','No video uploaded yet.','fine'));for(const [id,key] of [['events-records','events'],['gallery-records','gallery'],['subscriber-records','subscribers'],['message-records','messages']])if(!data[key].length)$('#'+id).append(e('p','Nothing here yet.','fine'))}
async function load(){data=await api('overview');render();renderCrop()}
const cropForm=$('#crop-form'),cropPreview=$('#crop-preview-video'),cropStatus=$('#crop-status');
const defaultCrop={x:50,y:50,zoom:100};
const defaultLogoEffect={mode:'shadow',target:'both',color:'#000000',blur:8,opacity:40};
function applyLogoEffect(logo,setting){
 const v={...defaultLogoEffect,...setting};
 if(!['none','shadow','glow'].includes(v.mode)||!['wordmark','tagline','both'].includes(v.target)||typeof v.color!=='string'||!/^#[0-9a-f]{6}$/i.test(v.color)||!Number.isFinite(v.blur)||!Number.isFinite(v.opacity))return;
 const rgb=[1,3,5].map(i=>parseInt(v.color.slice(i,i+2),16));
 const alpha=Math.max(0,Math.min(100,v.opacity))/100,blur=Math.max(0,Math.min(40,v.blur))/8.2;
 const filter=v.mode==='none'?'none':'drop-shadow(0 '+(v.mode==='shadow'?'0.243902cqw':'0')+' '+blur+'cqw rgba('+rgb.join(',')+','+alpha+'))';
 for(const part of ['wordmark','tagline'])logo.querySelector('.hero-logo-'+part).style.filter=(v.target==='both'||v.target===part)?filter:'none';
}

const effectForm=$('#logo-effect-form'),effectStatus=$('#logo-effect-status'),previewLogo=$('#crop-preview-logo');
function readEffect(){return {mode:effectForm.elements.mode.value,target:effectForm.elements.target.value,color:effectForm.elements.color.value,blur:Number(effectForm.elements.blur.value),opacity:Number(effectForm.elements.opacity.value)}}
function previewEffect(){const v=readEffect();applyLogoEffect(previewLogo,v);$('#logo-blur-value').textContent=v.blur;$('#logo-opacity-value').textContent=v.opacity+'%'}
function effectMessage(text,error=false){effectStatus.textContent=text;effectStatus.classList.toggle('error',error)}
function writeEffect(value){const v={...defaultLogoEffect,...value};for(const k of Object.keys(defaultLogoEffect))effectForm.elements[k].value=v[k];previewEffect()}
effectForm.addEventListener('input',()=>{previewEffect();effectMessage('Unsaved logo effect changes.')});
$('#logo-effect-reset').onclick=()=>{writeEffect(defaultLogoEffect);effectMessage('Effect reset. Save to apply it to the website.')};
effectForm.onsubmit=async ev=>{
 ev.preventDefault();const button=effectForm.querySelector('button.button');button.disabled=true;
 try{const effect=readEffect();await api('logo-effect','PUT',effect);data.logoEffect=effect;effectMessage('Logo effect saved.');msg('Hero logo effect saved.')}
 catch(err){effectMessage(err.message,true)}
 finally{button.disabled=false}
};

let previewKey=null,previewShouldPlay=!matchMedia('(prefers-reduced-motion: reduce)').matches;
function readCrop(){return Object.fromEntries(['x','y','zoom'].map(k=>[k,Number(cropForm.elements[k].value)]))}
function cropMessage(text,error=false){cropStatus.textContent=text;cropStatus.classList.toggle('error',error)}
function applyCrop(){
 const {x,y,zoom}=readCrop(),position=x+'% '+y+'%';
 cropPreview.style.objectPosition=position;cropPreview.style.transformOrigin=position;cropPreview.style.transform='scale('+zoom/100+')';
 for(const [k,value] of Object.entries({x,y,zoom}))$('#crop-'+k+'-value').textContent=value+'%';
}
function writeCrop(crop){for(const k of ['x','y','zoom'])cropForm.elements[k].value=(crop||defaultCrop)[k]??defaultCrop[k];applyCrop()}
function updatePreview(){
 const active=!!data.video&&!$('#video').hidden;
 if(!active){cropPreview.pause();return}
 if(previewKey!==data.video){
  previewKey=data.video;cropPreview.src='/media/'+data.video;cropPreview.defaultMuted=true;cropPreview.muted=true
 }
 if(previewShouldPlay)cropPreview.play().catch(()=>{});
 else cropPreview.pause()
}
function renderCrop(){
 $('#header-crop').hidden=false;
 cropForm.hidden=!data.video;
 cropPreview.hidden=!data.video;
 $('#crop-preview-play').hidden=!data.video;
 $('#crop-preview').classList.toggle('has-video',!!data.video);
 writeEffect(data.logoEffect);effectMessage('');
 if(!data.video){cropPreview.pause();cropPreview.removeAttribute('src');cropPreview.load();previewKey=null;return}
 writeCrop(data.videoCrop);cropMessage('');updatePreview()
}
cropPreview.addEventListener('play',()=>{$('#crop-preview-play').textContent='Pause preview'});
cropPreview.addEventListener('pause',()=>{$('#crop-preview-play').textContent='Play preview'});
cropPreview.addEventListener('error',()=>{if(data.video&&cropPreview.getAttribute('src'))cropMessage('The video preview could not be loaded.',true)});
cropPreview.addEventListener('volumechange',()=>{if(!cropPreview.muted)cropPreview.muted=true});
$('#crop-preview-play').textContent=previewShouldPlay?'Pause preview':'Play preview';
$('#crop-preview-play').onclick=()=>{previewShouldPlay=cropPreview.paused;updatePreview()};
$('#crop-viewport').onchange=ev=>{$('#crop-preview').classList.toggle('mobile-preview',ev.currentTarget.value==='mobile')};
cropForm.addEventListener('input',()=>{applyCrop();cropMessage('Unsaved crop changes.')});
$('#crop-reset').onclick=()=>{writeCrop(defaultCrop);cropMessage('Crop reset. Save to apply it to the website.')};
cropForm.onsubmit=async ev=>{
 ev.preventDefault();const button=cropForm.querySelector('button.button');button.disabled=true;
 try{const crop=readCrop();await api('video-crop','PUT',crop);data.videoCrop=crop;cropMessage('Crop saved. The website will use this crop.');msg('Header crop saved.')}
 catch(err){cropMessage(err.message,true)}
 finally{button.disabled=false}
};

const privacyForm=$('#privacy-form'),privacyStatus=$('#privacy-status'),privacyButton=privacyForm.querySelector('button.button');
let privacyLoaded=false;
function privacyMessage(text,error=false){privacyStatus.textContent=text;privacyStatus.classList.toggle('error',error)}
async function loadPrivacy(){
 if(privacyLoaded)return;
 privacyMessage('Loading privacy policy…');privacyButton.disabled=true;
 try{const p=await api('privacy');privacyForm.elements.title.value=p.title;privacyForm.elements.body.value=p.body;privacyLoaded=true;privacyButton.disabled=false;privacyMessage('')}
 catch(err){privacyMessage(err.message,true)}
}
privacyForm.addEventListener('input',()=>{if(privacyLoaded)privacyMessage('Unsaved changes.')});
privacyForm.onsubmit=async ev=>{
 ev.preventDefault();if(!privacyLoaded)return;
 privacyButton.disabled=true;
 try{await api('privacy','PUT',{title:privacyForm.elements.title.value,body:privacyForm.elements.body.value});privacyMessage('Privacy policy saved and published.');msg('Privacy policy updated.')}
 catch(err){privacyMessage(err.message,true)}
 finally{privacyButton.disabled=false}
};
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(n=>{n.classList.toggle('active',n===b);$('#'+n.dataset.tab).hidden=n!==b});updatePreview();if(b.dataset.tab==='privacy-policy')loadPrivacy()});
function showPoster(key){const p=$('#event-poster-preview');p.hidden=!key;if(key)p.querySelector('img').src='/media/'+key;else p.querySelector('img').removeAttribute('src')}
function resetEvent(){$('#event-form').reset();$('#event-form').elements.id.value='';$('#cancel-event').hidden=true;showPoster(null)}
$('#cancel-event').onclick=resetEvent;
$('#remove-event-poster').onclick=async()=>{const eventId=Number($('#event-form').elements.id.value);if(!eventId||!confirm('Remove the poster from this event?'))return;try{await api('event-poster','DELETE',{id:eventId});showPoster(null);await load();msg('Poster removed.')}catch(err){msg(err.message,true)}};
$('#event-form').onsubmit=async ev=>{
 ev.preventDefault();const f=ev.currentTarget,button=f.querySelector('button.button'),info=Object.fromEntries(new FormData(f)),poster=f.elements.poster.files[0];delete info.poster;
 if(info.id)info.id=Number(info.id);
 if(poster&&(poster.size>8*1024*1024||!['image/jpeg','image/png','image/webp','image/gif'].includes(poster.type))){msg('Choose a JPG, PNG, WebP or GIF poster up to 8 MB.',true);return}
 button.disabled=true;let saved=false;
 try{
  const result=await api('events',info.id?'PUT':'POST',info);const eventId=Number(result.id||info.id);saved=true;
  f.elements.id.value=eventId;$('#cancel-event').hidden=false;
  if(poster){const fd=new FormData();fd.append('id',String(eventId));fd.append('file',poster);await api('event-poster','POST',fd)}
  resetEvent();await load();msg('Event saved.');
 }catch(err){if(saved){try{await load()}catch{}msg('Event saved, but the poster could not be uploaded. '+err.message,true)}else msg(err.message,true)}
 finally{button.disabled=false}
};
for(const [form,path,success] of [['gallery-form','gallery','Media uploaded.'],['subscriber-form','subscribers','Subscriber added.']])$('#'+form).onsubmit=ev=>{ev.preventDefault();const f=ev.currentTarget,fd=new FormData(f);run(async()=>{const b=f.querySelector('button');b.disabled=true;try{await api(path,'POST',path==='subscribers'?{...Object.fromEntries(fd),consent:f.consent.checked}:fd);f.reset()}finally{b.disabled=false}},success)};
$('#video-form').onsubmit=async ev=>{
 ev.preventDefault();const form=ev.currentTarget,file=form.elements.file.files[0],button=form.querySelector('button'),status=$('#video-upload-status');
 const report=(text,error=false)=>{status.textContent=text;status.classList.toggle('error',error)};
 if(!file||!['video/mp4','video/webm'].includes(file.type)){report('Choose an MP4 or WebM video.',true);return}
 if(file.size>90_000_000){report('Header videos must be 90 MB or smaller.',true);return}
 button.disabled=true;report('Uploading video… Keep this page open.');
 try{
  const r=await fetch('/admin/api/video',{method:'POST',headers:{'Content-Type':file.type},body:file});
  let d;try{d=await r.json()}catch{}
  if(!r.ok)throw Error(d?.error||(r.status===413?'The upload exceeds the server limit.':'Upload failed. Please try again.'));
  form.reset();await load();report('Header video uploaded.');msg('Header video uploaded.')
 }catch(err){report(err.message,true)}
 finally{button.disabled=false}
};
load().then(()=>msg('Ready to manage your website.')).catch(err=>msg(err.message,true));
