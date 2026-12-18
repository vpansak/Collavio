// Final app shell and Google-first account setup.
const priorHome = home;
const priorRoute = route;
window.removeEventListener('hashchange', priorRoute);
let discoverySource='search';
const leadSessions=new Map(),leadRequests=new Map();
function entrySource(){return location.hash==='#explore'?discoverySource:location.hash==='#categories'?'category':'feed'}
async function sendLeadActivity(handle,source,event,extra={}){
 const namespace=handle.startsWith('category:')?'public-categories':'public-creators',pathHandle=handle.startsWith('category:')?handle.slice(9):handle;
 const key=handle+':'+source;
 let token=leadSessions.get(key);
 if(!token){try{token=sessionStorage.getItem('creomela-visit:'+key)}catch{}}
 const result=await api('/'+namespace+'/'+encodeURIComponent(pathHandle)+'/activity',{method:'POST',signal:AbortSignal.timeout(3000),body:JSON.stringify({source,event,visitToken:token,...extra})});
 if(result.visitToken){token=result.visitToken;leadSessions.set(key,token);try{sessionStorage.setItem('creomela-visit:'+key,token)}catch{}}
 return token;
}
function leadActivity(handle,source,event,extra={}){const key=handle+':'+source;const task=(leadRequests.get(key)||Promise.resolve()).catch(()=>{}).then(()=>sendLeadActivity(handle,source,event,extra));leadRequests.set(key,task);return task}
collaborate=async function(id){
 try{const creator=await api('/creators/'+encodeURIComponent(id));const source=entrySource();await leadActivity(creator.handle,source,'contact_click').catch(()=>{});location.assign('/'+encodeURIComponent(creator.handle)+'?from='+source)}catch(error){toast(error.message)}
};
let setupValues = {}, setupStep = 0, authEmail = '', authSignup = false, setupEditing = false;

header = function() {
  if(user)queueMicrotask(updateNotificationIndicator);
  return `<header class="app-top"><a class="logo" href="#"><span class="brandmark" aria-hidden="true">CM</span><span class="wordmark">CreoMela</span></a><button class="notification-bell" aria-label="Notifications" onclick="openNotifications()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 20a2 2 0 0 0 4 0"/></svg><span class="notification-dot" hidden></span></button></header>`;
};
const navigationIcons={
 home:'<path d="M3 10.5 12 3l9 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5z"/><path d="M9 21v-7h6v7"/>',
 explore:'<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>',
 categories:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.7"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.7"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.7"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.7"/>',
 dashboard:'<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.5-4.1 3.4-6.5 7.5-6.5s7 2.4 7.5 6.5"/>'
};
bottom = function() {
 const current=location.hash;
 return `<nav class="app-navigation" aria-label="Main navigation">${[['','home','Home'],['explore','explore','Search'],['categories','categories','Category'],['dashboard','dashboard','Profile']].map(([hash,icon,label])=>{
  const active=current==='#'+hash || (hash==='dashboard'&&current==='#onboarding') || (!hash&&!current);
  return `<a href="#${hash}" ${hash==='explore'?'onclick="discoverySource=&#39;search&#39;;category=&#39;&#39;;query=&#39;&#39;"':''} ${active?'aria-current="page"':''}><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${navigationIcons[icon]}</svg></span><b>${label}</b></a>`;
 }).join('')}</nav>`;
};
footer = function() { return bottom(); };

function authScreen(signup = false, error = '') {
  authSignup=signup;
  $('#app').innerHTML=`<main class="account-page"><section class="account-card"><span class="account-symbol">CM</span><h1>${signup?'Create your creator account':'Log in to CreoMela'}</h1><p>${signup?'Continue with Google, then complete your creator profile.':'Your creators, your stories, your community.'}</p><button class="btn google-button social-provider" style="display:flex;align-items:center;justify-content:center;gap:10px;width:100%;margin:8px 0;min-height:44px" id="google-continue"><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.5-.1-3-.4-4.5H24v8.5h11a9.5 9.5 0 0 1-4.1 6.2v5.2h6.6c3.9-3.6 6.1-8.8 6.1-15.4z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.2c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8v5.4A20.4 20.4 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.6 27.4a12.1 12.1 0 0 1 0-7.8v-5.4H5.8a20.1 20.1 0 0 0 0 18.6l6.8-5.4z"/><path fill="#EA4335" d="M24 11.2c3 0 5.6 1 7.7 3l5.8-5.8A19.6 19.6 0 0 0 24 3.2 20.4 20.4 0 0 0 5.8 14.2l6.8 5.4c1.6-4.8 6.1-8.4 11.4-8.4z"/></svg> Continue with Google</button>${signup?'':`<p class="auth-divider">or log in with Instagram ID or email and password</p><form id="creator-password-login"><label for="login-identifier">Instagram ID or email</label><input id="login-identifier" name="identifier" required autocomplete="username" maxlength="254"><label for="login-password">Password</label><input id="login-password" name="password" type="password" required autocomplete="current-password" maxlength="72"><button class="btn" type="submit">Log in with password</button></form>`}<p class="error" id="form-error" role="alert">${esc(error)}</p><p class="auth-switch">${signup?'Already have an account?':'Don’t have an account?'} <button id="auth-switch">${signup?'Log in':'Create account'}</button></p></section></main>`;
  $('#auth-switch').onclick=()=>authScreen(!signup);
  if(!signup) $('#creator-password-login').onsubmit=async event=>{
    event.preventDefault();const button=event.target.querySelector('button');button.disabled=true;
    try{await api('/login',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(event.target)))});await refreshSession();location.hash='dashboard';await dashboard()}
    catch(error){$('#form-error').textContent=error.message;button.disabled=false}
  };
  $('#google-continue').onclick=async()=>{
    const button=$('#google-continue');button.disabled=true;
    try{const providers=await api('/auth/providers');if(!providers.google)throw Error('Google sign-in is temporarily unavailable. Please try again shortly.');location.assign('/api/auth/google?role=creator&intent='+(signup?'signup':'login'))}
    catch(error){$('#form-error').textContent=error.message;button.disabled=false}
  };
}

