const {inquiryNumber}=require('./admin-access');
const inquiryStatuses=['NEW REQUEST','BRAND CONTACTED','IN PROGRESS','COMPLETED','CANCELLED'];
function safeDetails(text){try{return JSON.parse(text||'{}')}catch{return {}}}
function iso(value){if(!value)return null;let raw=String(value).replace(' ','T');if(/[+-]\d{2}$/.test(raw))raw+=':00';if(!/Z$|[+-]\d{2}:?\d{2}$/.test(raw))raw+='Z';const date=new Date(raw);return Number.isFinite(+date)?date.toISOString():null}
function installAdminPortal(app,db,auth){
 app.get('/api/admin/data',auth(['admin']),async(req,res)=>{
  const accounts=await db.prepare('SELECT id,name,email,role,status,details FROM users').all();
  const requests=await db.prepare('SELECT * FROM collaboration_requests ORDER BY created DESC').all();
  const sessions=await db.prepare('SELECT user_id,expires FROM sessions WHERE expires>?').all(Date.now());
  const accountMap=new Map(accounts.map(a=>[a.id,a]));
  const profiles=await db.prepare('SELECT id,handle,city,category,followers,about FROM creator_profiles').all();
  const profileMap=new Map(profiles.map(p=>[p.id,p]));
  const inquiries=requests.map(r=>{
   const publicInquiry=!r.brand_id && r.id.startsWith('INQ-'),d=publicInquiry?safeDetails(r.details):{},brand=accountMap.get(r.brand_id),creator=accountMap.get(r.creator_id),brandDetails=safeDetails(brand?.details);
   return {id:r.id,creatorId:r.creator_id,creatorName:d.categoryName?'Category · '+d.categoryName:d.creatorName||creator?.name||'Creator',categoryName:d.categoryName||'',categoryDescription:d.categoryDescription||'',creatorHandle:d.creatorHandle||profileMap.get(r.creator_id)?.handle||'',brandId:r.brand_id,companyName:d.companyName||brand?.name||'Guest inquiry',phone:d.phone||brandDetails.phone||'',whatsapp:d.whatsapp||brandDetails.whatsapp||'',email:d.email||brandDetails.contactEmail||brandDetails.email||brand?.email||'',website:d.website||brandDetails.website||'',companyInstagram:d.companyInstagram||'',companySocials:Array.isArray(d.companySocials)?d.companySocials:d.companyInstagram?[{platform:'Instagram',url:d.companyInstagram}]:[],requirements:publicInquiry?d.requirements:r.details,additionalDetails:[d.categoryDescription?'Category description: '+d.categoryDescription:'',d.additionalDetails||''].filter(Boolean).join('\n'),budget:r.budget,currency:d.currency||'INR',status:r.status,createdAt:iso(r.created),source:publicInquiry?({bio:'Bio',feed:'Feed',category:'Category',search:'Search'}[d.entrySource]||'Bio'):'Account',title:r.title};
  });
  const fields=['contactEmail','phone','whatsapp','countryName','stateName','city','age','dob','instagramUrl','instagramFollowers','youtubeUrl','youtubeSubscribers','facebookUrl','facebookFollowers','website','businessCategory','about'];
  const reviewRows=await db.prepare("SELECT key,value FROM platform_settings WHERE key LIKE ?").all('profile-review:%');
  const reviewContacts=new Map(reviewRows.map(row=>{let r={};try{r=JSON.parse(row.value||'{}')}catch{}return [row.key.slice('profile-review:'.length),{legalName:r.legalName||'',email:r.email||'',whatsapp:r.whatsapp||''}]}));
  const users=accounts.filter(account=>['creator','brand'].includes(account.role)).map(account=>{
   const d=safeDetails(account.details),profile=profileMap.get(account.id),received=inquiries.filter(i=>i.creatorId===account.id),sent=inquiries.filter(i=>i.brandId===account.id),related=account.role==='creator'?received:sent;
   return {verificationContact:reviewContacts.get(account.id)||{},id:account.id,name:account.name,email:account.email,role:account.role,status:account.status,handle:profile?.handle||'',photoUrl:require('./profile-photo').photoUrl(account.id,d),profile:{...Object.fromEntries(fields.filter(k=>d[k]!==undefined).map(k=>[k,d[k]])),...(profile?{city:profile.city||d.city||'',category:profile.category||'',about:profile.about||d.about||''}:{})},receivedInquiries:received.length,submittedInquiries:sent.length,totalInquiries:related.length,lastInquiry:related[0]?.createdAt||null,activeSession:sessions.some(s=>s.user_id===account.id),profileComplete:!d.onboardingRequired};
  });
  const leads=await require('./lead-tracking').adminLeads(db);
  res.json({users,inquiries,leads,stats:{totalInquiries:inquiries.length,newInquiries:inquiries.filter(i=>i.status==='NEW REQUEST').length,totalUsers:users.length,activeCreators:users.filter(u=>u.role==='creator'&&u.status==='approved'&&u.profileComplete).length},statuses:inquiryStatuses});
 });
 app.patch('/api/admin/inquiries/:id',auth(['admin']),async(req,res)=>{
  if(!inquiryStatuses.includes(req.body.status))return res.status(400).json({error:'Choose a valid inquiry status.'});
  const row=await db.prepare('SELECT id,brand_id FROM collaboration_requests WHERE id=?').get(req.params.id);if(!row)return res.status(404).json({error:'Inquiry not found.'});
  if(row.brand_id && ['IN PROGRESS','COMPLETED'].includes(req.body.status) && !(await db.prepare("SELECT id FROM payments WHERE request_id=? AND status='Received' AND gateway_reference IS NOT NULL").get(row.id)))return res.status(400).json({error:'A confirmed gateway payment is required before advancing this campaign.'});
  await db.prepare('UPDATE collaboration_requests SET status=? WHERE id=?').run(req.body.status,req.params.id);res.json({ok:true});
 });
 app.get('/api/admin/settings',auth(['admin']),async(req,res)=>res.json({email:req.user.email,signIn:'Google',approvedAccountCount:3,whatsappNumber:await inquiryNumber(db)}));
 app.patch('/api/admin/settings',auth(['admin']),async(req,res)=>{
  const raw=String(req.body.whatsappNumber||'').trim(),digits=raw.replace(/\D/g,'');
  if(!/^\+?[\d ()-]+$/.test(raw)||digits.length<8||digits.length>15)return res.status(400).json({error:'Enter a WhatsApp number with its country calling code.'});
  await db.prepare("INSERT INTO platform_settings(key,value) VALUES('inquiry_whatsapp_number',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(digits);res.json({ok:true,whatsappNumber:digits});
 });
}
module.exports={installAdminPortal,inquiryStatuses};
