const $=s=>document.querySelector(s), status=$('#admin-status');
let data={};function msg(t,error=false){status.textContent=t;status.classList.toggle('error',error)}
const e=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
async function api(path='',method='GET',body){const opt={method};if(body instanceof FormData)opt.body=body;else if(body){opt.headers={'Content-Type':'application/json'};opt.body=JSON.stringify(body)}const r=await fetch('/admin/api/'+path,opt);const d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');return d}
function btn(label,fn,danger=false){const b=e('button',label,'subbutton'+(danger?' danger':''));b.type='button';b.onclick=fn;return b}
function record(target,title,detail,actions=[],image){const row=e('div','','record'),body=e('div');body.append(e('strong',title),e('p',detail));if(image){const isVideo=/\.(mp4|webm)$/i.test(image),im=e(isVideo?'video':'img');im.src=image;if(isVideo){im.muted=true;im.playsInline=true;im.preload='metadata'}else im.alt='';row.append(im)}row.append(body);const act=e('div','','actions');act.append(...actions);row.append(act);target.append(row);return row}
async function run(fn,success){try{await fn();await load();msg(success)}catch(err){msg(err.message,true)}}
function remove(path,id){if(confirm('Remove this item?'))run(()=>api(path,'DELETE',{id}),'Removed.')}
function render(){for(const id of ['events-records','gallery-records','subscriber-records','video-record'])$('#'+id).replaceChildren();for(const item of data.events)record($('#events-records'),item.title,[item.date,item.venue,item.location,item.time].filter(Boolean).join(' · '),[btn('Edit',()=>{const f=$('#event-form');for(const k of ['id','title','date','venue','location','time','tickets_url','notes'])f.elements[k].value=item[k];f.elements.poster.value='';f.elements.poster_alt.value=item.poster_alt||'';f.elements.poster_credit.value=item.poster_credit||'';$('#cancel-event').hidden=false;showPoster(item.poster_key);f.scrollIntoView({behavior:'smooth'})}),btn('Delete',()=>remove('events',item.id),true)],item.poster_key?'/media/'+item.poster_key:null);for(const item of data.gallery)galleryRecord(item);$('#resend-contacts-status').textContent=data.resendContactsConfigured?'Resend Contacts key configured.':'Resend Contacts key is not configured. Sign-ups are saved locally.';for(const item of data.subscribers)record($('#subscriber-records'),item.name||item.email,item.email+' · '+item.subscribed_at,[btn('Sync to Resend',()=>run(()=>api('subscribers-sync','POST',{email:item.email}),'Resend contact checked; existing unsubscribe preferences kept.')),btn('Edit name',()=>{const name=prompt('Subscriber name',item.name);if(name)run(()=>api('subscribers','PUT',{email:item.email,name}),'Subscriber updated.')}),btn('Remove',()=>{if(confirm('Remove this subscriber and unsubscribe them in Resend?'))run(()=>api('subscribers','DELETE',{id:item.email}),'Subscriber removed and unsubscribed.')},true)]);if(data.video)record($('#video-record'),'Main header video',data.video,[btn('Remove video',()=>remove('video','hero'),true)]);else $('#video-record').append(e('p','No main video uploaded.','fine'));if(data.mobileVideo)record($('#video-record'),'Mobile header video',data.mobileVideo,[btn('Remove mobile video',()=>remove('video-mobile','hero'),true)]);else $('#video-record').append(e('p','No separate mobile video; the main video is used.','fine'));for(const [id,key] of [['events-records','events'],['gallery-records','gallery'],['subscriber-records','subscribers']])if(!data[key].length)$('#'+id).append(e('p','Nothing here yet.','fine'))}

const galleryList=$('#gallery-records'),galleryOrderStatus=$('#gallery-order-status');
let galleryDrag=null,orderSaving=false,scrollFrame=0;
function galleryRecord(item){
 const row=record($('#gallery-records'),item.caption||(/\.(mp4|webm)$/i.test(item.object_key)?'Untitled video':'Untitled photo'),[item.created_at,item.credit?'Credit: '+item.credit:'',item.alt_text?'Alt text: '+item.alt_text:''].filter(Boolean).join('\n'),[btn('Edit details',()=>editGallery(item)),btn('Delete',()=>remove('gallery',item.id),true)],'/media/'+item.object_key);
 row.classList.add('gallery-sort-row');row.dataset.galleryId=String(item.id);
 const grip=e('button','','gallery-drag-handle');grip.type='button';
 grip.setAttribute('aria-label','Reorder '+(item.caption||(/\.(mp4|webm)$/i.test(item.object_key)?'video':'photo')));
 grip.setAttribute('aria-describedby','gallery-order-hint');
 for(let i=0;i<3;i++){const line=e('span');line.setAttribute('aria-hidden','true');grip.append(line)}
 row.prepend(grip)
}
function galleryRows(){return [...galleryList.querySelectorAll(':scope > .gallery-sort-row')]}
function orderedIds(){return galleryRows().map(row=>Number(row.dataset.galleryId))}
function orderMessage(text,error=false){galleryOrderStatus.textContent=text;galleryOrderStatus.classList.toggle('error',error)}
function restoreGalleryOrder(ids){const rows=new Map(galleryRows().map(row=>[Number(row.dataset.galleryId),row]));for(const id of ids){const row=rows.get(id);if(row)galleryList.append(row)}}
function shiftGalleryRow(row,before){
 if(row===before||row.nextElementSibling===before)return;
 const others=galleryRows().filter(n=>n!==row),positions=new Map(others.map(n=>[n,n.offsetTop]));
 galleryList.insertBefore(row,before);
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)for(const n of others){
  const delta=positions.get(n)-n.offsetTop;
  if(delta&&typeof n.animate==='function'){n.getAnimations().forEach(a=>a.cancel());n.animate([{transform:'translateY('+delta+'px)'},{transform:'translateY(0)'}],{duration:150,easing:'ease-out'})}
 }
}
async function saveGalleryOrder(previous){
 const ids=orderedIds();if(ids.every((id,i)=>id===previous[i])&&ids.length===previous.length)return;
 orderSaving=true;galleryList.setAttribute('aria-busy','true');orderMessage('Saving gallery order…');
 try{
  await api('gallery-order','PUT',{ids});const items=new Map(data.gallery.map(item=>[item.id,item]));data.gallery=ids.map(id=>items.get(id));orderMessage('Gallery order saved.')
 }catch(err){restoreGalleryOrder(previous);orderMessage(err.message,true)}
 finally{orderSaving=false;galleryList.removeAttribute('aria-busy')}
}
function moveGalleryDrag(clientY){
 const drag=galleryDrag;if(!drag)return;drag.y=clientY;
 const center=clientY+drag.centerOffset,top=galleryList.getBoundingClientRect().top;
 const before=galleryRows().find(row=>row!==drag.row&&center<top+row.offsetTop+row.offsetHeight/2)||null;
 shiftGalleryRow(drag.row,before)
}
function autoScrollGallery(){
 if(!galleryDrag)return;const y=galleryDrag.y,margin=65,dy=y<margin?-Math.ceil((margin-y)/5):y>innerHeight-margin?Math.ceil((y-innerHeight+margin)/5):0;
 if(dy){window.scrollBy(0,dy);moveGalleryDrag(y)}
 scrollFrame=requestAnimationFrame(autoScrollGallery)
}
function endGalleryDrag(commit){
 const drag=galleryDrag;if(!drag)return;galleryDrag=null;cancelAnimationFrame(scrollFrame);
 drag.row.classList.remove('gallery-sort-active');galleryList.classList.remove('gallery-sorting');
 if(galleryList.hasPointerCapture(drag.pointer))galleryList.releasePointerCapture(drag.pointer);
 if(commit)saveGalleryOrder(drag.previous);else restoreGalleryOrder(drag.previous)
}
galleryList.addEventListener('pointerdown',event=>{
 const handle=event.target.closest('.gallery-drag-handle');
 if(!handle||orderSaving||galleryDrag||event.button!==0)return;
 const row=handle.closest('.gallery-sort-row'),rect=row.getBoundingClientRect();
 event.preventDefault();handle.focus({preventScroll:true});
 galleryDrag={row,pointer:event.pointerId,previous:orderedIds(),centerOffset:rect.top+rect.height/2-event.clientY,y:event.clientY};
 row.classList.add('gallery-sort-active');galleryList.classList.add('gallery-sorting');
 galleryList.setPointerCapture(event.pointerId);scrollFrame=requestAnimationFrame(autoScrollGallery)
});
galleryList.addEventListener('pointermove',event=>{if(galleryDrag&&event.pointerId===galleryDrag.pointer){event.preventDefault();moveGalleryDrag(event.clientY)}});
galleryList.addEventListener('pointerup',event=>{if(galleryDrag&&event.pointerId===galleryDrag.pointer)endGalleryDrag(true)});
galleryList.addEventListener('pointercancel',event=>{if(galleryDrag&&event.pointerId===galleryDrag.pointer)endGalleryDrag(false)});
galleryList.addEventListener('lostpointercapture',()=>{if(galleryDrag)endGalleryDrag(false)});
galleryList.addEventListener('keydown',event=>{
 const handle=event.target.closest('.gallery-drag-handle');if(!handle)return;
 if(event.key==='Escape'&&galleryDrag){event.preventDefault();endGalleryDrag(false);return}
 if(orderSaving||galleryDrag||!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
 event.preventDefault();const row=handle.closest('.gallery-sort-row'),rows=galleryRows(),index=rows.indexOf(row),previous=orderedIds();
 if(event.key==='ArrowUp'&&index>0)shiftGalleryRow(row,rows[index-1]);
 else if(event.key==='ArrowDown'&&index<rows.length-1)shiftGalleryRow(row,rows[index+2]||null);
 else if(event.key==='Home')shiftGalleryRow(row,rows[0]);
 else if(event.key==='End')shiftGalleryRow(row,null);
 handle.focus({preventScroll:true});row.scrollIntoView({block:'nearest'});saveGalleryOrder(previous)
});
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
 const mobile=$('#crop-viewport').value==='mobile',video=mobile?(data.mobileVideo||data.video):(data.video||data.mobileVideo);
 const active=!!video&&!$('#video').hidden;
 if(!active){cropPreview.pause();return}
 if(previewKey!==video){
  previewKey=video;cropPreview.src='/media/'+video;cropPreview.defaultMuted=true;cropPreview.muted=true
 }
 if(previewShouldPlay)cropPreview.play().catch(()=>{});
 else cropPreview.pause()
}
function renderCrop(){
 $('#header-crop').hidden=false;
 const hasVideo=!!(data.video||data.mobileVideo);
 cropForm.hidden=!hasVideo;
 cropPreview.hidden=!hasVideo;
 $('#crop-preview-play').hidden=!hasVideo;
 $('#crop-preview').classList.toggle('has-video',hasVideo);
 writeEffect(data.logoEffect);effectMessage('');
 if(!hasVideo){cropPreview.pause();cropPreview.removeAttribute('src');cropPreview.load();previewKey=null;return}
 writeCrop(data.videoCrop);cropMessage('');updatePreview()
}
cropPreview.addEventListener('play',()=>{$('#crop-preview-play').textContent='Pause preview'});
cropPreview.addEventListener('pause',()=>{$('#crop-preview-play').textContent='Play preview'});
cropPreview.addEventListener('error',()=>{if((data.video||data.mobileVideo)&&cropPreview.getAttribute('src'))cropMessage('The video preview could not be loaded.',true)});
cropPreview.addEventListener('volumechange',()=>{if(!cropPreview.muted)cropPreview.muted=true});
$('#crop-preview-play').textContent=previewShouldPlay?'Pause preview':'Play preview';
$('#crop-preview-play').onclick=()=>{previewShouldPlay=cropPreview.paused;updatePreview()};
$('#crop-viewport').onchange=ev=>{$('#crop-preview').classList.toggle('mobile-preview',ev.currentTarget.value==='mobile');updatePreview()};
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
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(n=>{n.classList.toggle('active',n===b);$('#'+n.dataset.tab).hidden=n!==b});updatePreview();if(b.dataset.tab==='privacy-policy')loadPrivacy();if(b.dataset.tab==='maillist')loadMaillist()});
function showPoster(key){const p=$('#event-poster-preview');p.hidden=!key;if(key)p.querySelector('img').src='/media/'+key;else p.querySelector('img').removeAttribute('src')}
function resetEvent(){$('#event-form').reset();$('#event-form').elements.id.value='';$('#cancel-event').hidden=true;showPoster(null)}
$('#cancel-event').onclick=resetEvent;
$('#remove-event-poster').onclick=async()=>{const eventId=Number($('#event-form').elements.id.value);if(!eventId||!confirm('Remove the poster from this event?'))return;try{await api('event-poster','DELETE',{id:eventId});showPoster(null);$('#event-form').elements.poster_alt.value='';$('#event-form').elements.poster_credit.value='';await load();msg('Poster removed.')}catch(err){msg(err.message,true)}};
$('#event-form').onsubmit=async ev=>{
 ev.preventDefault();const f=ev.currentTarget,button=f.querySelector('button.button'),info=Object.fromEntries(new FormData(f)),poster=f.elements.poster.files[0];delete info.poster;
 if(info.id)info.id=Number(info.id);
 if(poster&&(poster.size>8*1024*1024||!['image/jpeg','image/png','image/webp','image/gif'].includes(poster.type))){msg('Choose a JPG, PNG, WebP or GIF poster up to 8 MB.',true);return}
 button.disabled=true;let saved=false;
 try{
  const result=await api('events',info.id?'PUT':'POST',info);const eventId=Number(result.id||info.id);saved=true;
  f.elements.id.value=eventId;$('#cancel-event').hidden=false;
  if(poster){const fd=new FormData();fd.append('id',String(eventId));fd.append('file',poster);fd.append('alt_text',info.poster_alt||'');fd.append('credit',info.poster_credit||'');await api('event-poster','POST',fd)}
  else if(data.events.some(item=>item.id===eventId&&item.poster_key))await api('event-poster','PUT',{id:eventId,alt_text:info.poster_alt||'',credit:info.poster_credit||''})
  resetEvent();await load();msg('Event saved.');
 }catch(err){if(saved){try{await load()}catch{}msg('Event saved, but the poster could not be uploaded. '+err.message,true)}else msg(err.message,true)}
 finally{button.disabled=false}
};
for(const [form,path,success] of [['subscriber-form','subscribers','Subscriber added.']])$('#'+form).onsubmit=ev=>{ev.preventDefault();const f=ev.currentTarget,fd=new FormData(f);run(async()=>{const b=f.querySelector('button');b.disabled=true;try{await api(path,'POST',path==='subscribers'?{...Object.fromEntries(fd),consent:f.consent.checked}:fd);f.reset()}finally{b.disabled=false}},success)};
const galleryForm=$('#gallery-form');
const galleryEditPreview=$('#gallery-edit-preview'),galleryPreviewImage=galleryEditPreview.querySelector('img'),galleryPreviewVideo=galleryEditPreview.querySelector('video');
function previewGalleryItem(item){
 galleryPreviewVideo.pause();galleryPreviewVideo.removeAttribute('src');galleryPreviewVideo.load();galleryPreviewImage.removeAttribute('src');
 galleryEditPreview.hidden=!item;galleryPreviewImage.hidden=true;galleryPreviewVideo.hidden=true;
 if(!item)return;
 const src='/media/'+item.object_key;
 if(/\.(mp4|webm)$/i.test(item.object_key)){galleryPreviewVideo.hidden=false;galleryPreviewVideo.src=src;galleryPreviewVideo.setAttribute('aria-label',item.alt_text||item.caption||'Gallery video')}
 else{galleryPreviewImage.hidden=false;galleryPreviewImage.src=src;galleryPreviewImage.alt=item.alt_text||item.caption||'Gallery image preview'}
}