login = function(){closeModal();history.replaceState(null,'','/#login');authScreen(false)};
accountEntry = login;
register = function(){closeModal();authScreen(true)};

function setupField(name,label,type='text',required=false) {
  const value=setupValues[name] ?? '';
  return `<div><label for="setup-${name}">${label}${required?' *':''}</label><input id="setup-${name}" name="${name}" type="${type}" value="${esc(value)}" ${required?'required':''} ${name==='email'?'placeholder="xyz@example.com" autocomplete="off"':''} ${name==='username'?'maxlength="30" autocomplete="username" placeholder="Leave blank to use your Instagram username"':''} ${type==='number'?'min="0" step="1"':''} ${name==='age'?'max="120"':''}></div>`;
}
function setupSelect(name,label,values,required=true) {
  return `<div><label for="setup-${name}">${label}${required?' *':''}</label><select id="setup-${name}" name="${name}" ${required?'required':''}><option value="">Select ${label.toLowerCase()}</option>${values.map(v=>`<option value="${esc(v.code)}" ${setupValues[name]===v.code?'selected':''}>${esc(v.name)}</option>`).join('')}</select></div>`;
}
async function beginSetup(edit = false) {
  if(!user)return authScreen();
  try {setupValues=await api('/onboarding');if(!setupValues.country)setupValues.country='IN';if(!edit)setupValues.email='';setupStep=0;await setupScreen(edit)}catch(error){toast(error.message)}
}
async function setupScreen(edit = false) {
  setupEditing=edit;
  const creator=user.role==='creator';
  const countries=await api('/locations');
  const states=setupValues.country?await api('/locations?country='+encodeURIComponent(setupValues.country)):[];
  const locationFields=setupSelect('country','Country',countries)+setupSelect('state','State / region',states,states.length>0)+setupField('city','City','text',true);
  let fields;
  if(creator && setupStep===1) {
    fields='<div class="setup-social-pair">'+setupField('youtubeUrl','YouTube channel link (optional)','url')+setupField('youtubeSubscribers','Subscribers (optional)','number')+'</div><div class="setup-social-pair">'+setupField('facebookUrl','Facebook page link (optional)','url')+setupField('facebookFollowers','Followers (optional)','number')+'</div>';
  }else{
    fields=setupField('name',creator?'Full name':'Brand name','text',true)+(creator?setupField('username','Username (optional)','text')+setupField('instagramUrl','Instagram username or profile URL','text',true):'')+(creator?setupField('whatsapp','WhatsApp number','tel',true)+setupField('phone','Contact number','tel',true):setupField('phone','Brand contact number','tel',true)+setupField('whatsapp','WhatsApp number','tel',true))+setupField('email',setupValues.managedByAdmin?'Contact email (optional)':'Contact email','email',!setupValues.managedByAdmin)+(creator?setupField('age','Age','number',true):setupField('website','Brand website (optional)','url')+setupSelect('businessCategory','Brand category',[...allCategories.filter(name=>name!=='Other'),...(!allCategories.includes(setupValues.businessCategory)&&setupValues.businessCategory&&setupValues.businessCategory!=='Other'?[setupValues.businessCategory]:[]),'Other'].map(name=>({code:name,name})))+'<div id="custom-category-field" hidden>'+setupField('customCategory','Describe your category','text')+'</div>')+locationFields;
  }
  $('#app').innerHTML=header()+`<main class="account-page setup-page"><section class="account-card"><div class="profile-title"><span class="eyebrow">${creator?'CREATOR':'BRAND'} PROFILE${creator?` · ${setupStep+1} / 2`:''}</span><button class="icon-button" aria-label="Settings" onclick="openSettings()">⚙</button></div><h1>${setupStep?'Your social presence':'Make it yours'}</h1><p>${setupStep?'These details are optional. Leave any of them blank.':'Add your profile details.'}</p>${!setupStep?`<div class="setup-photo"><button class="profile-photo-button" type="button" aria-label="Change profile photo" onclick="changeProfilePhoto()">${avatarMarkup(setupValues.photoUrl,setupValues.name)}</button><button type="button" class="text-button" onclick="changeProfilePhoto()">${setupValues.photoUrl?'Change profile photo':'Add profile photo *'}</button></div>`:''}<form id="setup-form"><div class="setup-fields">${fields}</div><p class="error" id="form-error" role="alert"></p><div class="form-bottom">${creator && setupStep?'<button class="btn secondary" type="button" id="setup-back">Back</button>':''}<button class="btn" type="submit">${creator&&setupStep?'Finish profile':creator?'Continue':'Continue to browse'}</button></div></form></section></main>`+footer();
  if($('#setup-businessCategory')){const select=$('#setup-businessCategory'),custom=$('#setup-customCategory');const toggle=()=>{$('#custom-category-field').hidden=select.value!=='Other';custom.required=select.value==='Other';custom.maxLength=80};select.onchange=toggle;toggle()}
  if($('#setup-country'))$('#setup-country').onchange=async()=>{
    Object.assign(setupValues,Object.fromEntries(new FormData($('#setup-form'))));setupValues.state='';
    try { await setupScreen(edit);$('#setup-state')?.focus() } catch(error){$('#form-error').textContent=error.message}
  };
  if($('#setup-back'))$('#setup-back').onclick=()=>{Object.assign(setupValues,Object.fromEntries(new FormData($('#setup-form'))));setupStep=0;setupScreen(edit)};
  $('#setup-form').onsubmit=async event=>{
    event.preventDefault();Object.assign(setupValues,Object.fromEntries(new FormData(event.target)));
    if(!setupValues.photoUrl){$('#form-error').textContent='Upload a profile photo to continue.';return}
    if(creator && setupStep===0){setupStep=1;return setupScreen(edit)}
    if(!creator&&setupValues.businessCategory==='Other'){setupValues.businessCategory=String(setupValues.customCategory||'').trim();if(!setupValues.businessCategory){$('#form-error').textContent='Describe your category.';return}}
    const button=event.target.querySelector('[type=submit]');button.disabled=true;
    try{
      await api('/onboarding',{method:'POST',body:JSON.stringify(setupValues)});await refreshSession();
      const hash=creator?'dashboard':'explore';history.replaceState(null,'','/#'+hash);await route();
      if(creator && !edit)openPost();
    }catch(error){$('#form-error').textContent=error.message;button.disabled=false}
  };
}
function avatarMarkup(url,name) {
  return url?`<img class="profile-photo" src="${esc(url)}" alt="Profile photo">`:`<span class="profile-initial">${esc((name||'?').charAt(0).toUpperCase())}</span>`;
}
function changeProfilePhoto() {
  if(!user)return authScreen();
  modal('<h2>Profile photo</h2><form id="profile-photo-form"><label for="profile-photo-file">Choose a photo</label><input id="profile-photo-file" name="photo" type="file" accept="image/jpeg,image/png,image/webp" required><img id="profile-photo-preview" class="profile-photo-preview" alt="Selected photo preview" hidden><p class="tiny">JPG, PNG or WebP · Up to 3 MB. Your photo will be cropped to a square.</p><p class="error" id="photo-error" role="alert"></p><button type="submit" class="btn">Upload photo</button></form>');
  $('#profile-photo-file').onchange=event=>{
    const file=event.target.files[0];if(!file)return;
    const url=URL.createObjectURL(file);const preview=$('#profile-photo-preview');preview.onload=()=>URL.revokeObjectURL(url);preview.src=url;preview.hidden=false;
  };
  $('#profile-photo-form').onsubmit=async event=>{
    event.preventDefault();const button=event.target.querySelector('button');button.disabled=true;
    try {
      const file=$('#profile-photo-file').files[0];if(file.size>3*1024*1024)throw Error('Choose a photo up to 3 MB.');
      const response=await fetch('/api/profile-photo',{method:'POST',body:new FormData(event.target)});const result=await response.json();
      if(!response.ok)throw Error(result.error||'Photo upload failed. Please try again.');
      closeModal();
      if($('#setup-form')) {Object.assign(setupValues,Object.fromEntries(new FormData($('#setup-form'))),{photoUrl:result.photoUrl});await setupScreen(setupEditing)}
      else await dashboard();
      toast('Profile photo updated.');
    }catch(error){if($('#photo-error'))$('#photo-error').textContent=error.message;button.disabled=false}
  };
}
function openSettings() {
  if(!user)return authScreen();
  modal(`<div class="eyebrow">CREOMELA</div><h2>Settings</h2><div class="settings-options"><button class="btn secondary" id="edit-details">Edit profile</button>${user.role==='creator'?'<button class="btn secondary" id="connect-instagram">Connect Instagram</button>':''}<button class="btn secondary" id="settings-help">Need help</button><button class="btn secondary" id="settings-logout">Log out</button></div>`);
  $('#edit-details').onclick=()=>{closeModal();beginSetup(true)};
  if($('#connect-instagram'))$('#connect-instagram').onclick=async()=>{try{const result=await api('/auth/instagram/link',{method:'POST'});location.assign(result.url)}catch(error){toast(error.message)}};
  $('#settings-help').onclick=()=>{closeModal();location.hash='help'};
  $('#settings-logout').onclick=()=>logout();
}

