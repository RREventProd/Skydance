const consentText='Subscribe to the Skydance mailing list for news and event updates.';
const headers={'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin','Content-Security-Policy':"default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self'; img-src 'self'; media-src 'self'; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",'Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
const fail=(status,message)=>{throw new HttpError(status,message)};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
const query=async(env,sql,...args)=>(await env.DB.prepare(sql).bind(...args).all()).results;
const first=(env,sql,...args)=>env.DB.prepare(sql).bind(...args).first();
const run=(env,sql,...args)=>env.DB.prepare(sql).bind(...args).run();
function field(v,label,max,required=false){if(v==null)v='';if(typeof v!=='string')fail(400,'Invalid '+label+'.');v=v.trim();if((required&&!v)||v.length>max)fail(400,'Please enter a valid '+label+'.');return v}
function email(v){const s=field(v,'email',254,true).toLowerCase();if(!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(s))fail(400,'Enter a valid email address.');return s}
function sameOrigin(req,url){if(req.headers.get('Origin')!==url.origin||req.headers.get('Sec-Fetch-Site')==='cross-site')fail(403,'Invalid request origin.')}
async function body(req,url,limit=16000){sameOrigin(req,url);if(!req.headers.get('Content-Type')?.startsWith('application/json'))fail(415,'Expected JSON.');if(Number(req.headers.get('Content-Length'))>limit)fail(413,'Request too large.');const s=await req.text();if(s.length>limit)fail(413,'Request too large.');try{const b=JSON.parse(s);if(!b||typeof b!=='object'||Array.isArray(b))throw Error();return b}catch{fail(400,'Invalid request.')}}
function id(v){if(!Number.isSafeInteger(v)||v<1)fail(400,'Invalid item.');return v}
function eventValues(b){const date=field(b.date,'date',10,true);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)fail(400,'Invalid date.');const t=field(b.tickets_url,'ticket link',2000);if(t){let u;try{u=new URL(t)}catch{fail(400,'Enter a valid ticket link.')}if(!['https:','http:'].includes(u.protocol)||u.username||u.password)fail(400,'Invalid ticket link.')}return [date,field(b.title,'event name',150,true),field(b.venue,'venue',150,true),field(b.location,'location',150),field(b.time,'time',80),t,field(b.notes,'details',500)]}
function today(){const a=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(t=>a.find(p=>p.type===t).value).join('-')}
async function getSetting(env,key){return (await first(env,'SELECT value FROM settings WHERE key=?',key))?.value||null}
async function heroVideo(env){const key=await getSetting(env,'hero_video');return key==='none'?null:(key||'header.mp4')}
async function mobileHeroVideo(env){const key=await getSetting(env,'hero_video_mobile');return key&&key!=='none'?key:null}
async function setSetting(env,key,value){return run(env,'INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',key,value)}

