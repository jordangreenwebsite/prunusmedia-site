(() => {
  const form=document.querySelector('.prunus-contact-form'),status=document.getElementById('prunus-enquiry-status');
  if(!form||!status)return;
  const button=form.querySelector('button[type=submit]');
  let id=null;
  function show(message){status.hidden=false;status.textContent=message;}
  if(new URLSearchParams(location.search).get('enquiry')==='sent')show('Thank you. Your enquiry has been received.');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(button.disabled)return;
    id=id||crypto.randomUUID();
    const data=new URLSearchParams(new FormData(form));data.set('external_id',id);
    if(!data.get('cf-turnstile-response')){show('Please complete the security check and try again. If it does not load, email contactprunusmedia@gmail.com.');return;}
    button.disabled=true;form.setAttribute('aria-busy','true');show('Sending your enquiry…');
    try{
      const response=await fetch(form.action,{method:'POST',body:data,headers:{accept:'application/json'},credentials:'omit'});
      const result=await response.json();
      if(!response.ok||!result.ok)throw Error(result.error||'Unable to send your enquiry.');
      form.reset();id=null;show('Thank you. Your enquiry has been received. We will be in touch soon.');
    }catch(error){show((error.message==='Failed to fetch'?'Unable to reach our enquiry service.':error.message)+' Please try again or email contactprunusmedia@gmail.com.');}
    finally{if(window.turnstile)try{window.turnstile.reset();}catch{}button.disabled=false;form.removeAttribute('aria-busy');}
  });
})();