dashboard = async function() {
  if(!user)return authScreen();
  if(user.onboardingRequired)return beginSetup();
  if(user.role==='admin') {
    await marketplaceDashboard();
    $('.dashboard')?.insertAdjacentHTML('afterbegin','<button class="icon-button profile-settings" aria-label="Settings" onclick="openSettings()">⚙</button>');
    return;
  }
  try {
    const details=await api('/onboarding');
    const posts=user.role==='creator'?await api('/posts?creator='+encodeURIComponent(user.id)):[];
    const creatorLink=user.role==='creator'?await api('/creator-link').catch(()=>null):null;
    const handle=creatorLink?.handle || (details.instagramUrl?new URL(details.instagramUrl).pathname.split('/').filter(Boolean)[0]:user.name);
    $('#app').innerHTML=header()+`<main class="social-feed own-profile"><div class="profile-title"><h1>${esc(handle)}</h1><button class="icon-button" aria-label="Settings" onclick="openSettings()">⚙</button></div><section class="profile-summary"><button class="profile-photo-button" aria-label="Change profile photo" onclick="changeProfilePhoto()">${avatarMarkup(details.photoUrl,user.name)}<span class="photo-badge" aria-hidden="true">＋</span></button><div><h2>${esc(user.name)}</h2><p>${user.role==='creator'?'Creator':'Brand'}${details.city?' · '+esc(details.city):''}</p><span>${user.role==='creator'?posts.length+(posts.length===1?' post':' posts'):esc(details.businessCategory||'')}</span></div></section><div class="profile-buttons"><button class="btn secondary" id="profile-edit">Edit profile</button>${user.role==='creator'?'<button class="btn" onclick="openPost()">＋ Post</button>':'<a class="btn" href="#explore">Browse creators</a>'}</div>${creatorLink?`<section class="bio-link-panel"><label for="creator-bio-link">Your bio link</label><div class="bio-link-row"><input id="creator-bio-link" readonly value="${esc(location.origin+creatorLink.path)}" aria-label="Your public creator link"><button class="btn secondary" id="copy-creator-link">Copy link</button><button class="btn secondary" id="share-creator-link">Share</button></div><p>Put this in your Instagram bio so brands can send you a requirement.</p></section>`:''}<div id="my-posts">${posts.length?posts.map(feedPost).join(''):user.role==='creator'?'<div class="empty"><b>Share your first post.</b>Add a video link to show your work.</div>':'<div class="empty"><b>Find your next creator.</b>Search by name, category or location.</div>'}</div></main>`+footer();
    $('#profile-edit').onclick=()=>beginSetup(true);
    if(creatorLink){$('#copy-creator-link').onclick=copyCreatorLink;$('#share-creator-link').onclick=shareCreatorLink;}
  }catch(error){toast(error.message)}
};

