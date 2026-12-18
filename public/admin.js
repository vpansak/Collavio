// Google-only administrative workspace. All data endpoints enforce admin scope server-side.
const customerRoute=route,customerDashboard=dashboard;
let adminUser=null,adminData=null,adminTimer=null,adminLastTab='',adminFilters={query:'',status:'',role:'',from:'',to:''};
const adminLabels={'NEW REQUEST':'New','BRAND CONTACTED':'Contacted','IN PROGRESS':'In progress','COMPLETED':'Completed','CANCELLED':'Cancelled'};
const adminDate=value=>value?new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'—';
const adminDay=value=>{if(!value)return '';const d=new Date(value);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const adminTab=()=>location.hash.split('/')[1]||'overview';
function adminLogin(error=''){
 document.body.classList.remove('public-creator-view');document.body.classList.add('admin-view');
 $('#app').innerHTML=`<main class="admin-login"><a class="logo" href="/"><span class="brandmark">CM</span><span class="wordmark">CreoMela</span></a><section class="account-card"><div class="eyebrow">ADMIN ACCESS</div><h1>Admin login</h1><p>Sign in with a registered Google account.</p><button class="btn google-button" id="admin-google">Continue with Google</button><p id="admin-error" class="error" role="alert">${esc(error)}</p><a class="text-button" href="/">Back to website</a></section></main>`;
 $('#admin-google').onclick=()=>location.assign('/api/auth/google?role=admin');
}
function filteredInquiries(){return adminData.inquiries.filter(i=>{
 const day=adminDay(i.createdAt),q=adminFilters.query.toLowerCase();
 return (!adminFilters.status||i.status===adminFilters.status)&&(!adminFilters.from||day>=adminFilters.from)&&(!adminFilters.to||day<=adminFilters.to)&&(!q||[i.id,i.creatorName,i.creatorHandle,i.companyName,i.email,i.phone,i.whatsapp,i.requirements].join(' ').toLowerCase().includes(q));
})}
function inquiryTable(rows){return rows.length?`<div class="admin-table-scroll"><table class="admin-table"><thead><tr><th>Inquiry / received</th><th>Creator</th><th>Brand / contact</th><th>Requirement</th><th>Budget</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(i=>`<tr><td><b>${esc(i.id)}</b><small>${esc(adminDate(i.createdAt))}</small></td><td>${esc(i.creatorName)}${i.creatorHandle?`<small>@${esc(i.creatorHandle)}</small>`:''}</td><td>${esc(i.companyName)}<small>${esc(i.email)}</small></td><td><span class="admin-brief">${esc(i.requirements)}</span><small>${esc(i.source)}</small></td><td>${money(i.budget)}</td><td><span class="admin-status ${i.status==='NEW REQUEST'?'is-new':''}">${esc(adminLabels[i.status]||i.status)}</span></td><td><button class="text-button" data-inquiry="${esc(i.id)}">View →</button></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty"><b>No inquiries found</b>New requirements will appear here.</div>'}
function usersTable(rows){return rows.length?`<div class="admin-table-scroll"><table class="admin-table"><thead><tr><th>User</th><th>Role</th><th>Contact</th><th>Inquiries</th><th>Last inquiry</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(u=>`<tr><td><b>${esc(u.name)}</b>${u.handle?`<small>@${esc(u.handle)}</small>`:''}</td><td>${esc(u.role)}</td><td>${esc(u.profile.contactEmail||u.email)}<small>${esc(u.profile.phone||'')}</small></td><td><span class="admin-count">${u.totalInquiries}</span><small>${u.role==='creator'?'Received':'Sent from account'}</small></td><td>${esc(adminDate(u.lastInquiry))}</td><td>${esc(u.status)}${u.activeSession?'<small>Active session</small>':''}</td><td><button class="text-button" data-user="${esc(u.id)}">View details</button>${u.role==='creator'?`<button class="text-button" data-verify="${esc(u.id)}">Verify</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty"><b>No users found</b>Try another search.</div>'}
function wireAdminTables(){document.querySelectorAll('[data-verify]').forEach(b=>b.onclick=()=>{verificationFocus=b.dataset.verify;location.hash='admin/verification'});document.querySelectorAll('[data-inquiry]').forEach(b=>b.onclick=()=>adminInquiryDetail(b.dataset.inquiry));document.querySelectorAll('[data-user]').forEach(b=>b.onclick=()=>adminUserDetail(b.dataset.user))}
function adminInquiryDetail(id){
 const i=adminData.inquiries.find(i=>i.id===id);if(!i)return;
 modal(`<div class="eyebrow">INQUIRY DETAILS</div><h2>${esc(i.id)}</h2><dl class="admin-details">${[['Creator',i.creatorName+(i.creatorHandle?' (@'+i.creatorHandle+')':'')],['Company / name',i.companyName],['Calling number',i.phone],['WhatsApp number',i.whatsapp],['Email',i.email],['Company social media',(i.companySocials||[]).map(link=>link.platform+': '+link.url).join('\n')],['Website',i.website],['Budget',money(i.budget)],['Received',adminDate(i.createdAt)],['Source',i.source]].map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v||'—')}</dd>`).join('')}</dl><h3>Requirement</h3><p class="admin-long-text">${esc(i.requirements)}</p><h3>More details</h3><p class="admin-long-text">${esc(i.additionalDetails||'Not provided')}</p><form id="admin-status-form"><label for="admin-inquiry-status">Status</label><select id="admin-inquiry-status">${[...(!adminData.statuses.includes(i.status)?[i.status]:[]),...adminData.statuses].map(s=>`<option value="${esc(s)}" ${i.status===s?'selected':''}>${esc(adminLabels[s]||s)}</option>`).join('')}</select><p class="error" id="admin-detail-error"></p><button class="btn" type="submit">Save status</button></form>`,true);
 $('#admin-status-form').onsubmit=async event=>{event.preventDefault();const b=event.target.querySelector('button');b.disabled=true;try{await api('/admin/inquiries/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify({status:$('#admin-inquiry-status').value})});closeModal();await loadAdminData();toast('Inquiry updated.')}catch(error){$('#admin-detail-error').textContent=error.message;b.disabled=false}};
}
function adminUserDetail(id){
 const u=adminData.users.find(u=>u.id===id);if(!u)return;
 const labels={contactEmail:'Contact email',phone:'Calling number',whatsapp:'WhatsApp number',countryName:'Country',stateName:'State',city:'City',age:'Age',dob:'Date of birth',instagramUrl:'Instagram',instagramFollowers:'Instagram followers',youtubeUrl:'YouTube',youtubeSubscribers:'Subscribers',facebookUrl:'Facebook',facebookFollowers:'Facebook followers',website:'Website',businessCategory:'Brand category',about:'About'};
 const inquiries=adminData.inquiries.filter(i=>u.role==='creator'?i.creatorId===u.id:i.brandId===u.id);
 const path='/'+encodeURIComponent(u.handle||'');
 modal(`<div class="eyebrow">USER DETAILS</div><h2>${esc(u.name)}</h2><dl class="admin-details">${[['Email',u.email||'Not added'],['Role',u.role],['Status',u.status],['Username',u.handle],['Received inquiries',u.receivedInquiries],['Sent from account',u.submittedInquiries],...Object.entries(u.profile).map(([k,v])=>[labels[k]||k,v])].map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v??'—')}</dd>`).join('')}</dl>
 ${u.role==='creator'?`<section class="admin-panel"><h3>Influencer management</h3><p>Bio link <a href="${esc(path)}" target="_blank" rel="noopener">${esc(location.origin+path)}</a></p><button class="btn secondary" id="admin-edit-creator">Edit profile</button>
 <form id="admin-photo-form" class="managed-form"><label>Profile photo (up to 3 MB)</label><input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required><button class="btn secondary" type="submit">Update photo</button></form><h3>Posts</h3><button class="btn" id="admin-add-post">Add post</button><div id="admin-post-form-wrap" hidden></div><div id="admin-post-list" data-creator="${esc(id)}">Loading posts…</div><p class="error" id="admin-post-error" role="alert"></p></section>`:''}
 <h3>All inquiries (${inquiries.length})</h3>${inquiryTable(inquiries)}`,true);wireAdminTables();
 if(u.role==='creator'){
  $('#admin-edit-creator').onclick=()=>adminEditCreator(u);
  $('#admin-photo-form').onsubmit=async event=>{
   event.preventDefault();const form=event.target;try{
    const response=await fetch('/api/admin/creators/'+encodeURIComponent(id)+'/photo',{method:'POST',body:new FormData(form)});
    const result=await response.json();if(!response.ok)throw Error(result.error||'Photo upload failed.');
    form.reset();toast('Profile photo updated.');
   }catch(error){$('#admin-post-error').textContent=error.message}
  };
  $('#admin-add-post').onclick=()=>adminPostForm(id);
  loadManagedPosts(id);
 }
}
function adminEditCreator(u){
 modal(`<div class="eyebrow">INFLUENCER PROFILE</div><h2>Edit profile</h2><form id="admin-edit-form" class="managed-form">
 <label>Name</label><input name="name" required maxlength="120" value="${esc(u.name)}">
 <label>Instagram ID or profile link</label><input name="instagram" required value="${esc(u.profile.instagramUrl||u.handle)}">
 <label>Email (optional)</label><input name="email" type="email" value="${esc(u.email||'')}">
 <label>Mobile (optional)</label><input name="phone" type="tel" value="${esc(u.profile.phone||'')}">
 <label>WhatsApp (optional)</label><input name="whatsapp" type="tel" value="${esc(u.profile.whatsapp||'')}">
 <label>City</label><input name="city" maxlength="120" value="${esc(u.profile.city||'')}">
 <label>Category</label><input name="category" maxlength="80" value="${esc(u.profile.category||'Lifestyle')}">
 <label>About</label><textarea name="about" maxlength="2000">${esc(u.profile.about||'')}</textarea>
 <label>New password (optional)</label><span class="admin-password-field"><input name="password" type="password" minlength="10" maxlength="72" autocomplete="new-password"><button type="button" class="admin-password-toggle" aria-label="Show password" aria-pressed="false" onclick="toggleAdminPassword(this)"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="password-eye-slash" d="m4 4 16 16"/></svg></button></span>
 <label>Confirm new password</label><span class="admin-password-field"><input name="confirmPassword" type="password" minlength="10" maxlength="72" autocomplete="new-password"><button type="button" class="admin-password-toggle" aria-label="Show password" aria-pressed="false" onclick="toggleAdminPassword(this)"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="password-eye-slash" d="m4 4 16 16"/></svg></button></span>
 <p class="tiny">Changing the email disconnects the previous Google login and signs the creator out.</p>
 <p class="error" id="managed-edit-error" role="alert"></p><button class="btn" type="submit">Save changes</button></form>`,true);
 $('#admin-edit-form').onsubmit=async event=>{event.preventDefault();const b=event.target.querySelector('button');b.disabled=true;try{
  await api('/admin/creators/'+encodeURIComponent(u.id),{method:'PATCH',body:JSON.stringify(Object.fromEntries(new FormData(event.target)))});
  adminData=await api('/admin/data');adminUserDetail(u.id);toast('Profile updated.');
 }catch(error){$('#managed-edit-error').textContent=error.message;b.disabled=false}};
}
async function loadManagedPosts(id){
 const list=$('#admin-post-list');if(!list||list.dataset.creator!==id)return;
 try{
  const posts=await api('/admin/creators/'+encodeURIComponent(id)+'/posts');if(!list.isConnected)return;
  list.innerHTML=posts.length?posts.map(p=>`<article class="managed-post"><div class="managed-post-info">${managedPostThumbnail(p)}<b>${esc(p.type)}</b></div><button class="btn secondary" data-delete-post="${esc(p.id)}">Delete</button></article>`).join(''):'<p>No posts yet.</p>';
  list.querySelectorAll('[data-delete-post]').forEach(b=>b.onclick=async()=>{
   if(!confirm('Delete this post?'))return;b.disabled=true;
   try{await api('/admin/creators/'+encodeURIComponent(id)+'/posts/'+encodeURIComponent(b.dataset.deletePost),{method:'DELETE'});await loadManagedPosts(id);toast('Post deleted.')}
   catch(error){$('#admin-post-error').textContent=error.message;b.disabled=false}
  });
 }catch(error){if(list.isConnected)list.textContent=error.message}
}
function adminPostForm(id){
 const wrap=$('#admin-post-form-wrap');wrap.hidden=false;
 wrap.innerHTML=`<form id="managed-post-form" class="managed-form"><label>Platform</label><select name="platform">${['Direct video','Instagram','YouTube','Facebook','Google Drive'].map(p=>`<option>${p}</option>`).join('')}</select><label>Video link</label><input name="url" type="url" required placeholder="https://"><p class="error" id="managed-post-error" role="alert"></p><button class="btn" type="submit">Publish post</button></form>`;
 $('#managed-post-form').onsubmit=async event=>{event.preventDefault();const b=event.target.querySelector('button');b.disabled=true;try{
  await api('/admin/creators/'+encodeURIComponent(id)+'/posts',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(event.target)))});
  wrap.hidden=true;wrap.innerHTML='';await loadManagedPosts(id);toast('Post published.');
 }catch(error){$('#managed-post-error').textContent=error.message;b.disabled=false}};
}
function csvCell(value){let s=String(value??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
function downloadAdminCsv(rows,name){const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function exportInquiries(){const rows=filteredInquiries();downloadAdminCsv([['Reference','Creator','Username','Company','Calling number','WhatsApp number','Email','Company social media','Website','Requirement','More details','Budget INR','Status','Received'],...rows.map(i=>[i.id,i.creatorName,i.creatorHandle,i.companyName,i.phone,i.whatsapp,i.email,(i.companySocials||[]).map(link=>link.platform+': '+link.url).join('\n'),i.website,i.requirements,i.additionalDetails,i.budget,i.status,i.createdAt])],'creomela-inquiries.csv')}
function adminFilterBar(status=true){return `<div class="admin-filter-bar"><input id="admin-search" type="search" aria-label="Search" placeholder="Search ${status?'inquiries':'users'}…" value="${esc(adminFilters.query)}">${status?`<select id="admin-status" aria-label="Status"><option value="">All status</option>${adminData.statuses.map(s=>`<option value="${s}" ${adminFilters.status===s?'selected':''}>${esc(adminLabels[s]||s)}</option>`).join('')}</select><label>From<input id="admin-from" type="date" value="${esc(adminFilters.from)}"></label><label>To<input id="admin-to" type="date" value="${esc(adminFilters.to)}"></label><button class="btn" id="admin-export">Export CSV</button>`:`<select id="admin-user-role" aria-label="User role"><option value="">All users</option>${['creator','brand','admin'].map(r=>`<option ${adminFilters.role===r?'selected':''}>${r}</option>`).join('')}</select>`}</div>`}
function drawAdminRows(){
 const tab=adminTab();
 if(tab==='inquiries')$('#admin-rows').innerHTML=inquiryTable(filteredInquiries());
 if(tab==='users'){const q=adminFilters.query.toLowerCase();$('#admin-rows').innerHTML=usersTable(adminData.users.filter(u=>(!adminFilters.role||u.role===adminFilters.role)&&[u.name,u.email,u.handle,u.profile.contactEmail,u.profile.phone,u.profile.whatsapp,u.verificationContact?.legalName,u.verificationContact?.email,u.verificationContact?.whatsapp].join(' ').toLowerCase().includes(q)))}
 wireAdminTables();
}
async function adminSettings(){
 const settings=await api('/admin/settings');
 $('#admin-content').innerHTML=`<section class="admin-panel settings-panel"><h2>Admin account</h2><p>${esc(settings.email)}</p><p class="tiny">Admin access · ${settings.approvedAccountCount} registered accounts</p><a href="https://myaccount.google.com/security" target="_blank" rel="noopener noreferrer" class="text-button">Manage Google account security ↗</a><form id="admin-settings-form"><label for="admin-whatsapp">Inquiry WhatsApp number</label><input id="admin-whatsapp" type="tel" value="${esc(settings.whatsappNumber)}" required><p class="tiny">Include the country calling code. Saved inquiries open a WhatsApp draft to this number.</p><p class="error" id="admin-settings-error"></p><button class="btn" type="submit">Save number</button></form><button class="btn secondary" id="admin-logout">Log out</button></section>`;
 $('#admin-settings-form').onsubmit=async event=>{event.preventDefault();try{await api('/admin/settings',{method:'PATCH',body:JSON.stringify({whatsappNumber:$('#admin-whatsapp').value})});toast('WhatsApp number updated.')}catch(error){$('#admin-settings-error').textContent=error.message}};
 $('#admin-logout').onclick=async()=>{try{await endAllSessions();adminUser=null;adminData=null;clearInterval(adminTimer);location.replace('/admin')}catch(error){toast(error.message)}};
}
async function renderAdminContent(){
 const tab=adminTab();const content=$('#admin-content');if(!content||!adminData)return;
 if(tab==='verification')return adminVerification();
 if(tab==='create')return adminCreateProfile();
 if(tab==='settings')return adminSettings();
 if(tab==='leads')return renderAdminLeads();
 if(tab==='overview'){
  const today=adminData.inquiries.filter(i=>adminDay(i.createdAt)===adminDay(new Date())).length;
  content.innerHTML=`<div class="admin-stats">${[['Total inquiries',adminData.stats.totalInquiries,today+' today'],['New inquiries',adminData.stats.newInquiries,'Awaiting contact'],['Total users',adminData.stats.totalUsers,'Creators and brands'],['Active creators',adminData.stats.activeCreators,'Profiles ready']].map(([label,value,sub])=>`<section><span>${label}</span><strong>${value}</strong><small>${sub}</small></section>`).join('')}</div><section class="admin-panel"><div class="admin-panel-title"><h2>Recent inquiries</h2><a href="#admin/inquiries" class="text-button">View all →</a></div>${inquiryTable(adminData.inquiries.slice(0,6))}</section><section class="admin-panel"><div class="admin-panel-title"><h2>Users</h2><a href="#admin/users" class="text-button">View all →</a></div>${usersTable(adminData.users.slice(0,6))}</section>`;wireAdminTables();return;
 }
 if(tab==='inquiries'||tab==='users'){
  content.innerHTML=`<section class="admin-panel">${adminFilterBar(tab==='inquiries')}<div id="admin-rows"></div></section>`;
  $('#admin-search').oninput=event=>{adminFilters.query=event.target.value;drawAdminRows()};
  if(tab==='inquiries'){for(const [id,key] of [['admin-status','status'],['admin-from','from'],['admin-to','to']])$('#'+id).onchange=event=>{adminFilters[key]=event.target.value;drawAdminRows()};$('#admin-export').onclick=exportInquiries}
  else $('#admin-user-role').onchange=event=>{adminFilters.role=event.target.value;drawAdminRows()};
  drawAdminRows();return;
 }
 if(tab==='reports'){
  const rows=adminData.users.filter(u=>u.role==='creator').map(u=>{const items=filteredInquiries().filter(i=>i.creatorId===u.id);return {...u,count:items.length,totalBudget:items.reduce((sum,i)=>sum+Number(i.budget||0),0)}}).sort((a,b)=>b.count-a.count);
  content.innerHTML=`<section class="admin-panel"><h2>Creator inquiry report</h2><div class="admin-filter-bar"><label>From<input id="report-from" type="date" value="${esc(adminFilters.from)}"></label><label>To<input id="report-to" type="date" value="${esc(adminFilters.to)}"></label><button class="btn" id="report-export">Export report</button></div><div class="admin-table-scroll"><table class="admin-table"><thead><tr><th>Creator</th><th>Username</th><th>Total inquiries</th><th>Requested budget</th></tr></thead><tbody>${rows.map(u=>`<tr><td>${esc(u.name)}</td><td>@${esc(u.handle)}</td><td><span class="admin-count">${u.count}</span></td><td>${money(u.totalBudget)}</td></tr>`).join('')||'<tr><td colspan="4">No creators yet.</td></tr>'}</tbody></table></div><p class="tiny">Requested budgets are estimates, not payments received.</p></section>`;
  for(const [id,key] of [['report-from','from'],['report-to','to']])$('#'+id).onchange=event=>{adminFilters[key]=event.target.value;renderAdminContent()};
  $('#report-export').onclick=()=>downloadAdminCsv([['Creator','Username','Total inquiries','Requested budget INR'],...rows.map(u=>[u.name,u.handle,u.count,u.totalBudget])],'creomela-creator-report.csv');
 }
}
async function adminFailure(error){
 try{adminUser=(await api('/admin/session')).user}catch{adminUser=null}
 if(!adminUser || ['blocked','rejected'].includes(adminUser.status)){clearInterval(adminTimer);return adminLogin(adminUser?.status==='blocked'||adminUser?.status==='rejected'?'This admin account is not active.':'Admin not registered')}
 if($('#admin-page-error'))$('#admin-page-error').textContent=error.message;
}
async function loadAdminData(){adminData=await api('/admin/data');await renderAdminContent()}
async function adminWorkspace(){
 clearInterval(adminTimer);document.body.classList.remove('public-creator-view');document.body.classList.add('admin-view');
 const tab=adminTab();if(tab!==adminLastTab){adminFilters.query='';adminFilters.status='';adminFilters.role='';adminLastTab=tab}const titles={overview:'Overview',inquiries:'Inquiries',users:'Users',leads:'Leads',reports:'Reports',create:'Create influencer',verification:'Verification',settings:'Settings'};
 $('#app').innerHTML=`<div class="admin-shell"><aside class="admin-sidebar"><a class="logo" href="#admin"><span class="brandmark">CM</span><span class="wordmark">CreoMela</span></a><span class="admin-label">Admin</span><nav>${[['overview','◫'],['inquiries','✉'],['leads','◎'],['users','♙'],['reports','▥'],['create','＋'],['verification','✓'],['settings','⚙']].map(([key,icon])=>`<a href="#admin${key==='overview'?'':'/'+key}" ${tab===key?'aria-current="page"':''}><span aria-hidden="true">${icon}</span>${titles[key]}</a>`).join('')}</nav><button class="text-button" id="admin-back-site">Back to website</button></aside><main class="admin-main"><header class="admin-header"><div><h1>${titles[tab]||'Overview'}</h1><p>Manage inquiries, people and collaborations.</p></div><button class="btn secondary" id="admin-refresh">Refresh</button></header><p class="error" id="admin-page-error" role="alert"></p><div id="admin-content"><p role="status">Loading dashboard…</p></div></main></div>`;
 $('#admin-refresh').onclick=()=>loadAdminData().catch(adminFailure);
 $('#admin-back-site').onclick=()=>location.assign('/');
 try{await loadAdminData()}catch(error){await adminFailure(error);return}
 adminTimer=setInterval(async()=>{if(document.hidden||location.pathname!=='/admin'||['create','settings'].includes(adminTab())||$('#modal').textContent.trim()||/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))return;try{await loadAdminData()}catch(error){await adminFailure(error)}},30000);
}
async function adminRoute(){
 clearInterval(adminTimer);closeModal();
 const code=location.hash.startsWith('#admin-error=')?location.hash.split('=')[1]:'';
 if(location.pathname!=='/admin')history.replaceState(null,'','/admin'+location.hash);
 if(code){const messages={'not-registered':'Admin not registered','inactive-account':'This admin account is not active.','not-configured':'Google sign-in is temporarily unavailable.','cancelled':'Google sign-in was cancelled.'};history.replaceState(null,'','/admin');return adminLogin(messages[code]||'Google sign-in could not be completed. Please try again.')}
 try{adminUser=(await api('/admin/session')).user}catch{adminUser=null}
 if(!adminUser)return adminLogin();
 if(location.pathname!=='/admin')history.replaceState(null,'','/admin'+(location.hash.startsWith('#admin/')?location.hash:''));
 await adminWorkspace();
}
route=async function(){
 if(location.pathname==='/admin'||location.hash.startsWith('#admin'))return adminRoute();
 clearInterval(adminTimer);document.body.classList.remove('admin-view');return customerRoute();
};
dashboard=async function(){if(user?.role==='brand'||user?.role==='admin')return authScreen(false);return customerDashboard()};
(async()=>{let error;if(location.pathname!=='/admin'&&!location.hash.startsWith('#admin')){try{await refreshSession()}catch(e){error=e.message}}await route();if(error)toast(error)})();

const leadFieldLabels={categoryDescription:'Category description',companyName:'Company / name',requirements:'What video do you need?',phone:'Calling number',whatsapp:'WhatsApp number',email:'Email',budget:'Budget (₹)',hasSocialMedia:'On social media',companySocials:'Company social media',website:'Company website',additionalDetails:'More details'};
function leadDraftDetails(lead){return `<dl class="admin-details lead-draft-details">${Object.entries(leadFieldLabels).filter(([key])=>key!=='categoryDescription'||lead.categoryName?.toLowerCase()==='other'||lead.draft?.categoryDescription).map(([key,label])=>`<div><dt>${label}</dt><dd>${esc(key==='companySocials'?(lead.draft?.companySocials||[]).map(link=>link.platform+': '+link.url).join('\n')||lead.draft?.companyInstagram||'Not provided':lead.draft?.[key]||'Not provided')}</dd></div>`).join('')}</dl>`}
function renderAdminLeads(){
 const all=adminData.leads||[],open=all.filter(l=>!l.submittedReference);
 const sourceLabels={bio:'Bio',feed:'Feed',category:'Category',search:'Search'};
 const cards=[['Profile / form opens',all.reduce((n,l)=>n+(l.events.page_open||0)+(l.events.profile_open||0),0)],['Unsubmitted visits',open.length],['Saved drafts',open.filter(l=>l.consent&&l.draft).length],['Submitted',all.filter(l=>l.submittedReference).length]];
 $('#admin-content').innerHTML=`<div class="admin-stats">${cards.map(([k,v])=>`<section><span>${esc(k)}</span><strong>${v}</strong></section>`).join('')}</div><section class="admin-panel"><div class="admin-panel-title"><h2>All leads</h2><a href="#admin/inquiries">Submitted inquiries →</a></div><div class="admin-filter-bar"><input id="lead-search" type="search" placeholder="Search creator or saved contact" aria-label="Search leads"><select id="lead-source" aria-label="Lead source"><option value="">All sources</option>${Object.entries(sourceLabels).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select><select id="lead-stage" aria-label="Lead status"><option value="">All leads</option><option value="not-submitted">Not submitted</option><option value="submitted">Submitted</option></select></div><div id="lead-rows"></div><p class="tiny">Bio includes direct visits to a shared creator link. Feed, Search and Category record the website entry point. Opens are visits, not a count of unique people. Entered details are saved as visitors type, with a visible notice. Submitted records stay in this list and also appear in Inquiries.</p></section><section class="admin-panel"><h2>Creator / category source analysis</h2><div id="lead-analysis"></div></section>`;
 const draw=()=>{
  const q=$('#lead-search').value.toLowerCase(),source=$('#lead-source').value;
  const stage=$('#lead-stage').value;const rows=all.filter(l=>(!source||l.source===source)&&(!stage||(stage==='submitted'?!!l.submittedReference:!l.submittedReference))&&[l.creatorName,l.creatorHandle,...Object.values(l.draft||{}),...(l.draft?.companySocials||[]).map(link=>link.platform+' '+link.url)].join(' ').toLowerCase().includes(q));
  $('#lead-rows').innerHTML=rows.length?`<div class="admin-lead-list">${rows.map(l=>`<article class="admin-lead-card"><header><div><h3>${esc(l.creatorName)}</h3><p>${l.categoryName?'Category requirement':'@'+esc(l.creatorHandle)} · From ${esc(sourceLabels[l.source]||'Bio')}</p></div><span class="admin-status">${esc(l.stage)}</span></header>${l.consent&&l.draft?leadDraftDetails(l):'<p class="lead-no-draft">No personal draft details saved. This visit contains activity only; the visitor has not entered details with draft saving on.</p>'}<footer><span>Opened: ${esc(adminDate(l.firstSeen))}<br>Last activity: ${esc(adminDate(l.lastSeen))}${l.submittedReference?'<br>Inquiry: '+esc(l.submittedReference):''}</span><button class="text-button" data-lead="${esc(l.id)}">View activity →</button></footer></article>`).join('')}</div>`:'<div class="empty"><b>No leads found</b>Visits and entered form details will appear here.</div>';
  document.querySelectorAll('[data-lead]').forEach(b=>b.onclick=()=>{const l=all.find(l=>l.id===b.dataset.lead);modal(`<div class="eyebrow">LEAD · ${l.submittedReference?'SUBMITTED':'NOT SUBMITTED'}</div><h2>${esc(l.creatorName)}</h2><p>${l.categoryName?'Category requirement':'@'+esc(l.creatorHandle)} · From ${esc(sourceLabels[l.source])}</p><h3>${esc(l.stage)}</h3>${l.draft?leadDraftDetails(l):''}${!l.draft?'<p>No personal draft details saved.</p>':''}<h3>Activity</h3>${Object.entries(l.events).map(([k,v])=>`<p>${esc(k.replaceAll('_',' '))}: ${v}</p>`).join('')}<p class="tiny">First opened ${esc(adminDate(l.firstSeen))}</p>`,true)});
 };
 $('#lead-search').oninput=draw;$('#lead-source').onchange=draw;$('#lead-stage').onchange=draw;draw();
 const groups=new Map();for(const l of all){const key=l.creatorId+':'+l.source;const g=groups.get(key)||{name:l.creatorName,handle:l.creatorHandle,source:l.source,visits:0,submitted:0};g.visits++;if(l.submittedReference)g.submitted++;groups.set(key,g)}
 $('#lead-analysis').innerHTML=groups.size?`<div class="admin-table-scroll"><table class="admin-table"><thead><tr><th>Creator</th><th>From</th><th>Visits</th><th>Submitted visits</th></tr></thead><tbody>${[...groups.values()].map(g=>`<tr><td>${esc(g.name)}<small>@${esc(g.handle)}</small></td><td>${esc(sourceLabels[g.source])}</td><td>${g.visits}</td><td>${g.submitted}</td></tr>`).join('')}</tbody></table></div>`:'<p>No visit activity yet.</p>';
}

function adminCreateProfile(){
 $('#admin-content').innerHTML=`<section class="admin-panel settings-panel"><h2>Create influencer</h2><p>Create an influencer ID and share their login details securely.</p>
 <form id="admin-create-form"><label for="new-creator-name">Influencer name</label><input id="new-creator-name" name="name" required maxlength="120" autocomplete="off">
 <label for="new-creator-instagram">Instagram ID</label><input id="new-creator-instagram" name="instagram" required maxlength="300" placeholder="@creator">
 <label for="new-creator-email">Email (optional)</label><input id="new-creator-email" name="email" type="email" maxlength="254" autocomplete="off">
 <label for="new-creator-phone">Mobile (optional)</label><input id="new-creator-phone" name="phone" type="tel" maxlength="25">
 <label for="new-creator-password">Password</label><span class="admin-password-field"><input id="new-creator-password" name="password" type="password" required minlength="10" maxlength="72" autocomplete="new-password"><button type="button" class="admin-password-toggle" aria-label="Show password" aria-pressed="false" onclick="toggleAdminPassword(this)"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="password-eye-slash" d="m4 4 16 16"/></svg></button></span>
 <label for="new-creator-confirm">Confirm password</label><span class="admin-password-field"><input id="new-creator-confirm" name="confirmPassword" type="password" required minlength="10" maxlength="72" autocomplete="new-password"><button type="button" class="admin-password-toggle" aria-label="Show password" aria-pressed="false" onclick="toggleAdminPassword(this)"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="password-eye-slash" d="m4 4 16 16"/></svg></button></span>
 <p class="error" id="create-profile-error" role="alert"></p><button class="btn" type="submit">Create ID</button></form><p id="create-profile-result" role="status"></p></section>`;
 $('#admin-create-form').onsubmit=async event=>{event.preventDefault();const button=event.target.querySelector('button');button.disabled=true;$('#create-profile-error').textContent='';$('#create-profile-result').textContent='';try{
  const result=await api('/admin/creators',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(event.target)))});
  event.target.reset();const output=$('#create-profile-result');output.textContent='Created @'+result.username+' · Bio link ';
  const link=document.createElement('a');link.href=result.bioPath;link.textContent=location.origin+result.bioPath;link.target='_blank';link.rel='noopener';output.append(link);
  adminData=await api('/admin/data');
 }catch(error){$('#create-profile-error').textContent=error.message}finally{button.disabled=false}};
}

function managedPostThumbnail(post){
 let url;try{url=new URL(post.url);if(url.protocol!=='https:'||url.username||url.password||url.port)throw Error()}catch{return '<span class="managed-thumb managed-thumb-empty" aria-label="Preview unavailable">▷</span>'}
 const host=url.hostname.replace(/^www\./,'').toLowerCase();
 let media='';
 if(post.type==='YouTube'&&['youtube.com','m.youtube.com','youtu.be'].includes(host)){
  const id=host==='youtu.be'?url.pathname.slice(1):url.searchParams.get('v')||url.pathname.match(/^\/(?:shorts|embed)\/([\w-]+)/)?.[1];
  if(/^[\w-]{11}$/.test(id||''))media='<img src="https://i.ytimg.com/vi/'+id+'/hqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer">';
 }else if(post.type==='Direct video'&&/\.(mp4|webm)$/i.test(url.pathname)){
  media='<video src="'+esc(url.href)+'#t=0.1" muted playsinline preload="metadata" aria-hidden="true"></video>';
 }else{
  let embed='';
  if(post.type==='Instagram'&&host==='instagram.com'){
   const m=url.pathname.match(/^\/(reel|p|tv)\/([\w-]+)\/?$/);
   if(m)embed='https://www.instagram.com/'+m[1]+'/'+m[2]+'/embed/';
  }else if(post.type==='Google Drive'&&host==='drive.google.com'){
   const id=url.pathname.match(/^\/file\/d\/([\w-]+)/)?.[1]||url.searchParams.get('id');
   if(/^[\w-]{10,}$/.test(id||''))embed='https://drive.google.com/file/d/'+id+'/preview';
  }else if(post.type==='Facebook'&&['facebook.com','m.facebook.com','fb.watch'].includes(host)){
   embed='https://www.facebook.com/plugins/video.php?href='+encodeURIComponent(url.href)+'&show_text=false';
  }
  if(embed)media='<iframe src="'+esc(embed)+'" title="Post preview" loading="lazy" tabindex="-1" aria-hidden="true" referrerpolicy="strict-origin-when-cross-origin"></iframe>';
 }
 return media?'<span class="managed-thumb" aria-label="Post preview">'+media+'</span>':'<span class="managed-thumb managed-thumb-empty" aria-label="Preview unavailable">▷</span>';
}

function toggleAdminPassword(button){const input=button.previousElementSibling;const show=input.type==='password';input.type=show?'text':'password';button.setAttribute('aria-pressed',String(show));button.setAttribute('aria-label',show?'Hide password':'Show password')}

let verificationFocus='';
async function adminVerification(){
 const content=$('#admin-content');content.innerHTML='<p role="status">Loading profile reviews…</p>';
 try{
  const all=await api('/admin/verification');if(!content.isConnected)return;
  const rows=verificationFocus?all.filter(r=>r.id===verificationFocus):all;verificationFocus='';
  content.innerHTML='<section class="admin-panel"><h2>Profile verification</h2><p>Review the submitted face and masked document photos before approving. Badges are CreoMela badges.</p>'+
   rows.map((r,i)=>'<article class="verification-row"><div><strong>'+esc(r.name)+'</strong><p>'+esc(r.handle||r.role)+' · '+esc(r.status)+(r.badge?' · '+esc(r.badge):'')+'</p>'+
   (r.legalName?'<dl class="admin-details">'+[['Document name',r.legalName],['Document type',r.documentType],['Instagram',r.instagram],['Contact email',r.email],['WhatsApp',r.whatsapp]].map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v||'—')+'</dd>').join('')+'</dl>':'')+
   (r.hasImages?'<button class="btn secondary" data-image="portrait" data-row="'+i+'">View face photo</button> <button class="btn secondary" data-image="document" data-row="'+i+'">View document</button>':'')+
   '</div><div><label>Badge <select data-badge="'+i+'">'+[['blue','Blue · Reviewed profile'],['yellow','Yellow · Major creator'],['red','Red · CreoMela creator'],['green','Green · CreoMela team']].map(([v,l])=>'<option value="'+v+'" '+(r.badge===v?'selected':'')+'>'+l+'</option>').join('')+
   '</select></label><button class="btn" data-review-approve="'+i+'">Approve badge</button><button class="btn secondary" data-review-reject="'+i+'">Decline / remove</button></div></article>').join('')+'</section>';
  content.querySelectorAll('[data-image]').forEach(b=>b.onclick=async()=>{
   try{
    const r=rows[Number(b.dataset.row)],response=await fetch('/api/admin/verification/'+encodeURIComponent(r.id)+'/image/'+b.dataset.image,{credentials:'same-origin',cache:'no-store'});
    if(!response.ok)throw Error('Image unavailable.');const url=URL.createObjectURL(await response.blob());
    modal('<h2>Private review image</h2><img id="private-review-image" alt="Private verification image" style="max-width:100%;max-height:65vh;object-fit:contain">');
    const img=$('#private-review-image');img.onload=()=>URL.revokeObjectURL(url);img.onerror=()=>URL.revokeObjectURL(url);img.src=url;
   }catch(e){toast(e.message)}
  });
  const decide=async(i,status)=>{try{const badge=content.querySelector('[data-badge="'+i+'"]').value;await api('/admin/verification/'+encodeURIComponent(rows[i].id),{method:'PATCH',body:JSON.stringify({status,badge})});await adminVerification();toast('Review updated.')}catch(e){toast(e.message)}};
  content.querySelectorAll('[data-review-approve]').forEach(b=>b.onclick=()=>decide(Number(b.dataset.reviewApprove),'approved'));
  content.querySelectorAll('[data-review-reject]').forEach(b=>b.onclick=()=>decide(Number(b.dataset.reviewReject),'rejected'));
 }catch(e){content.textContent=e.message}
}