const DEFAULT_PRIVACY={title:'Privacy information',body:"## Contact and mailing list\n\nWhen you submit a contact message, your name, email and message are sent to the Skydance email inbox through our email delivery provider, Resend, so we can respond. If you request a copy, the provider also sends it to the email address you enter. New messages are not stored in the website database. Short-lived, pseudonymous rate-limit counters help prevent abuse. If you choose to subscribe, your name, email, consent wording and signup date are stored separately so that Skydance can manage the mailing list. Your name and email are also shared with Resend to manage newsletter subscriptions. Subscription is optional and you can unsubscribe using the link in any newsletter.\n\n## Your choices\n\nYou can ask Skydance to remove your contact or subscription information by using the [contact form](/#contact). Your information is only accessible to the authorised website administrator.\n\n## Website access\n\nThe administration area is restricted to authorised users. Contact form submissions are checked for spam using Cloudflare Turnstile."};
async function privacyPolicy(env){
 const saved=await getSetting(env,'privacy_policy');
 if(saved){try{const p=JSON.parse(saved);if(typeof p.title==='string'&&p.title.trim()&&typeof p.body==='string'&&p.body.trim())return {title:p.title,body:p.body}}catch{}}
 return {...DEFAULT_PRIVACY}
}
function escapeHTML(value){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function policyLinks(text){
 // Allow ordinary web links and same-site root-relative links; never raw HTML or other URL schemes.
 const pattern=/\[([^\]\n]+)\]\(([^\s)]+)\)/g;
 let html='',offset=0;
 for(const match of text.matchAll(pattern)){
  const [whole,label,href]=match;
  html+=escapeHTML(text.slice(offset,match.index));
  let safe=false;
  try{const u=new URL(href,'https://skydance.example');safe=(/^https?:\/\//i.test(href)&&['http:','https:'].includes(u.protocol)&&!u.username&&!u.password)||(/^\/(?![\/\\])/.test(href)&&u.origin==='https://skydance.example')}catch{}
  html+=safe?'<a href="'+escapeHTML(href)+'">'+escapeHTML(label)+'</a>':escapeHTML(whole);
  offset=match.index+whole.length
 }
 return html+escapeHTML(text.slice(offset))
}
function renderPolicy(policy){
 let html='<h1>'+escapeHTML(policy.title)+'</h1>',paragraph=[],bullets=[];
 const flush=()=>{if(paragraph.length){html+='<p>'+policyLinks(paragraph.join('\n'))+'</p>';paragraph=[]}if(bullets.length){html+='<ul>'+bullets.map(t=>'<li>'+policyLinks(t)+'</li>').join('')+'</ul>';bullets=[]}};
 for(const line of policy.body.replace(/\r\n?/g,'\n').split('\n')){
  const text=line.trim();
  if(!text){flush();continue}
  if(/^#{1,3}\s/.test(text)){flush();html+='<h2>'+policyLinks(text.replace(/^#{1,3}\s+/,''))+'</h2>';continue}
  if(/^[-*]\s/.test(text)){if(paragraph.length)flush();bullets.push(text.replace(/^[-*]\s+/,''));continue}
  if(bullets.length)flush();paragraph.push(text)
 }
 flush();return html
}
async function privacyPage(req,env){
 const source=await page(req,env,'/privacy.html');
 if(!source.ok)return source;
 const h=new Headers(source.headers);h.set('Cache-Control','no-store');
 for(const name of ['Content-Length','ETag','Last-Modified','Content-Encoding'])h.delete(name);
 if(req.method==='HEAD')return new Response(null,{status:source.status,headers:h});
 const template=await source.text(),policy=await privacyPolicy(env);
 const marker=/<!-- PRIVACY_CONTENT_START -->[\s\S]*?<!-- PRIVACY_CONTENT_END -->/;
 if(!marker.test(template))fail(503,'Privacy policy is temporarily unavailable.');
 return new Response(template.replace(marker,()=>renderPolicy(policy)),{status:source.status,headers:h})
}

const DEFAULT_LOGO_EFFECT={mode:'shadow',target:'both',color:'#000000',blur:8,opacity:40};
function validLogoEffect(v){return v&&['none','shadow','glow'].includes(v.mode)&&['wordmark','tagline','both'].includes(v.target)&&typeof v.color==='string'&&/^#[0-9a-f]{6}$/i.test(v.color)&&Number.isInteger(v.blur)&&v.blur>=0&&v.blur<=40&&Number.isInteger(v.opacity)&&v.opacity>=0&&v.opacity<=100}
function logoEffectFields(v){return {mode:v.mode,target:v.target,color:v.color.toLowerCase(),blur:v.blur,opacity:v.opacity}}
async function heroLogoEffect(env){
 try{const saved=JSON.parse(await getSetting(env,'hero_logo_effect'));if(validLogoEffect(saved))return logoEffectFields(saved)}catch{}
 return {...DEFAULT_LOGO_EFFECT}
}
const DEFAULT_CROP={x:50,y:50,zoom:100};
function validCrop(crop){return crop&&['x','y','zoom'].every(k=>Number.isInteger(crop[k]))&&crop.x>=0&&crop.x<=100&&crop.y>=0&&crop.y<=100&&crop.zoom>=100&&crop.zoom<=180}
async function heroCrop(env){
 try{const crop=JSON.parse(await getSetting(env,'hero_crop'));if(validCrop(crop))return {x:crop.x,y:crop.y,zoom:crop.zoom}}catch{}
 return {...DEFAULT_CROP}
}

const decode64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
const parse64=s=>JSON.parse(new TextDecoder().decode(decode64(s)));
// Every candidate token must pass signature, issuer, audience, time and email checks.
function accessCookie(req){
 const cookies=req.headers.get('Cookie')||'';
 const match=cookies.split(';').map(v=>v.trim()).find(v=>v.startsWith('CF_Authorization='));
 if(!match)return '';
 try{return decodeURIComponent(match.slice('CF_Authorization='.length))}catch{return ''}
}
async function authorize(req,env){
 const issuer=String(env.ACCESS_TEAM_DOMAIN||'').trim().replace(/\/$/,'');
 const aud=String(env.ACCESS_AUD||'').trim();
 // Allow a comma-separated list, retaining support for the original single email.
 const allowedEmails=new Set(String(env.ADMIN_EMAIL||'').split(/[,;\n]+/).map(value=>value.trim().toLowerCase()).filter(Boolean));
 if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/i.test(issuer)||!aud||!allowedEmails.size)return {ok:false,code:'A01'};
 const candidates=[...new Set([req.headers.get('Cf-Access-Jwt-Assertion')||'',accessCookie(req)].filter(Boolean))];
 if(!candidates.length)return {ok:false,code:'A02'};
 let reason='A03';
 const checked=[];
 for(const token of candidates){
  if(token.length>20000){reason='A03';continue}
  try{
   const parts=token.split('.');
   if(parts.length!==3||parts.some(p=>!p||!/^[A-Za-z0-9_-]+$/.test(p))){reason='A03';continue}
   const [h,p,sig]=parts,header=parse64(h),claims=parse64(p),now=Math.floor(Date.now()/1000);
   if(header.alg!=='RS256'||typeof header.kid!=='string'||!header.kid){reason='A03';continue}
   if(claims.iss!==issuer){reason='A04';continue}
   if(!(Array.isArray(claims.aud)?claims.aud:[claims.aud]).includes(aud)){reason='A05';continue}
   if(!Number.isFinite(claims.exp)||claims.exp<=now||(claims.nbf!=null&&(!Number.isFinite(claims.nbf)||claims.nbf>now))){reason='A06';continue}
   if(claims.type!=null&&claims.type!=='app'){reason='A05';continue}
   if(typeof claims.email!=='string'||!claims.email.trim()||(!allowedEmails.has(claims.email.trim().toLowerCase()))){reason='A07';continue}
   checked.push({h,p,sig,kid:header.kid})
  }catch{reason='A03'}
 }
 if(!checked.length)return {ok:false,code:reason};
 let keys;
 try{
  const r=await fetch(issuer+'/cdn-cgi/access/certs',{signal:AbortSignal.timeout(8000),headers:{Accept:'application/json'}});
  if(!r.ok)return {ok:false,code:'A08'};
  const jwks=await r.json();
  if(!Array.isArray(jwks.keys))return {ok:false,code:'A08'};
  keys=jwks.keys;
 }catch{return {ok:false,code:'A08'}}
 for(const candidate of checked){
  const jwk=keys.find(k=>k.kid===candidate.kid&&k.kty==='RSA');
  if(!jwk){reason='A09';continue}
  try{
   const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
   if(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode64(candidate.sig),new TextEncoder().encode(candidate.h+'.'+candidate.p)))return {ok:true}
   reason='A10'
  }catch{reason='A10'}
 }
 return {ok:false,code:reason}
}
async function verifyTurnstile(req,env,url,b,action){
  if(!env.TURNSTILE_SECRET_KEY||!env.TURNSTILE_SITE_KEY)fail(503,'Verification is not available right now.');
  const token=field(b.turnstile_token,'verification token',2048,true);
  const details={secret:env.TURNSTILE_SECRET_KEY,response:token};
  const ip=req.headers.get('CF-Connecting-IP');if(ip)details.remoteip=ip;
  let result;try{
    const r=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(details),signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw Error();
    result=await r.json();
  }catch{fail(503,'Verification is temporarily unavailable. Please try again.');}
  if(!result.success||result.hostname!==url.hostname||result.action!==action)fail(400,'Verification failed. Please try again.');
}
async function page(req,env,path){
 const response=await env.ASSETS.fetch(new Request(new URL(path,req.url),{method:req.method==='HEAD'?'HEAD':'GET'}));
 const out=new Response(response.body,response);
 out.headers.set('Cache-Control',path==='/admin.html'?'no-store':'no-cache');
 return out;
}
function turnstileConfigured(env){return Boolean(env.TURNSTILE_SITE_KEY&&env.TURNSTILE_SECRET_KEY)}
// Production defaults for Skydance's verified .com sender and enquiry inbox.
function contactSender(env){return String(env.RESEND_FROM||'').trim()||'Skydance <hello@skydanceceilidh.com>'}
function contactRecipient(env){return String(env.CONTACT_TO_EMAIL||'').trim()||'skydanceceilidh@gmail.com'}
function contactConfigured(env){return Boolean(env.RESEND_API_KEY&&turnstileConfigured(env))}
function copyConfigured(env){return contactConfigured(env)&&!/@resend\.dev(?:>|$)/i.test(contactSender(env))}

const eventSelect="SELECT e.*,COALESCE(p.value,'') AS poster_key,COALESCE(a.value,'') AS poster_alt,COALESCE(c.value,'') AS poster_credit FROM events e LEFT JOIN settings p ON p.key=('event_poster:'||e.id) LEFT JOIN settings a ON a.key=('media_alt:'||p.value) LEFT JOIN settings c ON c.key=('media_credit:'||p.value)";
const gallerySelect="SELECT g.*,COALESCE(a.value,'') AS alt_text,COALESCE(c.value,'') AS credit FROM gallery g LEFT JOIN settings a ON a.key=('media_alt:'||g.object_key) LEFT JOIN settings c ON c.key=('media_credit:'||g.object_key) LEFT JOIN json_each(COALESCE((SELECT value FROM settings WHERE key='gallery_order'),'[]')) ranks ON CAST(ranks.value AS INTEGER)=g.id ORDER BY CASE WHEN ranks.key IS NULL THEN 0 ELSE 1 END,CAST(ranks.key AS INTEGER),g.id DESC";
function mediaMetadata(env,key,alt,credit){
 return [['media_alt:',alt],['media_credit:',credit]].filter(([,v])=>v!==undefined).map(([prefix,v])=>env.DB.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(prefix+key,v))
}
function mediaMetadataDelete(env,key){return key?[env.DB.prepare('DELETE FROM settings WHERE key IN (?,?)').bind('media_alt:'+key,'media_credit:'+key)]:[]}

async function content(env){
 const date=today();
 return json({turnstileSiteKey:turnstileConfigured(env)?env.TURNSTILE_SITE_KEY:null,contactAvailable:contactConfigured(env),copyAvailable:copyConfigured(env),events:await query(env,eventSelect+' WHERE e.date>=? ORDER BY e.date,e.id',date),pastEvents:await query(env,eventSelect+' WHERE e.date<? ORDER BY e.date DESC,e.id DESC',date),gallery:await query(env,gallerySelect),video:await heroVideo(env),mobileVideo:await mobileHeroVideo(env),videoCrop:await heroCrop(env),logoEffect:await heroLogoEffect(env)})
}
// Use distinct message tags and IDs for enquiries and copies, without logging
// any email addresses, message content or credentials to Workers logs.
async function resendEmail(env,payload,kind,reference){
 const log={event:'skydance_contact_email',kind,reference};
 try{
  const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'skydance-'+reference+'-'+kind},body:JSON.stringify({from:contactSender(env),...payload,tags:[{name:'kind',value:kind},{name:'reference',value:reference}]}),signal:AbortSignal.timeout(8000)});
  const result=await response.json().catch(()=>null);
  if(!response.ok){
   const code=typeof result?.name==='string'&&/^[a-z0-9_]{1,80}$/.test(result.name)?result.name:'unknown';
   console.warn(JSON.stringify({...log,status:'rejected',httpStatus:response.status,code}));
   return false
  }
  if(typeof result?.id!=='string'||!result.id){console.warn(JSON.stringify({...log,status:'missing_provider_id'}));return false}
  console.log(JSON.stringify({...log,status:'accepted',providerId:result.id}));
  return true
 }catch{console.warn(JSON.stringify({...log,status:'provider_unavailable'}));return false}
}
// Keep the transactional sending key separate from the full-access Contacts key.
function resendContactsConfigured(env){return Boolean(String(env.RESEND_MAILING_API_KEY||'').trim())}
async function resendContactRequest(env,method,path='',payload){
 if(!resendContactsConfigured(env))return {ok:false,status:0};
 try{
  const response=await fetch('https://api.resend.com/contacts'+path,{method,headers:{Authorization:'Bearer '+env.RESEND_MAILING_API_KEY,'Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{}),signal:AbortSignal.timeout(5000)});
  const data=await response.json().catch(()=>null);
  if(!response.ok&&response.status!==404)console.warn(JSON.stringify({event:'skydance_resend_contact',method,status:response.status}));
  return {ok:response.ok,status:response.status,data}
 }catch{console.warn(JSON.stringify({event:'skydance_resend_contact',method,status:'unavailable'}));return {ok:false,status:0}}
}
function resendContactPath(address){return '/'+encodeURIComponent(address)}
function contactName(name){const [first,...rest]=name.trim().split(/\s+/);return {first_name:first,last_name:rest.join(' ')}}
async function syncSubscriber(env,address,name,edit=false,renewConsent=false,names=null){
 const suppliedNames=names||contactName(name);
 const path=resendContactPath(address);
 async function handleExisting(existing){
  if(!existing.ok||typeof existing.data?.unsubscribed!=='boolean')return false;
  if(edit)return (await resendContactRequest(env,'PATCH',path,suppliedNames)).ok;
  if(!existing.data.unsubscribed)return 'already_subscribed';
  // Only a fresh, explicit website opt-in may reverse an unsubscribe.
  // Routine admin syncing and imports must preserve the remote preference.
  if(!renewConsent)return 'unsubscribed';
  const renewed=await resendContactRequest(env,'PATCH',path,{unsubscribed:false,...suppliedNames});
  return renewed.ok?'resubscribed':false
 }
 const existing=await resendContactRequest(env,'GET',path);
 if(existing.ok)return handleExisting(existing);
 if(existing.status!==404)return false;
 const created=await resendContactRequest(env,'POST','',{email:address,...suppliedNames});
 if(created.ok)return 'subscribed';
 if(created.status===409||created.status===422)return handleExisting(await resendContactRequest(env,'GET',path));
 return false
}
async function unsubscribeSubscriber(env,address){
 const response=await resendContactRequest(env,'PATCH',resendContactPath(address),{unsubscribed:true});
 return response.ok||response.status===404
}
async function checkSubscriptionRate(req,env,address){
 const hour=Math.floor(Date.now()/3600000),pad=n=>String(n).padStart(12,'0');
 const ip=req.headers.get('CF-Connecting-IP')||'unknown';
 await run(env,"DELETE FROM settings WHERE key GLOB 'subscribe_rate:*' AND key<?",'subscribe_rate:'+pad(hour-24));
 const key='subscribe_rate:'+pad(hour)+':';
 if(!await reserveRate(env,key+await rateHash(env,'subscribe-ip:'+ip),1,10)||!await reserveRate(env,key+await rateHash(env,'subscribe-email:'+address),1,3))fail(429,'The mailing list request limit has been reached. Please try again later.');
}
async function rateHash(env,value){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.TURNSTILE_SECRET_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(value)));
 return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
}
async function reserveRate(env,key,amount,max){
 const result=await run(env,'INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=CAST(settings.value AS INTEGER)+? WHERE CAST(settings.value AS INTEGER)+?<=?',key,String(amount),amount,amount,max);
 return Boolean(result.meta?.changes)
}
async function checkContactRate(req,env,address,copy){
 const now=Date.now(),hour=Math.floor(now/3600000),day=Math.floor(now/86400000),pad=n=>String(n).padStart(12,'0');
 const ip=req.headers.get('CF-Connecting-IP')||'unknown';
 // Keep only short-lived hashed abuse-control counters, not messages or addresses.
 await run(env,"DELETE FROM settings WHERE (key GLOB 'contact_rate:*' AND key<?) OR (key GLOB 'contact_daily:*' AND key<?)",'contact_rate:'+pad(hour-24),'contact_daily:'+pad(day-2));
 const addressKey='contact_rate:'+pad(hour)+':'+await rateHash(env,'email:'+address);
 const ipKey='contact_rate:'+pad(hour)+':'+await rateHash(env,'ip:'+ip);
 if(!await reserveRate(env,addressKey,1,3)||!await reserveRate(env,ipKey,1,8)||!await reserveRate(env,'contact_daily:'+pad(day),copy?2:1,90))fail(429,'The message limit has been reached. Please try again later.');
}
const maillistConsent='By selecting Sign up, you agree to receive emails from Skydance. You can unsubscribe at any time.';
function maillistDay(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
 return new Date(Date.UTC(+parts.year,+parts.month-1,+parts.day-(+parts.hour<5?1:0))).toISOString().slice(0,10)
}
async function countMaillist(env,day,kind){
 const sql='INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=CAST(settings.value AS INTEGER)+1';
 await env.DB.batch([env.DB.prepare(sql).bind('maillist_daily:'+day+':'+kind,'1'),env.DB.prepare(sql).bind('maillist_history:'+day+':'+kind,'1')]);
}
async function maillistStats(env){
 const day=maillistDay(),rows=await query(env,"SELECT key,value FROM settings WHERE key GLOB 'maillist_daily:*' OR key GLOB 'maillist_history:*' ORDER BY key");
 const totals={new:0,existing:0},history=new Map();
 for(const row of rows){
  const match=/^maillist_(daily|history):(\d{4}-\d{2}-\d{2}):(new|existing)$/.exec(row.key),count=Number(row.value);
  if(!match||!Number.isSafeInteger(count)||count<0)continue;
  const [,type,date,kind]=match;
  if(type==='daily'){if(date===day)totals[kind]=count;continue}
  if(!history.has(date))history.set(date,{day:date,new:0,existing:0});
  history.get(date)[kind]=count
 }
 return json({day,count:totals.new,existing:totals.existing,history:[...history.values()].sort((a,b)=>a.day.localeCompare(b.day))})
}
async function resetMaillistStats(env){
 const prefix='maillist_daily:'+maillistDay()+':';
 await run(env,'DELETE FROM settings WHERE key IN (?,?)',prefix+'new',prefix+'existing');
}
async function checkMaillistRate(req,env,address){
 // Allow a shared venue tablet/network to handle a busy event, while limiting repeat requests for one address.
 const hour=Math.floor(Date.now()/3600000),pad=n=>String(n).padStart(12,'0');
 const ip=req.headers.get('CF-Connecting-IP')||'unknown',prefix='maillist_rate:'+pad(hour)+':';
 await run(env,"DELETE FROM settings WHERE key GLOB 'maillist_rate:*' AND key<?",'maillist_rate:'+pad(hour-24));
 if(!await reserveRate(env,prefix+await rateHash(env,'maillist-ip:'+ip),1,240)||!await reserveRate(env,prefix+await rateHash(env,'maillist-email:'+address),1,3))fail(429,'Too many sign-up attempts. Please try again later.');
}
async function maillistSignup(req,env,url){
 const b=await body(req,url,8000);
 if(b.website)return json({ok:true,message:'You have been subscribed to the mailing list.'});
 if(b.consent!==true)fail(400,'Please agree to join the mailing list.');
 const address=email(b.email);
 // Accept older cached signup pages as well as the new single-name form.
 const legacy=b.name===undefined,firstName=legacy?field(b.first_name,'first name',100):'',lastName=legacy?field(b.last_name,'last name',100):'';
 const name=legacy?[firstName,lastName].filter(Boolean).join(' '):field(b.name,'name',120,true);
 const names=legacy?{...(firstName?{first_name:firstName}:{}),...(lastName?{last_name:lastName}:{})}:contactName(name);
 if(address.endsWith('@gmail.co.uk'))fail(400,'Please check your Gmail address. Gmail addresses normally end in @gmail.com.');
 await verifyTurnstile(req,env,url,b,'maillist');
 await checkMaillistRate(req,env,address);
 // Keep a consent record even if the provider is temporarily unavailable.
 await run(env,'INSERT INTO subscribers(email,name,consent) VALUES(?,?,?) ON CONFLICT(email) DO NOTHING',address,name,maillistConsent);
 const outcome=await syncSubscriber(env,address,name,false,true,names);
 if(!outcome)return json({ok:true,message:'Your mailing list request is awaiting sync.'});
 if(outcome==='resubscribed')await run(env,'UPDATE subscribers SET name=CASE WHEN ?=\'\' THEN name ELSE ? END,consent=?,subscribed_at=CURRENT_TIMESTAMP WHERE email=?',name,name,maillistConsent+' (renewed consent)',address);
 const existing=outcome==='already_subscribed';
 const message=existing?'You are already subscribed to the mailing list.':'You have been subscribed to the mailing list.';
 try{await countMaillist(env,maillistDay(),existing?'existing':'new')}catch{console.warn('Maillist signup count failed.');return json({ok:true,message,warning:'Signup saved, but the count could not be updated.'})}
 return json({ok:true,message})
}
async function contact(req,env,url){
 const b=await body(req,url);if(b.website)return json({message:'Thank you for getting in touch.'});
 const name=field(b.name,'name',120,true),address=email(b.email),message=field(b.message,'message',4000),consent=b.consent===true,copy=b.copy===true;
 if(address.endsWith('@gmail.co.uk'))fail(400,'Please check your Gmail address. Gmail addresses normally end in @gmail.com.');
 if(copy&&!message)fail(400,'Enter a message to receive an email copy.');
 if(!message&&!consent)fail(400,'Please enter a message or tick the mailing list checkbox.');
 if(message&&!contactConfigured(env))fail(503,'Contact email is not available yet. Please try again later.');
 await verifyTurnstile(req,env,url,b,'contact');
 let emailSent=false,subscriptionStatus='';const notices=[];
 if(message){
  const recipient=email(contactRecipient(env)),sendCopy=copy&&copyConfigured(env);
  if(recipient.endsWith('@gmail.co.uk')){console.warn('Skydance contact recipient uses gmail.co.uk; check CONTACT_TO_EMAIL.');fail(503,'Contact email is temporarily unavailable. Please try again later.')}
  const reference=crypto.randomUUID();
  await checkContactRate(req,env,address,sendCopy);
  const sent=await resendEmail(env,{to:[recipient],reply_to:address,subject:'New Skydance website enquiry',text:'Name: '+name+'\nEmail: '+address+'\n\nMessage:\n'+message},'enquiry',reference);
  if(!sent)fail(502,'We could not confirm that your message was accepted by the email provider. Please try again later. Reference: '+reference);
  emailSent=true;
  if(copy){
   if(!sendCopy)notices.push('Email copies are unavailable.');
   else{
    const copied=await resendEmail(env,{to:[address],reply_to:recipient,subject:'Copy of your Skydance message',text:'Here is a copy of the message you submitted to Skydance.\n\nName: '+name+'\nEmail: '+address+'\n\n'+message+'\n\nIf you did not submit this message, you can disregard this email.'},'copy',reference);
    if(!copied)notices.push('Your copy could not be sent.')
   }
  }
 }
 if(consent){
  try{
   if(!message)await checkSubscriptionRate(req,env,address);
   await run(env,'INSERT INTO subscribers(email,name,consent) VALUES(?,?,?) ON CONFLICT(email) DO NOTHING',address,name,consentText);
   const synced=await syncSubscriber(env,address,name,false,true);
   if(synced==='resubscribed'){
    await run(env,'UPDATE subscribers SET name=?,consent=?,subscribed_at=CURRENT_TIMESTAMP WHERE email=?',name,consentText+' (renewed consent)',address);
    subscriptionStatus='subscribed'
   }else if(synced==='subscribed'||synced==='already_subscribed')subscriptionStatus=synced;
   else notices.push('Your mailing list request is awaiting sync.');
  }catch(err){if(!message)throw err;notices.push('Your mailing list request could not be saved.');}
 }
 const confirmation=subscriptionStatus==='already_subscribed'
  ?(emailSent?'Your email has been sent and you are already subscribed to the mailing list.':'You are already subscribed to the mailing list.')
  :subscriptionStatus==='subscribed'
  ?(emailSent?'Your email has been sent and you are now subscribed to the mailing list.':'You have been subscribed to the mailing list.')
  :emailSent?'Your email has been sent.':'';
 return json({message:[confirmation,...notices].filter(Boolean).join(' ')})
}
const IMAGE_TYPES={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'};
const VIDEO_TYPES={'video/mp4':'mp4','video/webm':'webm'};
const MAX_IMAGE=8*1024*1024,MAX_VIDEO=30*1024*1024;
const MAX_HEADER_VIDEO=90_000_000;
const MAX_MULTIPART_VIDEO=1_000_000_000,VIDEO_PART_SIZE=32*1024*1024;
async function uploadForm(req,url,max=MAX_VIDEO){
 sameOrigin(req,url);
 if(Number(req.headers.get('Content-Length'))>max+50000)fail(413,'File is too large.');
 const form=await req.formData(),file=form.get('file');
 if(!(file instanceof File)||!file.size)fail(400,'Please choose a file.');
 return {form,file}
}
function validateFile(file,allowImage,allowVideo){
 const image=allowImage&&IMAGE_TYPES[file.type],video=allowVideo&&VIDEO_TYPES[file.type];
 if(!image&&!video)fail(400,'Choose a supported JPG, PNG, WebP, GIF, MP4 or WebM file.');
 if(file.size>(image?MAX_IMAGE:MAX_VIDEO))fail(413,image?'Images must be 8 MB or smaller.':'Videos must be 30 MB or smaller.');
 return {ext:image||video,video:!!video}
}
async function putMedia(env,key,file){await env.BUCKET.put(key,file.stream(),{httpMetadata:{contentType:file.type}})}
async function removeMedia(env,key){if(key&&key!=='none'){try{await env.BUCKET.delete(key)}catch{console.warn('Unable to remove old media')}}}
async function upload(req,env,url,headerVideo){
 const {form,file}=await uploadForm(req,url),kind=validateFile(file,!headerVideo,true);
 const caption=headerVideo?'':field(form.get('caption'),'caption',250);
 const alt=headerVideo?'':field(form.get('alt_text'),'alternative text',500),credit=headerVideo?'':field(form.get('credit'),'credit',200);
 const prefix=headerVideo?'video-':kind.video?'gallery-video-':'photo-';
 const key=prefix+crypto.randomUUID()+'.'+kind.ext;
 await putMedia(env,key,file);
 try{
  if(headerVideo){const old=await getSetting(env,'hero_video');await setSetting(env,'hero_video',key);await removeMedia(env,old)}
  else await env.DB.batch([env.DB.prepare('INSERT INTO gallery(object_key,caption) VALUES(?,?)').bind(key,caption),...mediaMetadata(env,key,alt,credit)])
 }catch(err){await removeMedia(env,key);throw err}
 return json({ok:true})
}
async function uploadHeaderVideo(req,env,url){
 sameOrigin(req,url);
 const type=req.headers.get('Content-Type')?.trim().toLowerCase(),ext=Object.hasOwn(VIDEO_TYPES,type)?VIDEO_TYPES[type]:null;
 if(!ext)fail(400,'Choose an MP4 or WebM video.');
 const rawLength=req.headers.get('Content-Length');
 if(!rawLength)fail(411,'The upload must include a known file size. Please choose the video again.');
 const size=Number(rawLength);
 if(!Number.isSafeInteger(size)||size<=0||!req.body)fail(400,'Choose a valid video file.');
 if(size>MAX_HEADER_VIDEO)fail(413,'Header videos must be 90 MB or smaller.');
 const key='video-'+crypto.randomUUID()+'.'+ext;
 // Stream the known-length request directly to R2 instead of buffering a multipart upload.
 try{
  const object=await env.BUCKET.put(key,req.body,{httpMetadata:{contentType:type}});
  if(object?.size!==size)fail(400,'The video upload was incomplete. Please try again.');
  const old=await getSetting(env,'hero_video');
  await setSetting(env,'hero_video',key);
  await removeMedia(env,old)
 }catch(err){await removeMedia(env,key);throw err}
 return json({ok:true})
}
const uploadSessionKey=id=>'header_upload:'+id;
const validUploadId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);
const videoSetting=target=>target==='mobile'?'hero_video_mobile':'hero_video';
async function readUploadSession(env,id){
 if(!validUploadId(id))fail(400,'Invalid upload session.');
 const raw=await getSetting(env,uploadSessionKey(id));
 if(!raw)return null;
 const session=JSON.parse(raw);
 if(!session||!session.key||!session.uploadId)fail(404,'Upload session not found.');
 return session
}
async function beginHeaderUpload(req,env,url){
 const b=await body(req,url);
 if(!['desktop','mobile'].includes(b.target)||typeof b.type!=='string'||!Object.hasOwn(VIDEO_TYPES,b.type))fail(400,'Choose an MP4 or WebM video and a version.');
 if(!Number.isSafeInteger(b.size)||b.size<=0)fail(400,'Choose a valid video file.');
 if(b.size>MAX_MULTIPART_VIDEO)fail(413,'Header videos must be 1 GB or smaller.');
 const id=crypto.randomUUID(),key='video-'+id+'.'+VIDEO_TYPES[b.type];
 const multipart=await env.BUCKET.createMultipartUpload(key,{httpMetadata:{contentType:b.type}});
 const session={key,uploadId:multipart.uploadId,target:b.target,type:b.type,size:b.size,created:Date.now()};
 try{await setSetting(env,uploadSessionKey(id),JSON.stringify(session))}
 catch(err){try{await multipart.abort()}catch{}throw err}
 return json({id,partSize:VIDEO_PART_SIZE})
}
async function uploadHeaderPart(req,env,url){
 sameOrigin(req,url);
 const session=await readUploadSession(env,url.searchParams.get('id'));
 if(!session)fail(404,'Upload session not found.');
 if(Date.now()-session.created>86400000)fail(410,'Upload expired. Please start again.');
 const part=Number(url.searchParams.get('part')),count=Math.ceil(session.size/VIDEO_PART_SIZE);
 if(!Number.isInteger(part)||part<1||part>count)fail(400,'Invalid upload part.');
 const expected=Math.min(VIDEO_PART_SIZE,session.size-(part-1)*VIDEO_PART_SIZE),length=req.headers.get('Content-Length');
 if(!length||Number(length)!==expected||!req.body)fail(400,'Incorrect upload part size.');
 const upload=env.BUCKET.resumeMultipartUpload(session.key,session.uploadId);
 const result=await upload.uploadPart(part,req.body);
 return json({partNumber:result.partNumber,etag:result.etag})
}
async function finishHeaderUpload(req,env,url){
 const b=await body(req,url),session=await readUploadSession(env,b.id);
 if(!session){
  // A lost completion response can be retried after the session was removed.
  const keys=[await getSetting(env,'hero_video'),await getSetting(env,'hero_video_mobile')];
  if(keys.some(key=>key&&key.startsWith('video-'+b.id+'.')))return json({ok:true});
  fail(404,'Upload session not found.')
 }
 if(Date.now()-session.created>86400000)fail(410,'Upload expired. Please start again.');
 const count=Math.ceil(session.size/VIDEO_PART_SIZE);
 if(!Array.isArray(b.parts)||b.parts.length!==count||!b.parts.every((p,i)=>p&&p.partNumber===i+1&&typeof p.etag==='string'&&/^[a-f0-9]{32}$/i.test(p.etag)))fail(400,'The video upload is incomplete.');
 const setting=videoSetting(session.target);
 let obj=await env.BUCKET.head(session.key);
 if(!obj){
  const upload=env.BUCKET.resumeMultipartUpload(session.key,session.uploadId);
  obj=await upload.complete(b.parts.map(p=>({partNumber:p.partNumber,etag:p.etag})))
 }
 if(obj.size!==session.size){await removeMedia(env,session.key);fail(400,'The video upload was incomplete. Please try again.')}
 const old=await getSetting(env,setting);
 await setSetting(env,setting,session.key);
 if(old!==session.key)await removeMedia(env,old);
 try{await run(env,'DELETE FROM settings WHERE key=?',uploadSessionKey(b.id))}catch{console.warn('Unable to remove upload session')}
 return json({ok:true})
}
async function cancelHeaderUpload(req,env,url){
 const b=await body(req,url),session=await readUploadSession(env,b.id);
 if(session){
  const keys=[await getSetting(env,'hero_video'),await getSetting(env,'hero_video_mobile')];
  // Never delete a video that has already been published.
  if(!keys.includes(session.key)){
   const obj=await env.BUCKET.head(session.key);
   if(obj)await removeMedia(env,session.key);
   else try{await env.BUCKET.resumeMultipartUpload(session.key,session.uploadId).abort()}catch{console.warn('Upload already expired or aborted')}
  }
  await run(env,'DELETE FROM settings WHERE key=?',uploadSessionKey(b.id))
 }
 return json({ok:true})
}
async function uploadEventPoster(req,env,url){
 const {form,file}=await uploadForm(req,url,MAX_IMAGE);
 const eventId=id(Number(form.get('id'))),kind=validateFile(file,true,false);
 const alt=field(form.get('alt_text'),'alternative text',500),credit=field(form.get('credit'),'credit',200);
 if(!await first(env,'SELECT id FROM events WHERE id=?',eventId))fail(404,'Event not found.');
 const setting='event_poster:'+eventId,old=await getSetting(env,setting);
 const key='event-poster-'+crypto.randomUUID()+'.'+kind.ext;
 await putMedia(env,key,file);
 try{
  const statement=(k,v)=>env.DB.prepare("INSERT INTO settings(key,value) SELECT ?,? FROM events WHERE id=? ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(k,v,eventId);
  const [result]=await env.DB.batch([statement(setting,key),statement('media_alt:'+key,alt),statement('media_credit:'+key,credit),...mediaMetadataDelete(env,old)]);
  if(!result.meta?.changes)fail(404,'Event not found.');
 }catch(err){await removeMedia(env,key);throw err}
 await removeMedia(env,old);
 return json({ok:true,poster_key:key})
}
async function removeEventPoster(env,eventId){
 const setting='event_poster:'+id(eventId),old=await getSetting(env,setting);
 await env.DB.batch([env.DB.prepare('DELETE FROM settings WHERE key=?').bind(setting),...mediaMetadataDelete(env,old)]);
 await removeMedia(env,old)
}
async function bundledMedia(req,env){
 const asset=await env.ASSETS.fetch(new Request(new URL('/header.mp4',req.url)));
 if(!asset.ok)fail(404,'Video not found.');
 // Guarantee HTTP byte-range delivery even if the asset binding does not honour Range.
 const bytes=new Uint8Array(await asset.arrayBuffer()),size=bytes.length;
 let start=0,end=size-1,status=200;
 const range=req.headers.get('Range');
 if(range){
  const m=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(!m||(!m[1]&&!m[2]))return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
  if(m[1]){start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),size-1):size-1}
  else{const n=Number(m[2]);start=Math.max(0,size-n)}
  if(start>=size||start>end||!Number.isSafeInteger(start)||!Number.isSafeInteger(end))return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
  status=206;
 }
 const h=new Headers({'Content-Type':'video/mp4','Content-Length':String(end-start+1),'Accept-Ranges':'bytes','Cache-Control':'public, max-age=3600'});
 if(status===206)h.set('Content-Range','bytes '+start+'-'+end+'/'+size);
 return new Response(req.method==='HEAD'?null:bytes.subarray(start,end+1),{status,headers:h});
}
async function media(req,env,key){if(key==='header.mp4'){if(await heroVideo(env)!==key)fail(404,'Not found.');return bundledMedia(req,env)}if(!/^(photo|video|gallery-video|event-poster)-[0-9a-f-]{36}\.(jpg|png|gif|webp|mp4|webm)$/.test(key))fail(404,'Not found.');if(key.startsWith('photo-')||key.startsWith('gallery-video-')){if(!await first(env,'SELECT id FROM gallery WHERE object_key=?',key))fail(404,'Not found.')}else if(key.startsWith('event-poster-')){if(!await first(env,"SELECT e.id FROM events e JOIN settings p ON p.key=('event_poster:'||e.id) WHERE p.value=?",key))fail(404,'Not found.')}else if(await getSetting(env,'hero_video')!==key&&await mobileHeroVideo(env)!==key)fail(404,'Not found.');const obj=await env.BUCKET.get(key,req.headers.has('Range')?{range:req.headers}:{});if(!obj)fail(404,'Not found.');const h=new Headers();obj.writeHttpMetadata(h);h.set('ETag',obj.httpEtag);h.set('Accept-Ranges','bytes');h.set('Cache-Control','public, max-age=3600');let status=200;if(obj.range&&req.headers.has('Range')){const {offset,length}=obj.range;if(Number.isFinite(offset)&&Number.isFinite(length)){h.set('Content-Range','bytes '+offset+'-'+(offset+length-1)+'/'+obj.size);h.set('Content-Length',String(length));status=206}}if(status===200)h.set('Content-Length',String(obj.size));return new Response(req.method==='HEAD'?null:obj.body,{status,headers:h})}
function csvCell(v){let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
async function admin(req,env,url,path){
 const auth=await authorize(req,env);
 if(!auth.ok){
  console.warn('Admin authentication failed: '+auth.code);
  if(path==='/admin')return new Response('Admin access is restricted. Reference: '+auth.code+'. <a href="/">Return home</a>',{status:403,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Vary':'Cookie'}});
  return json({error:'Admin access is restricted. Reference: '+auth.code+'.'},403)
 }
 if(path==='/admin')return page(req,env,'/admin.html');
 const route=path.slice('/admin/api/'.length),m=req.method;
 if(route==='privacy'&&m==='GET')return json(await privacyPolicy(env));
 if(route==='maillist'&&m==='GET')return maillistStats(env);
 if(route==='maillist'&&m==='POST'){await body(req,url);await resetMaillistStats(env);return maillistStats(env)}
 if(route==='overview'&&m==='GET')return json({events:await query(env,eventSelect+' ORDER BY e.date,e.id'),gallery:await query(env,gallerySelect),subscribers:await query(env,'SELECT * FROM subscribers ORDER BY subscribed_at DESC'),resendContactsConfigured:resendContactsConfigured(env),video:await heroVideo(env),mobileVideo:await mobileHeroVideo(env),videoCrop:await heroCrop(env),logoEffect:await heroLogoEffect(env)});
 if(route==='export'&&m==='GET'){const rows=await query(env,'SELECT email,name,subscribed_at,consent FROM subscribers ORDER BY subscribed_at DESC');return new Response(['email,name,subscribed_at,consent',...rows.map(r=>[r.email,r.name,r.subscribed_at,r.consent].map(csvCell).join(','))].join('\r\n'),{headers:{'Content-Type':'text/csv','Content-Disposition':'attachment; filename="skydance-subscribers.csv"','Cache-Control':'no-store'}})}
 if(route==='video-upload/start'&&m==='POST')return beginHeaderUpload(req,env,url);
 if(route==='video-upload/part'&&m==='PUT')return uploadHeaderPart(req,env,url);
 if(route==='video-upload/finish'&&m==='POST')return finishHeaderUpload(req,env,url);
 if(route==='video-upload/cancel'&&m==='POST')return cancelHeaderUpload(req,env,url);
 if(route==='video'&&m==='POST'&&!req.headers.get('Content-Type')?.startsWith('multipart/form-data'))return uploadHeaderVideo(req,env,url);
 if((route==='gallery'||route==='video')&&m==='POST')return upload(req,env,url,route==='video');
 if(route==='event-poster'&&m==='POST')return uploadEventPoster(req,env,url);
 if(!['POST','PUT','DELETE'].includes(m))fail(405,'Method not allowed.');
 const b=await body(req,url,['privacy','gallery-order'].includes(route)?64000:16000);
 if(route==='privacy'&&m==='PUT'){
  const policy={title:field(b.title,'policy title',150,true),body:field(b.body,'privacy policy',20000,true)};
  await setSetting(env,'privacy_policy',JSON.stringify(policy));
  return json({ok:true})
 }
 if(route==='events'){
  if(m==='POST'){
   const result=await run(env,'INSERT INTO events(date,title,venue,location,time,tickets_url,notes) VALUES(?,?,?,?,?,?,?)',...eventValues(b));
   return json({ok:true,id:Number(result.meta.last_row_id)})
  }else if(m==='PUT'){
   const eventId=id(b.id),result=await run(env,'UPDATE events SET date=?,title=?,venue=?,location=?,time=?,tickets_url=?,notes=? WHERE id=?',...eventValues(b),eventId);
   if(!result.meta.changes)fail(404,'Event not found.');
   return json({ok:true,id:eventId})
  }else{
   const eventId=id(b.id),setting='event_poster:'+eventId,old=await getSetting(env,setting);
   await env.DB.batch([env.DB.prepare('DELETE FROM settings WHERE key=?').bind(setting),...mediaMetadataDelete(env,old),env.DB.prepare('DELETE FROM events WHERE id=?').bind(eventId)]);
   await removeMedia(env,old)
  }
 }
 else if(route==='event-poster'&&m==='PUT'){
  const key=await getSetting(env,'event_poster:'+id(b.id));
  if(!key)fail(404,'Event poster not found.');
  await env.DB.batch(mediaMetadata(env,key,field(b.alt_text,'alternative text',500),field(b.credit,'credit',200)))
 }
 else if(route==='event-poster'&&m==='DELETE')await removeEventPoster(env,b.id)
 else if(route==='gallery-order'&&m==='PUT'){
  if(!Array.isArray(b.ids)||b.ids.some(n=>!Number.isSafeInteger(n)||n<1)||new Set(b.ids).size!==b.ids.length)fail(400,'Invalid gallery order.');
  const current=await query(env,'SELECT id FROM gallery');
  const available=new Set(current.map(row=>row.id));
  if(b.ids.length!==available.size||b.ids.some(n=>!available.has(n)))fail(409,'The gallery has changed. Refresh the admin page and try again.');
  await setSetting(env,'gallery_order',JSON.stringify(b.ids));
 }
 else if(route==='gallery'){
  const item=await first(env,'SELECT object_key FROM gallery WHERE id=?',id(b.id));
  if(!item)fail(404,'Gallery item not found.');
  if(m==='PUT'){
   const alt=b.alt_text===undefined?undefined:field(b.alt_text,'alternative text',500),credit=b.credit===undefined?undefined:field(b.credit,'credit',200);
   await env.DB.batch([env.DB.prepare('UPDATE gallery SET caption=? WHERE id=?').bind(field(b.caption,'caption',250),b.id),...mediaMetadata(env,item.object_key,alt,credit)])
  }else if(m==='DELETE'){
   await env.DB.batch([env.DB.prepare('DELETE FROM gallery WHERE id=?').bind(b.id),...mediaMetadataDelete(env,item.object_key)]);await removeMedia(env,item.object_key)
  }else fail(405,'Method not allowed.')
 }
 else if(route==='logo-effect'&&m==='PUT'){
  if(!validLogoEffect(b))fail(400,'Invalid hero logo effect settings.');
  await setSetting(env,'hero_logo_effect',JSON.stringify(logoEffectFields(b)))
 }
 else if(route==='video-crop'&&m==='PUT'){
  if(!validCrop(b))fail(400,'Invalid crop settings.');
  await setSetting(env,'hero_crop',JSON.stringify({x:b.x,y:b.y,zoom:b.zoom}));
 }
 else if((route==='video'||route==='video-mobile')&&m==='DELETE'){const setting=videoSetting(route==='video-mobile'?'mobile':'desktop'),old=await getSetting(env,setting);await setSetting(env,setting,'none');await removeMedia(env,old)}
 else if(route==='subscribers-sync'&&m==='POST'){
  const address=email(b.email),item=await first(env,'SELECT email,name FROM subscribers WHERE email=?',address);
  if(!item)fail(404,'Subscriber not found.');
  if(!await syncSubscriber(env,address,item.name))fail(502,'Could not sync this subscriber. Check the Resend Contacts API key and try again.');
 }
 else if(route==='subscribers'){
  if(m==='POST'){
   if(b.consent!==true)fail(400,'Explicit consent is required.');
   const address=email(b.email),name=field(b.name,'name',201,true);
   if(address.endsWith('@gmail.co.uk'))fail(400,'Please check the Gmail address; Gmail addresses normally end in @gmail.com.');
   await run(env,'INSERT INTO subscribers(email,name,consent) VALUES(?,?,?) ON CONFLICT(email) DO NOTHING',address,name,consentText+' (added by administrator)');
   if(!await syncSubscriber(env,address,name))fail(502,'Subscriber saved locally, but Resend sync failed. Refresh the list and use Sync to Resend.');
  }else if(m==='PUT'){
   const address=email(b.email),name=field(b.name,'name',201,true);
   if(!await first(env,'SELECT email FROM subscribers WHERE email=?',address))fail(404,'Subscriber not found.');
   if(resendContactsConfigured(env)&&!await syncSubscriber(env,address,name,true))fail(502,'Could not update Resend. Please try again.');
   await run(env,'UPDATE subscribers SET name=? WHERE email=?',name,address);
  }else{
   const address=email(b.id);
   if(!await first(env,'SELECT email FROM subscribers WHERE email=?',address))fail(404,'Subscriber not found.');
   if(!await unsubscribeSubscriber(env,address))fail(502,'Cannot confirm the removal in Resend. Check the Contacts API key and try again.');
   await run(env,'DELETE FROM subscribers WHERE email=?',address)
  }
 }
 else fail(404,'Not found.');return json({ok:true})}
async function route(req,env){const u=new URL(req.url),p=u.pathname.replace(/\/+$/,'')||'/';if(p==='/admin'||p.startsWith('/admin/api/'))return admin(req,env,u,p);if(p==='/api/content'&&req.method==='GET')return content(env);if(p==='/api/maillist'&&req.method==='GET')return json({siteKey:turnstileConfigured(env)?env.TURNSTILE_SITE_KEY:null});if(p==='/api/maillist'&&req.method==='POST')return maillistSignup(req,env,u);if(p==='/api/contact'&&req.method==='POST')return contact(req,env,u);if(p.startsWith('/media/')&&['GET','HEAD'].includes(req.method))return media(req,env,p.slice(7));if(['GET','HEAD'].includes(req.method)){if(p==='/')return page(req,env,'/index.html');if(p==='/privacy')return privacyPage(req,env);if(p==='/maillist')return page(req,env,'/maillist.html');if(['/style.css','/main.js','/admin.js','/maillist.js','/skydance-logo.webp'].includes(p))return page(req,env,p)}return json({error:'Not found.'},404)}
export default{async fetch(req,env){let response;try{response=await route(req,env)}catch(err){if(!(err instanceof HttpError))console.error('Request failed:',err.message);response=json({error:err instanceof HttpError?err.message:'Service temporarily unavailable. Please try again.'},err.status||503)}const out=new Response(response.body,response);for(const [k,v] of Object.entries(headers))out.headers.set(k,v);return out}};