home = async function() {
  if(location.hash==='#explore')return searchScreen();
  await priorHome();
  $('.crew-local')?.remove();
  const empty=$('#social-posts .empty');if(empty)empty.innerHTML=`<span class="empty-feed-symbol" aria-hidden="true">▤</span><b>Your feed starts here</b><p>Discover creators and the stories they share.</p>${user?.role==='creator'?'<button class="btn" onclick="openPost()">Share your first video</button>':'<a class="btn secondary" href="#explore">Explore creators</a>'}`;
};
card = function(creator) {
  return `<article class="creator-result"><button class="creator-result-main" onclick="profile('${esc(creator.id)}')">${creator.image?`<img class="avatar" src="${photo(creator.image,100)}" alt="">`:`<span class="avatar avatar-initial" aria-hidden="true">${esc(creator.name.charAt(0).toUpperCase())}</span>`}<span><h3>${esc(creator.name)}</h3><small>@${esc(creator.handle)}</small><small>${esc([creator.city,creator.category].filter(Boolean).join(' · '))}</small></span></button><button class="btn secondary" onclick="collaborate('${esc(creator.id)}')">Contact</button></article>`;
};
profile = async function(id) {
  try {
    const [creator,posts]=await Promise.all([api('/creators/'+encodeURIComponent(id)),api('/posts?creator='+encodeURIComponent(id))]);
    leadActivity(creator.handle,entrySource(),'profile_open').catch(()=>{});
    modal(`<div class="profile-summary">${avatarMarkup(creator.image?.startsWith('/api/profile-photo/')?creator.image:null,creator.name)}<div><h2>${esc(creator.name)}</h2><p>@${esc(creator.handle)}</p><span>${esc([creator.city,creator.category].filter(Boolean).join(' · '))}</span></div></div><p>${esc(creator.about||'')}</p><button class="btn" onclick="collaborate('${esc(id)}')">Contact</button><h3>Posts</h3>${posts.length?posts.map(feedPost).join(''):'<p>No posts yet.</p>'}`,true);
  }catch(error){toast(error.message)}
};
let searchAbort=null,searchDebounce=null;
async function searchScreen() {
  searchAbort?.abort();clearTimeout(searchDebounce);
  const categoryBrowse=discoverySource==='category';
  $('#app').innerHTML=header()+`<main class="social-feed"><h1>${categoryBrowse?esc(category||'Category'):'Search'}</h1><form id="search-form"><label for="search" class="sr-only">Search creators</label><input id="search" type="search" autocomplete="off" placeholder="Search by name or username" value="${esc(query)}" aria-controls="feed"></form><p id="results" aria-live="polite">${categoryBrowse?'Finding creators…':'Type a name or username to find creators.'}</p><div id="feed" class="grid"></div></main>`+footer();
  let generation=0;
  const draw=async()=>{
    const term=$('#search')?.value.trim()||'';query=term;const current=++generation;
    searchAbort?.abort();
    if(!term&&!categoryBrowse){$('#results').textContent='Type a name or username to find creators.';$('#feed').innerHTML='';return}
    const params=new URLSearchParams({q:term,...(categoryBrowse?{category}: {suggest:'1'})});
    searchAbort=new AbortController();
    try{const rows=await api('/creators?'+params,{signal:searchAbort.signal});if(current!==generation||!$('#feed')||location.hash!=='#explore')return;creators=rows;$('#results').textContent=rows.length+(rows.length===1?' creator':' creators');$('#feed').innerHTML=rows.length?rows.map(card).join(''):'<div class="empty"><b>No matching creators.</b>Try another name or username.</div>'}catch(error){if(error.name!=='AbortError'&&current===generation&&$('#results'))$('#results').textContent='Search is unavailable. Please try again.'}
  };
  $('#search').oninput=()=>{clearTimeout(searchDebounce);searchAbort?.abort();generation++;if(!$('#search').value.trim()&&!categoryBrowse){query='';$('#results').textContent='Type a name or username to find creators.';$('#feed').innerHTML='';return}searchDebounce=setTimeout(draw,180)};
  $('#search-form').onsubmit=event=>{event.preventDefault();clearTimeout(searchDebounce);draw()};
  if(categoryBrowse||query)await draw();
}

