const form=document.querySelector('#maillist-form'),button=form.querySelector('button[type=submit]'),statusBox=document.querySelector('#maillist-message');
let widgetId=null,token='',busy=false;
function status(text,error=false){statusBox.textContent=text;statusBox.classList.toggle('error',error)}
function enabled(){button.disabled=busy||!token}
function invalidate(){token='';enabled()}
function resetVerification(){invalidate();try{if(widgetId!==null)window.turnstile.reset(widgetId)}catch{status('Security check could not load. Please refresh and try again.',true)}}
async function setup(){
 try{
  const response=await fetch('/api/maillist',{cache:'no-store'}),config=await response.json();
  if(!response.ok||!config.siteKey)throw Error('Security check is unavailable. Please try again later.');
  window.skydanceMaillistReady=()=>{
   try{
    widgetId=window.turnstile.render('#maillist-verification',{sitekey:config.siteKey,action:'maillist',theme:'dark',appearance:'interaction-only',size:'flexible',callback:value=>{token=value;enabled()},'expired-callback':invalidate,'timeout-callback':invalidate,'error-callback':()=>{invalidate();status('Security check could not load. Please refresh and try again.',true)}});
   }catch{invalidate();status('Security check could not load. Please refresh and try again.',true)}
  };
  const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?onload=skydanceMaillistReady&render=explicit';script.async=true;script.onerror=()=>{invalidate();status('Security check could not load. Please refresh and try again.',true)};document.head.append(script)
 }catch(err){status(err.message||'Security check is unavailable. Please try again later.',true)}
}
form.addEventListener('submit',async event=>{
 event.preventDefault();if(busy)return;
 if(!token){status('Please complete the security check.',true);return}
 busy=true;enabled();status('Signing up…');
 try{
  const payload={first_name:form.elements.first_name.value,last_name:form.elements.last_name.value,email:form.elements.email.value,website:form.elements.website.value,consent:true,turnstile_token:token};
  const response=await fetch('/api/maillist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),data=await response.json();
  if(!response.ok||!data.ok)throw Error(data.error||'Unable to sign up.');
  form.reset();status([data.message,data.warning].filter(Boolean).join(' '));form.elements.first_name.focus()
 }catch(err){status(err.message||'Unable to sign up. Please try again.',true)}
 finally{busy=false;resetVerification();enabled()}
});
setup();
