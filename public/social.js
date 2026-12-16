// Link-based feed. Media stays with its original provider.
const marketplaceHome = home;
const marketplaceRegister = register;
const marketplaceDashboard = dashboard;
const marketplaceProfile = profile;
let countries = [];
let creatorSignupStep = 0;
for(const name of ['Hotel','Resort','Club','Music','Sports','Art','Automobile','Real Estate','Health','Pets','Parenting','Finance','Books','Local Business']) if(!allCategories.includes(name)) allCategories.push(name);

function locationSelect(name, label, values, required = true) {
  return `<div><label for="f-${name}">${label}${required?' *':''}</label><select id="f-${name}" name="${name}" ${required?'required':''}><option value="">Select ${label.toLowerCase()}</option>${values.map(v=>`<option value="${esc(v.code)}" ${registration[name]===v.code?'selected':''}>${esc(v.name)}</option>`).join('')}</select></div>`;
}

register = async function(role) {
  if (role !== 'creator') return marketplaceRegister(role);
  registration = {};
  regRole = role;
  creatorSignupStep = 0;
  try { countries = await api('/locations'); await creatorSignup(); }
  catch(error) { toast(error.message); }
};

async function creatorSignup() {
  const states = registration.country ? await api('/locations?country='+encodeURIComponent(registration.country)) : [];
  const fields = creatorSignupStep === 0
    ? field('name','Full name','text',true)+field('instagramUrl','Instagram profile URL','url',true)+field('whatsapp','WhatsApp number','tel',true)+field('phone','Phone number','tel',true)+field('email','Email ID','email',true)+locationSelect('country','Country',countries)+locationSelect('state','State / region',states,states.length>0)+field('city','City — type your city','text',true)+field('dob','Date of birth','date',true)
    : field('password','Password (at least 10 characters)','password',true)+field('confirmPassword','Confirm password','password',true);
  modal(`<div class="eyebrow">CREATE ID AS CREATOR · ${creatorSignupStep+1} / 2</div><h2>${creatorSignupStep?'Secure your account':'Join CreoMela'}</h2><form id="creator-signup"><div class="signup-fields">${fields}</div>${creatorSignupStep?'<label class="check"><input type="checkbox" name="terms" required> I accept the terms and privacy policy.</label><p class="tiny">Continue saves your account and opens WhatsApp to the CreoMela admin with your application and the details you entered, including date of birth. Your password is never included. Review the message and press Send in WhatsApp. Your account is active immediately.</p>':''}<p class="error" id="form-error" role="alert"></p><div class="form-bottom">${creatorSignupStep?'<button type="button" class="btn secondary" id="signup-back">Back</button>':''}<button class="btn" type="submit">Continue</button></div></form>`,true);
  if ($('#f-dob')) $('#f-dob').max = new Date().toISOString().slice(0,10);
  if ($('#f-country')) $('#f-country').onchange = async () => {
    Object.assign(registration,Object.fromEntries(new FormData($('#creator-signup'))));
    registration.state='';
    try { await creatorSignup(); } catch(error) { $('#form-error').textContent=error.message; }
  };
  if ($('#signup-back')) $('#signup-back').onclick=()=>{creatorSignupStep=0;creatorSignup()};
  $('#creator-signup').onsubmit=async event=>{
    event.preventDefault();
    Object.assign(registration,Object.fromEntries(new FormData(event.target)));
    if (!creatorSignupStep) { creatorSignupStep=1; return creatorSignup(); }
    if (registration.password !== registration.confirmPassword) { $('#form-error').textContent='Passwords do not match.'; return; }
    const button=event.target.querySelector('[type=submit]');
    button.disabled=true;
    try {
      const result=await api('/register',{method:'POST',body:JSON.stringify({...registration,role:'creator',terms:true})});
      registration={};
      closeModal();
      await refreshSession();
      location.hash='dashboard';
      await dashboard();
      if(result.whatsappUrl) location.assign(result.whatsappUrl);
    } catch(error) { if($('#form-error')) $('#form-error').textContent=error.message;button.disabled=false; }
  };
}

function accountEntry() {
  modal('<h2>Your CreoMela profile</h2><p>Create an ID or sign in to your existing account.</p><div class="account-options"><button class="btn" onclick="register(\'creator\')">Create ID as Creator</button><button class="btn secondary" onclick="register(\'brand\')">Create ID as Brand</button><button class="btn secondary" onclick="login()">Log in</button></div>');
}

bottom = function() { return `<nav class="bottom-nav" aria-label="Main navigation"><button onclick="location.hash=''" class="${!location.hash?'active':''}"><span>⌂</span>Home</button><button onclick="location.hash='explore'"><span>⌕</span>Search</button><button onclick="location.hash='categories'"><span>▦</span>Category</button><button onclick="${user?"location.hash='dashboard'":"accountEntry()"}"><span>♙</span>Profile</button></nav>`; };