async function copyCreatorLink() {
  const input=$('#creator-bio-link');
  try {await navigator.clipboard.writeText(input.value);toast('Link copied. Add it to your Instagram bio.');}
  catch {input.focus();input.select();if(document.execCommand('copy'))toast('Link copied.');else toast('Select and copy your link.');}
}
async function shareCreatorLink() {
  const url=$('#creator-bio-link').value;
  if(!navigator.share)return copyCreatorLink();
  try {await navigator.share({title:user.name+' · CreoMela',url})}catch(error){if(error.name!=='AbortError')copyCreatorLink()}
}
function inquiryValues(form){return {...Object.fromEntries(new FormData(form)),companySocials:form.querySelector('#inquiry-social-media')?.value==='yes'?[...form.querySelectorAll('.company-social-row')].map(row=>({platform:row.querySelector('select').value,url:row.querySelector('input').value})):[]}}
async function publicCreatorPage(handle,categoryName='') {
  const namespace=categoryName?'public-categories':'public-creators';
  const endpoint='/'+namespace+'/'+encodeURIComponent(categoryName||handle);
  const trackingHandle=categoryName?'category:'+categoryName:handle;
  const shell=header().replace('href="#"','href="/"');
  $('#app').innerHTML=shell+'<main class="public-creator-page"><p role="status">Loading creator…</p></main>';
  document.body.classList.add('public-creator-view');
  let creator;
  try {creator=await api(endpoint);}
  catch(error){$('.public-creator-page').innerHTML=`<section class="account-card"><h1>Creator link unavailable</h1><p>${esc(error.message)}</p><a class="btn secondary" href="/">Explore CreoMela</a></section>`;return;}
  document.title='Send a collaboration request · CreoMela';
  const avatar=creator.photoUrl?photo(creator.photoUrl):null;
  $('.public-creator-page').innerHTML=`<section class="inquiry-identity">${avatarMarkup(avatar,creator.name)}<div><span class="eyebrow">${categoryName?'CATEGORY REQUIREMENT':'WORK WITH'}</span><h1>${esc(creator.name)}</h1><p>${categoryName?'Find the right creator for your requirement':'@'+esc(creator.handle)}${creator.city?' · '+esc(creator.city):''}</p></div></section><section class="account-card inquiry-card"><h2>Tell us what you have in mind</h2><p>A short brief is enough to get started. No account needed.</p><form id="creator-inquiry"><p class="sr-only" id="draft-status" aria-live="polite"></p>${categoryName.toLowerCase()==='other'?'<label for="inquiry-category-description">Describe your category *</label><textarea id="inquiry-category-description" name="categoryDescription" maxlength="300" rows="2" required></textarea>':''}<label for="inquiry-company">Company / name <span>(optional)</span></label><input id="inquiry-company" name="companyName" maxlength="120" autocomplete="organization"><label for="inquiry-requirements">What video do you need? *</label><textarea id="inquiry-requirements" name="requirements" rows="3" maxlength="3000" placeholder="Your product, video idea and anything the creator should know" required></textarea><div class="inquiry-fields"><div><label for="inquiry-phone">Calling number *</label><input id="inquiry-phone" name="phone" type="tel" autocomplete="tel" maxlength="25" required></div><div><label for="inquiry-whatsapp">WhatsApp number *</label><input id="inquiry-whatsapp" name="whatsapp" type="tel" maxlength="25" required></div><div><label for="inquiry-email">Email *</label><input id="inquiry-email" name="email" type="email" autocomplete="email" maxlength="254" required></div><div><label for="inquiry-budget">Budget (₹) *</label><input id="inquiry-budget" name="budget" type="number" min="1" max="1000000000" step="1" placeholder="Your estimated budget" required></div></div><label for="inquiry-social-media">Are you on social media? <span>(optional)</span></label><select id="inquiry-social-media" name="hasSocialMedia"><option value="">Select an option</option><option value="yes">Yes</option><option value="no">No</option></select><div id="company-social-links" hidden><div id="company-social-rows"></div><button class="btn secondary" type="button" id="add-company-social">＋ Add link</button></div><label for="inquiry-website">Company website <span>(optional)</span></label><input id="inquiry-website" name="website" type="text" inputmode="url" maxlength="1000" placeholder="company.com"><label for="inquiry-more">More details <span>(optional)</span></label><textarea id="inquiry-more" name="additionalDetails" rows="5" maxlength="5000" placeholder="Anything else you would like us to know"></textarea><p class="error" id="inquiry-error" role="alert"></p><button class="btn" type="submit">Send requirement</button><p class="draft-save-caption">Incomplete forms are saved automatically.</p></form></section>`;
  const source=categoryName?'category':['bio','feed','category','search'].includes(new URLSearchParams(location.search).get('from'))?new URLSearchParams(location.search).get('from'):'bio';
  const visitReady=leadActivity(trackingHandle,source,'page_open').catch(()=>null);
  let started=false,draftTimer,draftQueue=Promise.resolve();
  const form=$('#creator-inquiry');
  const addSocialRow=()=>{const list=$('#company-social-rows');if(list.children.length>=20)return;const row=document.createElement('div');row.className='company-social-row';row.innerHTML=`<label>Platform<select aria-label="Social media platform">${['Instagram','Facebook','YouTube','Other'].map(p=>`<option>${p}</option>`).join('')}</select></label><label>Link<input type="text" inputmode="url" maxlength="1000" placeholder="https://…" aria-label="Company social media link" required></label><button type="button" class="text-button remove-company-social" aria-label="Remove social link">Remove</button>`;list.append(row);row.querySelector('button').onclick=()=>{row.remove();if(!list.children.length)addSocialRow();$('#add-company-social').disabled=list.children.length>=20;form.dispatchEvent(new Event('input',{bubbles:true}))};$('#add-company-social').disabled=list.children.length>=20;row.querySelector('input').focus()};
  $('#inquiry-social-media').onchange=()=>{const yes=$('#inquiry-social-media').value==='yes';$('#company-social-links').hidden=!yes;if(yes&&!$('#company-social-rows').children.length)addSocialRow();$('#company-social-rows').querySelectorAll('input').forEach(input=>{input.required=yes;input.disabled=!yes});form.dispatchEvent(new Event('input',{bubbles:true}))};
  $('#add-company-social').onclick=()=>{addSocialRow();form.dispatchEvent(new Event('input',{bubbles:true}))};
  const saveDraft=()=>{const draft=inquiryValues(form);draftQueue=draftQueue.catch(()=>{}).then(async()=>{const token=await visitReady;if(!token)return;await leadActivity(trackingHandle,source,'draft',{consent:true,draft});if($('#draft-status')){$('#draft-status').textContent='Draft saved.';$('#draft-status').classList.add('sr-only')}}).catch(()=>{if($('#draft-status')){$('#draft-status').textContent='Draft could not be saved. You can still submit your requirement.';$('#draft-status').classList.remove('sr-only')}})};
  form.addEventListener('input',()=>{if(!started){started=true;visitReady.then(token=>token&&leadActivity(trackingHandle,source,'form_start')).catch(()=>{})}clearTimeout(draftTimer);draftTimer=setTimeout(saveDraft,500)});
  form.addEventListener('focusout',()=>{if(started){clearTimeout(draftTimer);saveDraft()}});
  const flushDraft=()=>{if(!form.isConnected||!started)return;const visitToken=leadSessions.get(trackingHandle+':'+source);if(!visitToken)return;const body=JSON.stringify({event:'draft',visitToken,consent:true,draft:inquiryValues(form)});navigator.sendBeacon('/api'+endpoint+'/activity',new Blob([body],{type:'application/json'}))};
  window.addEventListener('pagehide',flushDraft,{once:true});
  $('#creator-inquiry').onsubmit=async event=>{
    event.preventDefault();const button=event.target.querySelector('[type=submit]');button.disabled=true;button.textContent='Sending…';
    try {
      clearTimeout(draftTimer);await draftQueue;const visitToken=await visitReady;await leadActivity(trackingHandle,source,'submit_attempt').catch(()=>{});
      const result=await api(endpoint+'/inquiries',{method:'POST',body:JSON.stringify({...inquiryValues(event.target),creatorId:creator.id,visitToken,source})});
      $('.inquiry-card').innerHTML=`<div class="inquiry-success" role="status"><span aria-hidden="true">✓</span><h2>Requirement received</h2><p>Your requirement has been saved with the CreoMela team.</p><p class="tiny">Reference: ${esc(result.reference)}</p><a href="${esc(result.whatsappUrl)}" class="btn">Open WhatsApp</a><p class="tiny">Your request is saved. Tap Send in WhatsApp to share it with our team.</p><a href="/" class="text-button">Explore creators</a></div>`;
      await leadActivity(trackingHandle,source,'whatsapp_open').catch(()=>{});
      leadSessions.delete(trackingHandle+':'+source);try{sessionStorage.removeItem('creomela-visit:'+trackingHandle+':'+source)}catch{}
      location.assign(result.whatsappUrl);
    }catch(error){$('#inquiry-error').textContent=error.message;button.disabled=false;button.textContent='Send requirement'}
  };
}