function resetGallery(){previewGalleryItem(null);galleryForm.reset();galleryForm.elements.id.value='';galleryForm.elements.file.disabled=false;galleryForm.elements.file.required=true;$('#gallery-file-label').hidden=false;$('#gallery-save').textContent='Upload media';$('#gallery-cancel').hidden=true}
function editGallery(item){
 previewGalleryItem(item);
 galleryForm.elements.id.value=item.id;for(const k of ['caption','alt_text','credit'])galleryForm.elements[k].value=item[k]||'';
 galleryForm.elements.file.value='';galleryForm.elements.file.disabled=true;galleryForm.elements.file.required=false;$('#gallery-file-label').hidden=true;$('#gallery-save').textContent='Save details';$('#gallery-cancel').hidden=false;galleryForm.scrollIntoView({behavior:'smooth'})
}
$('#gallery-cancel').onclick=resetGallery;
galleryForm.onsubmit=async ev=>{
 ev.preventDefault();const f=ev.currentTarget,b=$('#gallery-save'),fd=new FormData(f),item=Object.fromEntries(fd);b.disabled=true;
 try{
  if(item.id)await api('gallery','PUT',{id:Number(item.id),caption:item.caption,alt_text:item.alt_text,credit:item.credit});
  else await api('gallery','POST',fd);
  resetGallery();await load();msg(item.id?'Media details saved.':'Media uploaded.')
 }catch(err){msg(err.message,true)}
 finally{b.disabled=false}
};
let activeVideoUpload=null;
window.addEventListener('beforeunload',event=>{if(activeVideoUpload){event.preventDefault();event.returnValue=''}});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function sendVideoPart(session,part,blob,onProgress,state){
 return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();state.xhr=xhr;let settled=false;
  const done=(error,result)=>{if(settled)return;settled=true;state.xhr=null;error?reject(error):resolve(result)};
  xhr.open('PUT','/admin/api/video-upload/part?id='+encodeURIComponent(session)+'&part='+part);
  xhr.setRequestHeader('Content-Type','application/octet-stream');
  xhr.upload.onprogress=ev=>{if(ev.lengthComputable)onProgress(ev.loaded)};
  xhr.onload=()=>{let response;try{response=JSON.parse(xhr.responseText)}catch{}
   if(xhr.status>=200&&xhr.status<300&&response?.etag&&response.partNumber===part)done(null,response);
   else{const error=Error(response?.error||'Video part upload failed.');error.retryable=xhr.status===429||xhr.status>=500;done(error)}
  };
  xhr.onerror=()=>{const error=Error('Network error during upload.');error.retryable=true;done(error)};
  xhr.onabort=()=>done(Error('Upload cancelled.'));
  if(state.cancelled){done(Error('Upload cancelled.'));return}
  xhr.send(blob)
 })
}
$('#video-cancel').onclick=()=>{if(activeVideoUpload){activeVideoUpload.cancelled=true;activeVideoUpload.xhr?.abort();$('#video-cancel').disabled=true;$('#video-upload-status').textContent='Cancelling upload…'}};
$('#video-form').onsubmit=async ev=>{
 ev.preventDefault();if(activeVideoUpload)return;
 const form=ev.currentTarget,file=form.elements.file.files[0],target=form.elements.target.value,button=form.querySelector('button.button'),status=$('#video-upload-status'),bar=$('#video-upload-progress'),cancel=$('#video-cancel');
 const report=(text,error=false)=>{status.textContent=text;status.classList.toggle('error',error)};
 const type=file?.type||(/\.mp4$/i.test(file?.name||'')?'video/mp4':/\.webm$/i.test(file?.name||'')?'video/webm':'');
 if(!file||!file.size||!['video/mp4','video/webm'].includes(type)){report('Choose an MP4 or WebM video.',true);return}
 if(file.size>1_000_000_000){report('Header videos must be 1 GB or smaller.',true);return}
 const state={cancelled:false,xhr:null,id:null,finalizing:false};activeVideoUpload=state;
 button.disabled=true;cancel.hidden=false;cancel.disabled=false;bar.hidden=false;bar.value=0;report('Preparing upload…');
 try{
  const session=await api('video-upload/start','POST',{target,type,size:file.size});state.id=session.id;
  const parts=[],size=session.partSize;
  if(!session.id||!Number.isInteger(size)||size<=0)throw Error('Invalid upload session.');
  for(let offset=0,part=1;offset<file.size;offset+=size,part++){
   const chunk=file.slice(offset,Math.min(offset+size,file.size));
   const progress=loaded=>{const pct=Math.min(99,Math.floor((offset+loaded)/file.size*100));bar.value=pct;report('Uploading video… '+pct+'% — keep this page open.')};
   let result;
   for(let attempt=0;attempt<3;attempt++){
    if(state.cancelled)throw Error('Upload cancelled.');
    try{result=await sendVideoPart(state.id,part,chunk,progress,state);break}
    catch(err){if(state.cancelled||!err.retryable||attempt===2)throw err;report('Connection interrupted. Retrying part '+part+'…');await wait(1000*2**attempt)}
   }
   parts.push(result);progress(chunk.size)
  }
  if(state.cancelled)throw Error('Upload cancelled.');
  state.finalizing=true;cancel.disabled=true;report('Finishing video upload…');
  try{await api('video-upload/finish','POST',{id:state.id,parts})}
  catch{await wait(1000);await api('video-upload/finish','POST',{id:state.id,parts})}
  bar.value=100;form.reset();report('Header video uploaded.');msg('Header video uploaded.');
  try{await load()}catch{report('Video saved. Refresh the admin page to see the new video.')}
 }catch(err){
  if(state.id&&!state.finalizing){try{await api('video-upload/cancel','POST',{id:state.id})}catch{}}
  report(state.cancelled?'Upload cancelled. The previous video is unchanged.':state.finalizing?'Could not confirm the upload was published. Refresh the admin page to check. '+err.message:err.message,!state.cancelled);
 }finally{activeVideoUpload=null;button.disabled=false;cancel.hidden=true;cancel.disabled=false;if(bar.value!==100)bar.hidden=true}
};
load().then(()=>msg('Ready to manage your website.')).catch(err=>msg(err.message,true));