function postInquiryMailto(post){
 const subject=('More inquiry about this post · @'+post.handle).replace(/[\r\n]/g,' ');
 const body=['Hello CreoMela team,','I would like more information about this post.','',`Creator: ${post.name}`,`Username: @${post.handle}`,`Platform: ${post.type}`,`Post link: ${post.url}`,`Creator profile: ${location.origin}/${encodeURIComponent(post.handle)}`,'','My requirement: '].join('\n');
 return 'mailto:infoo.alok@gmail.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
}
function postSourceBadge(post){
 if(post.type==='Direct video')return '';
 if(post.type==='Instagram'){
  let url,label;
  try{const profile=new URL(post.instagramUrl);if(profile.protocol!=='https:'||!['www.instagram.com','instagram.com'].includes(profile.hostname))throw Error();url=profile.href;label='@'+profile.pathname.split('/').filter(Boolean)[0]}
  catch{try{const source=new URL(post.url);if(source.protocol!=='https:'||!['www.instagram.com','instagram.com'].includes(source.hostname))throw Error();url=source.href;label='Open post'}catch{return ''}}
  return `<a class="niche post-source-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
 }
 return `<span class="niche">${esc(post.type)}</span>`;
}
function feedPost(post) {
  return `<article class="social-post" data-platform="${esc(post.type)}"><div class="post-author">${post.image?`<img class="avatar" src="${photo(post.image,100)}" alt="">`:`<span class="avatar avatar-initial" aria-hidden="true">${esc(post.name.charAt(0).toUpperCase())}</span>`}<button onclick="profile('${esc(post.creator_id)}')"><strong>${esc(post.name)}</strong><small>@${esc(post.handle)}</small></button>${postSourceBadge(post)}</div>${post.type==='Direct video'?`<video class="post-video native-video" src="${esc(post.embed)}" playsinline preload="metadata" loop onloadedmetadata="prepareFeedVideo(this)" onpause="this.setAttribute('aria-label','Play video')" tabindex="0" role="button" aria-label="Play video" onclick="toggleFeedVideo(this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleFeedVideo(this)}" onerror="this.hidden=true;this.nextElementSibling.hidden=false"></video><p class="video-error" hidden>This video could not be played. Use a public MP4 or WebM video link.</p>`:`<iframe class="post-video" src="${esc(post.embed)}" title="${esc(post.name)} — ${esc(post.type)} video" loading="lazy" allow="encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`}<div class="post-actions"><a class="text-button post-email" href="${esc(postInquiryMailto(post))}" aria-label="Email about this post">Email</a><button class="btn" onclick="collaborate('${esc(post.creator_id)}')">Contact</button></div></article>`;
}

home = async function() {
  if(location.hash === '#explore') {
    $('#app').innerHTML=header()+`<main class="social-feed"><h1>Search creators</h1><form class="searchbar" id="search-form"><div class="search-input"><input id="search" aria-label="Search creators" placeholder="Search name, username, city or content" value="${esc(query)}"></div><button class="btn" type="submit">Search</button></form><p id="results" aria-live="polite"></p><div id="feed" class="grid"></div></main>`+footer();
    $('#search-form').onsubmit=event=>{event.preventDefault();query=$('#search').value;loadCreators()};
    return loadCreators();
  }
  $('#app').innerHTML=header()+`<main class="social-feed home-feed"><div id="social-posts" aria-live="polite" aria-busy="true"><div class="feed-skeleton" role="status"><span class="sr-only">Loading videos</span><div class="skeleton-author"></div><div class="skeleton-video"></div></div></div></main>`+footer();
  try {
    const posts=await api('/posts');
    $('#social-posts').innerHTML=posts.length?posts.map(feedPost).join(''):'<div class="empty"><b>The next story starts here.</b>Approved creators can share Instagram, YouTube, Facebook and Google Drive videos.<br><button class="btn" onclick="accountEntry()">Create your ID</button></div>';
  } catch(error) { $('#social-posts').innerHTML=`<div class="notice">${esc(error.message)} <button onclick="home()">Try again</button></div>`; } finally { $('#social-posts')?.setAttribute('aria-busy','false'); }
};

categoryPage = function() {
  $('#app').innerHTML=header()+`<main class="social-feed"><h1>Find your category</h1><p>Discover creators by the content they make.</p><label for="category-search">Search categories</label><input id="category-search" type="search" placeholder="Cafe, restaurant, hotel, gaming…"><div class="more-categories" id="category-results"></div><button class="category-tile" id="other-category"><h3>Other</h3><span class="tiny">Describe your category →</span></button></main>`+footer();
  const draw=()=>{
    const term=$('#category-search').value.trim().toLowerCase();
    const matches=allCategories.filter(name=>name!=='Other'&&name.toLowerCase().includes(term));
    $('#category-results').innerHTML=matches.length?matches.map(name=>`<button class="category-tile" data-category="${esc(name)}"><h3>${esc(name)}</h3><span class="tiny">Send requirement →</span></button>`).join(''):'<p>No matching categories. Try another word.</p>';
    $('#category-results').querySelectorAll('button').forEach(button=>button.onclick=()=>{location.hash='category/'+encodeURIComponent(button.dataset.category)});
  };
  $('#other-category').onclick=()=>{location.hash='category/Other'};
  $('#category-search').oninput=draw;
  draw();
};

let feedVideoObserver;
function prepareFeedVideo(video) {
  if(video.videoWidth && video.videoHeight)video.style.aspectRatio=`${video.videoWidth} / ${video.videoHeight}`;
  if(!('IntersectionObserver' in window))return;
  feedVideoObserver ||= new IntersectionObserver(entries=>entries.forEach(entry=>{
    if(entry.intersectionRatio<0.35)entry.target.pause();
  }),{threshold:[0,0.35]});
  feedVideoObserver.observe(video);
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)document.querySelectorAll('video.native-video').forEach(video=>video.pause());
});
async function toggleFeedVideo(video) {
  if(!video.paused){video.pause();video.setAttribute('aria-label','Play video');return}
  document.querySelectorAll('video.native-video').forEach(other=>{if(other!==video){other.pause();other.setAttribute('aria-label','Play video')}});
  try{await video.play();video.setAttribute('aria-label','Pause video')}catch{toast('This video could not be played. Check that its link is public.')}
}
function openPost() {
  if(!user) return accountEntry();
  if(user.role!=='creator') return toast('Only creators can publish posts.');
  if(user.status!=='approved') return toast('This account is not active.');
  modal(`<h2>Create a post</h2><form id="new-post"><label for="post-platform">Platform</label><select id="post-platform" name="platform">${['Direct video','Instagram','YouTube','Facebook','Google Drive'].map(p=>`<option>${p}</option>`).join('')}</select><label for="post-url">Video link</label><input id="post-url" name="url" type="url" required placeholder="https://"><p class="tiny">Direct video: use a public .mp4 or .webm URL for tap-to-play without provider branding. Instagram, YouTube, Facebook and Drive links use their official players and may show provider controls. Only share authorized content.</p><p class="error" id="form-error" role="alert"></p><button class="btn" type="submit">Post</button></form>`);
  $('#new-post').onsubmit=async event=>{
    event.preventDefault();
    const button=event.target.querySelector('button');button.disabled=true;
    try { await api('/posts',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(event.target)))});closeModal();toast('Posted to your profile and feed.');if(location.hash==='#dashboard') await dashboard();else await home(); }
    catch(error) { $('#form-error').textContent=error.message;button.disabled=false; }
  };
}

dashboard = async function() {
  await marketplaceDashboard();
  if(user?.role === 'admin' && dashTab === 'Creator Management') {
    const applications=dashboardData.users.filter(u=>u.role==='creator');
    $('#dashboard-content')?.insertAdjacentHTML('beforeend',applications.map(u=>{
      let details={};try{details=JSON.parse(u.details||'{}')}catch{}
      return `<section class="panel"><h3>${esc(u.name)} — application</h3><p>Application number: ${esc(u.id)}</p><dl>${['handle','instagramUrl','whatsapp','phone','email','countryName','stateName','city','dob'].map(key=>`<dt>${esc(({handle:'Username',instagramUrl:'Instagram',whatsapp:'WhatsApp',phone:'Phone',email:'Email',countryName:'Country',stateName:'State',city:'City',dob:'Date of birth'})[key])}</dt><dd>${esc(details[key]||'—')}</dd>`).join('')}</dl></section>`;
    }).join(''));
  }
  if(user?.role !== 'creator') return;
  const container=$('#dashboard-content');if(!container)return;
  container.insertAdjacentHTML('afterbegin',`<div class="panel"><h3>Your posts</h3><button class="btn" onclick="openPost()">＋ Post</button><div id="my-posts"></div></div>`);
  if(dashTab==='Portfolio') { const old=$('#portfolio-form');if(old)old.remove();const upload=$('#upload-form');if(upload)upload.remove(); }
  try { const posts=await api('/posts?creator='+encodeURIComponent(user.id));$('#my-posts').innerHTML=posts.map(feedPost).join(''); } catch(error) { toast(error.message); }
};

profile = async function(id) {
  await marketplaceProfile(id);
  try { const posts=await api('/posts?creator='+encodeURIComponent(id));if(posts.length) $('#modal .modal').insertAdjacentHTML('beforeend','<h3>Posts</h3>'+posts.map(feedPost).join('')); } catch(error) { toast(error.message); }
};