route = async function() {
  document.body.classList.remove('public-creator-view');
  feedVideoObserver?.disconnect();
  creatorGridObserver?.disconnect();
  document.querySelectorAll('video.native-video').forEach(video=>video.pause());
  try {
    const publicMatch=location.pathname.match(/^\/([a-z0-9._]{1,30})\/?$/i);
    if(publicMatch)return publicCreatorPage(publicMatch[1]);
    if(location.hash.startsWith('#auth-error=')){
      const code=location.hash.slice(12);history.replaceState(null,'','/#dashboard');
      if(['registered-creator','registered-business','business-account'].includes(code)){
        const business=code!=='registered-creator';authScreen(false);
        modal(`<h2>Account already created</h2><p>${business?'You are already registered as a business. Businesses can send requirements without an account.':'You are already registered as a creator. Log in with Google to open your existing profile.'}</p><button class="btn" id="registered-account-action">${business?'Send a requirement':'Log in'}</button>`);
        $('#registered-account-action').onclick=()=>{closeModal();if(business){location.hash='categories';categoryPage()}else authScreen(false)};return;
      }
      const messages={'instagram-not-configured':'Instagram login is not configured yet.','instagram-existing':'This username already has an account. Log in with your existing password and connect Instagram in Settings.','instagram-conflict':'Instagram could not be linked to this account.','instagram-cancelled':'Instagram login was cancelled.','instagram-failed':'Instagram login failed. Please try again.','account-exists':'Your account already exists. Continue with Google to log in.','inactive-account':'This account is not active.','cancelled':'Google sign-in was cancelled.','not-configured':'Google sign-in is temporarily unavailable.'};
      return authScreen(false,messages[code]||'Google sign-in could not be completed. Please try again.');
    }
    if(location.hash.startsWith('#creator/'))return creatorPostsPage(decodeURIComponent(location.hash.slice(9)));
    if(location.hash.startsWith('#category/'))return publicCreatorPage('',decodeURIComponent(location.hash.slice(10)));
    if(location.hash==='#notifications')return notificationsPage();
    if(location.hash==='#help')return helpPage();
    if(location.hash==='#onboarding')return beginSetup();
    if(location.hash.startsWith('#dashboard') || location.hash==='#profile')return dashboard();
    if(location.hash==='#categories')return categoryPage();
    if(location.hash==='#explore')return searchScreen();
    await home();
  }catch(error){toast(error.message)}
};
window.addEventListener('hashchange',()=>{closeModal();route()});