async function loadMaillist(){
 const status=$('#maillist-status');status.textContent='Loading…';status.classList.remove('error');
 try{
  const d=await api('maillist');
  $('#maillist-new').textContent=d.count;$('#maillist-existing').textContent=d.existing;
  $('#maillist-day').textContent=d.day+' · 5am to 5am UK time';
  renderMaillistHistory(d.history||[]);status.textContent='';
 }catch(err){status.textContent=err.message;status.classList.add('error')}
}
function renderMaillistHistory(rows){
 const chart=$('#maillist-chart'),target=$('#maillist-history');chart.replaceChildren();target.replaceChildren();
 if(!rows.length){chart.textContent='No signup data yet.';return}
 const ns='http://www.w3.org/2000/svg',w=Math.max(600,rows.length*82+100),h=260,base=205,top=18,left=42,right=w-42;
 const max=Math.max(1,...rows.map(row=>Math.max(row.new,row.existing))),step=Math.max(1,Math.ceil(max/4)),limit=Math.ceil(max/step)*step;
 const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 '+w+' '+h);svg.setAttribute('width',w);svg.setAttribute('height',h);svg.setAttribute('role','img');svg.setAttribute('aria-label','New and existing subscribers by day. Values also shown in table.');
 const node=(tag,attrs,text)=>{const n=document.createElementNS(ns,tag);for(const [key,value] of Object.entries(attrs))n.setAttribute(key,value);if(text!==undefined)n.textContent=text;svg.append(n);return n};
 const x=i=>rows.length===1?w/2:left+i*(right-left)/(rows.length-1),y=value=>base-value/limit*(base-top);
 for(let v=0;v<=limit;v+=step){node('line',{x1:left,y1:y(v),x2:right,y2:y(v),stroke:'#604f75'});node('text',{x:left-7,y:y(v)+4,fill:'#c6bad6','text-anchor':'end','font-size':12},String(v))}
 for(const [key,color] of [['new','#ffad70'],['existing','#c9b7ed']]){
  node('polyline',{points:rows.map((r,i)=>x(i)+','+y(r[key])).join(' '),fill:'none',stroke:color,'stroke-width':2.5});
  rows.forEach((r,i)=>node('circle',{cx:x(i),cy:y(r[key]),r:4,fill:color}))
 }
 rows.forEach((r,i)=>node('text',{x:x(i),y:base+20,fill:'#c6bad6','text-anchor':'middle','font-size':11},r.day.slice(8)+'/'+r.day.slice(5,7)));
 chart.append(svg,e('p','Orange: new subscriptions · Purple: existing subscribers','fine'));
 const table=e('table','','maillist-table'),head=table.createTHead().insertRow();
 for(const label of ['Date','New subscriptions','Existing subscribers','Total']){const th=e('th',label);th.scope='col';head.append(th)}
 const body=table.createTBody();
 for(const row of rows){const tr=body.insertRow();for(const value of [row.day,row.new,row.existing,row.new+row.existing])tr.insertCell().textContent=String(value)}
 target.append(table)
}
$('#maillist-refresh').onclick=loadMaillist;
$('#maillist-reset').onclick=async()=>{
 if(!confirm("Reset today's counts? Historical statistics will be retained."))return;
 try{await api('maillist','POST',{});await loadMaillist()}catch(err){const status=$('#maillist-status');status.textContent=err.message;status.classList.add('error')}
};