// Public creator profiles show compact post previews without ratings or reviews.
profile = function(uid){location.hash='creator/'+encodeURIComponent(uid)};
let creatorProfilePosts=[],creatorGridObserver;
function openCreatorPost(index){
 const post=creatorProfilePosts[index];if(!post)return;
 modal(`<div class="creator-post-view">${feedPost(post)}</div>`,true);
}
function creatorPostTile(post,index){
 let thumbnail='';if(post.type==='YouTube'){try{const id=new URL(post.embed).pathname.split('/').pop();if(/^[A-Za-z0-9_-]{11}$/.test(id))thumbnail='https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'}catch{}}
 const preview=thumbnail?`<img src="${esc(thumbnail)}" alt="" loading="lazy" onerror="this.hidden=true">`:post.type==='Direct video'?`<video src="${esc(post.embed)}" muted playsinline preload="metadata" tabindex="-1" aria-hidden="true"></video>`:`<iframe src="${esc(post.embed)}" title="Post preview" loading="lazy" tabindex="-1" aria-hidden="true" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
 return `<div class="creator-post-tile">${preview}<button type="button" onclick="openCreatorPost(${index})" aria-label="Open post ${index+1} by ${esc(post.name)}"><span aria-hidden="true">▷</span></button></div>`;
}
async function creatorPostsPage(uid){
 const [creator,posts]=await Promise.all([api('/creators/'+encodeURIComponent(uid)),api('/posts?creator='+encodeURIComponent(uid))]);
 creatorProfilePosts=posts;
 $('#app').innerHTML=header()+`<main class="social-feed creator-posts-page"><div class="profile-summary">${creator.image?`<img class="profile-photo" src="${photo(creator.image,150)}" alt="">`:`<span class="profile-initial" aria-hidden="true">${esc(creator.name.charAt(0))}</span>`}<div class="creator-public-details"><div class="creator-name-row"><h1>${esc(creator.name)} ${verificationBadge(creator.reviewBadge)}</h1><button class="btn" id="creator-connect">Connect</button></div><p>@${esc(creator.handle)}</p></div></div><h2>Posts</h2><div id="creator-posts" class="creator-post-grid">${posts.length?posts.map(creatorPostTile).join(''):'<p class="empty">No posts yet.</p>'}</div></main>`+footer();
 $('#creator-connect').onclick=()=>collaborate(uid);
 creatorGridObserver=new ResizeObserver(entries=>entries.forEach(({target,contentRect})=>target.style.setProperty('--preview-scale',contentRect.width/320)));
 document.querySelectorAll('.creator-post-tile').forEach(tile=>creatorGridObserver.observe(tile));
}

const signedOutKey='creomela-signed-out';
function markSignedOut(){
 try{sessionStorage.setItem(signedOutKey,'1');localStorage.setItem(signedOutKey,String(Date.now()))}catch{}
}
function signedOut(){try{return sessionStorage.getItem(signedOutKey)==='1'}catch{return false}}
const refreshAuthenticatedSession=refreshSession;
refreshSession=async function(){
 await refreshAuthenticatedSession();
 if(user){try{sessionStorage.removeItem(signedOutKey)}catch{}}
};
async function endAllSessions(){
 await api('/admin/logout',{method:'POST'});
 await api('/logout',{method:'POST'});
 markSignedOut();
 user=null;saved=[];dashboardData=null;setupValues={};setupStep=0;authEmail='';
 closeModal();
}
logout=async function(){
 try{await endAllSessions();location.replace('/#login')}catch(error){toast(error.message)}
};
const customerRouteWithNavigation=route;
route=async function(){
 if(location.pathname==='/' && (location.hash==='#login' || (signedOut()&&!user&&!location.hash.startsWith('#auth-error=')))){
  if(location.hash!=='#login')history.replaceState(null,'','/#login');
  return authScreen(false);
 }
 return customerRouteWithNavigation();
};
window.addEventListener('pagehide',()=>{
 if(user||location.pathname==='/admin'){
  $('#app').innerHTML='';closeModal();
 }
});
window.addEventListener('pageshow',async event=>{
 if(!event.persisted)return;
 user=null;saved=[];dashboardData=null;
 try{
  if(location.pathname!=='/admin')await refreshSession();
  await route();
 }catch{authScreen(false)}
});
window.addEventListener('storage',event=>{
 if(event.key!==signedOutKey||!event.newValue)return;
 try{sessionStorage.setItem(signedOutKey,'1')}catch{}
 user=null;saved=[];dashboardData=null;closeModal();
 location.replace(location.pathname==='/admin'?'/admin':'/#login');
});

function helpPage(){
 if(!user)return authScreen(false);
 const faqs=[
  ['How do I change my profile?','Open Profile, then Settings and Edit profile. You can update your details there.'],
  ['How do I recover my login?','If you use Google, recover access through your Google account. For a CreoMela password, contact support.'],
  ['How do I add a post?','Open your profile and use the option to add a post. Choose the platform and enter the public video link.'],
  ['Where can I get help with an inquiry?','Contact support and describe the inquiry issue.']
 ];
 $('#app').innerHTML=`<main class="help-page"><div class="help-top"><button class="help-back" id="help-back" type="button">← Back to profile</button><span>CreoMela Support</span></div>
 <section class="help-intro"><div class="eyebrow">HELP CENTER</div><h1>Need help?</h1><p>Manage your account and find support.</p></section>
 <section class="help-section"><h2>Account and login</h2><div class="help-faq"><details><summary>Login details</summary><p>Use your registered email or Instagram ID and CreoMela password. Google login is also available.</p></details><details><summary>Forgot your password?</summary><p>Contact support below for help recovering your CreoMela account. Google account recovery is managed by Google.</p></details></div></section>
 <section class="help-section"><h2>Profile</h2><div class="help-faq"><details><summary>Profile details</summary><p>Open Profile, then Settings and Edit profile to update your details.</p></details><details><summary>Posts and inquiries</summary><p>Manage your posts in Profile. For inquiry issues, contact support below.</p></details></div></section>
 ${user.role==='creator'?`<section class="help-section"><h2>Get verified</h2><p>Request a review of your CreoMela profile. The admin team will review your request and assign a badge if approved.</p><p class="tiny">Submit photos for manual review. DigiLocker is not connected.</p><button class="btn" id="request-verification" disabled>Loading status…</button><p id="verification-status" role="status"></p></section>`:''}
 <section class="help-section" id="help-contact"><h2>Contact support</h2><p>Open an email draft to the CreoMela team.</p><form id="help-form"><label for="help-topic">What do you need help with?</label><select id="help-topic"><option>Account and login</option><option>Profile and posts</option><option>Inquiries and collaborations</option><option>Something else</option></select><label for="help-message">Describe the issue</label><textarea id="help-message" required maxlength="3000" rows="5" placeholder="Avoid including passwords or codes."></textarea><button class="btn" type="submit">Open email draft ↗</button></form></section>
 <section class="help-section"><h2>Common questions</h2><div class="help-faq">${faqs.map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div></section></main>`;
 $('#help-back').onclick=()=>{location.hash='dashboard'};
 $('#help-form').onsubmit=event=>{event.preventDefault();const topic=$('#help-topic').value,message=$('#help-message').value.trim();if(message)location.href='mailto:infoo.alok@gmail.com?subject='+encodeURIComponent('CreoMela support · '+topic)+'&body='+encodeURIComponent(message)};
 const button=$('#request-verification'),status=$('#verification-status');
 if(button){
  const show=r=>{button.disabled=r.status==='approved'||r.status==='pending'&&r.hasSubmission;button.textContent=r.status==='pending'?(r.hasSubmission?'Review pending':'Complete verification form'):r.status==='approved'?'Profile reviewed':'Request profile review';status.textContent=r.status==='rejected'?'Your previous request was declined. You can request another review.':r.status==='pending'?(r.hasSubmission?'Your request is with the admin team.':'Complete your photos and contact details to send your request for review.'):r.status==='approved'?'Your profile review is approved.':''};
  api('/verification').then(show).catch(e=>{status.textContent=e.message});
  button.onclick=()=>openVerificationForm(show,status,button);
 }
}

function openNotifications(){if(!user){login();return}location.hash='notifications'}
async function updateNotificationIndicator(){
 const dot=$('.notification-dot');if(!dot||!user)return;
 try{const rows=await api('/notifications');if(dot.isConnected)dot.hidden=!rows.some(n=>!n.read)}catch{}
}
async function notificationsPage(){
 if(!user)return authScreen(false);
 $('#app').innerHTML=`<main class="help-page notification-page"><div class="help-top"><button class="help-back" id="notification-back">← Back</button><span>CreoMela</span></div><section class="help-intro"><div class="eyebrow">YOUR ACCOUNT</div><h1>Notifications</h1><p>Updates related to your CreoMela account.</p></section><div id="notification-list" role="status">Loading notifications…</div></main>`;
 $('#notification-back').onclick=()=>{location.hash='dashboard'};
 const list=$('#notification-list');
 try{const rows=await api('/notifications');if(!list.isConnected)return;
  list.innerHTML=rows.length?rows.map(n=>`<article class="notification-item ${n.read?'':'unread'}"><p>${esc(n.message)}</p><small>${esc(n.created||'')}</small></article>`).join(''):'<p class="empty">No notifications yet.</p>';
  if(rows.some(n=>!n.read))await api('/notifications/read',{method:'POST'});
 }catch(e){if(list.isConnected)list.textContent=e.message}
}

async function verificationImage(file){
 if(!file||!['image/jpeg','image/png'].includes(file.type)||file.size>15000000)throw Error('Choose a JPG or PNG under 15 MB.');
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  const scale=Math.min(1,1800/Math.max(img.width,img.height)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  for(const q of [.92,.84,.74,.62,.5]){const data=canvas.toDataURL('image/jpeg',q);if(data.length<860000)return data}
  throw Error('Image is too large. Choose a smaller clear photo.');
 }finally{URL.revokeObjectURL(url)}
}
function openVerificationForm(show,status,button){
 modal('<div class="eyebrow">PROFILE REVIEW</div><h2>Get verified</h2><p>Submit clear photos for a manual admin review. This is not DigiLocker verification.</p><form id="verification-form"><label>Full name as on document</label><input name="legalName" required maxlength="120" autocomplete="name"><label>Your clear face photo</label><input name="portrait" type="file" accept="image/jpeg,image/png" required><label>Document type</label><select name="documentType" required><option value="">Select document</option><option>Aadhaar (masked)</option><option>PAN (number masked)</option><option>Driving licence</option><option>Voter ID</option><option>Passport</option></select><label>Clear document photo</label><input name="document" type="file" accept="image/jpeg,image/png" required><p class="tiny">Keep name and photo visible. Mask ID numbers, QR codes, address and other unnecessary details before uploading. Use masked Aadhaar only.</p><label>Instagram profile link</label><input name="instagram" type="url" placeholder="https://www.instagram.com/username/" required><label>Contact email</label><input name="email" type="email" maxlength="254" required><label>WhatsApp number</label><input name="whatsapp" type="tel" placeholder="+91" required><label><input name="nameMatch" type="checkbox" required> My name and face match the document photo.</label><label><input name="consent" type="checkbox" required> I agree to share these images privately with CreoMela admins for review. Images are deleted after a decision.</label><p id="verification-error" class="error" role="alert"></p><button class="btn" type="submit">Submit for review</button></form>',true);
 const form=$('#verification-form');
 form.onsubmit=async e=>{
  e.preventDefault();const submit=form.querySelector('button[type=submit]'),err=$('#verification-error');submit.disabled=true;
  try{
   const fd=new FormData(form),body={legalName:fd.get('legalName'),documentType:fd.get('documentType'),instagram:fd.get('instagram'),email:fd.get('email'),whatsapp:fd.get('whatsapp'),nameMatch:fd.has('nameMatch'),consent:fd.has('consent')};
   body.portrait=await verificationImage(fd.get('portrait'));body.document=await verificationImage(fd.get('document'));
   const result=await api('/verification',{method:'POST',body:JSON.stringify(body)});closeModal();show(result);
  }catch(error){err.textContent=error.message;submit.disabled=false}
 };
}
