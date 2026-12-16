const crypto = require('node:crypto');
const {rateLimit}=require('express-rate-limit');
const reserved=new Set(['admin','api','media','images','index.html','admin.js','admin.css','app.js','social.js','flow.js','style.css','social.css','flow.css','crew-theme.css','favicon.ico','robots.txt']);
function publicHandle(handle) {
  return typeof handle==='string' && /^[a-z0-9._]{1,30}$/i.test(handle) && !['.','..'].includes(handle) && !reserved.has(handle.toLowerCase());
}
function validateInquiry(body) {
  const text=(key,max,required=false)=>{
    if(body[key]!=null && typeof body[key]!=='string')throw Error('Enter valid contact and requirement details.');
    const value=(body[key]||'').trim();
    if(value.length>max || (required&&!value))throw Error(`Enter ${key==='requirements'?'your video requirement':key}.`);
    return value;
  };
  const requirements=text('requirements',3000,true),companyName=text('companyName',120),phone=text('phone',25,true),email=text('email',254,true).toLowerCase();
  const whatsapp=text('whatsapp',25,true),additionalDetails=text('additionalDetails',5000);
  const validPhone=value=>/^\+?[\d\s()-]{7,25}$/.test(value) && value.replace(/\D/g,'').length>=7 && value.replace(/\D/g,'').length<=15;
  if(!validPhone(phone) || !validPhone(whatsapp))throw Error('Enter valid mobile and WhatsApp numbers.');
  if(!/^\S+@\S+\.\S+$/.test(email))throw Error('Enter a valid email address.');
  const budget=Number(body.budget);
  if(!Number.isSafeInteger(budget)||budget<=0||budget>1000000000)throw Error('Enter your budget in whole rupees.');
  let website=text('website',1000);
  if(website){
    try{const url=new URL(/^[a-z][a-z0-9+.-]*:/i.test(website)?website:'https://'+website);if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw Error();website=url.href}
    catch{throw Error('Enter a valid company website, or leave it blank.')}
  }
  let companyInstagram=text('companyInstagram',1000);
  if(companyInstagram){
    try{
      let handle=companyInstagram.replace(/^@/,'');
      if(companyInstagram.includes('/')){const url=new URL(/^https?:\/\//i.test(companyInstagram)?companyInstagram:'https://'+companyInstagram);if(!['https:','http:'].includes(url.protocol)||!['instagram.com','www.instagram.com'].includes(url.hostname.toLowerCase())||url.username||url.password||url.port)throw Error();const parts=url.pathname.split('/').filter(Boolean);if(parts.length!==1)throw Error();handle=parts[0]}
      if(!/^[a-z0-9._]{1,30}$/i.test(handle)||['.','..','p','reel','reels','tv','stories','explore','direct','accounts'].includes(handle.toLowerCase()))throw Error();
      companyInstagram='https://www.instagram.com/'+handle.toLowerCase()+'/';
    }catch{throw Error('Enter a company Instagram username or profile link, or leave it blank.')}
  }
  let companySocials=[];
  const hasSocialMedia=body.hasSocialMedia==='yes'?'yes':body.hasSocialMedia==='no'?'no':'';
  if(body.companySocials!==undefined&&!Array.isArray(body.companySocials))throw Error('Enter valid company social links.');
  if(hasSocialMedia!=='no'&&body.companySocials){
    if(body.companySocials.length>20)throw Error('Add up to 20 company social links.');
    companySocials=body.companySocials.map(link=>{
      if(!link||typeof link.platform!=='string'||typeof link.url!=='string'||!['Instagram','Facebook','YouTube','Other'].includes(link.platform))throw Error('Choose a platform for each company social link.');
      const raw=link.url.trim();if(!raw||raw.length>1000)throw Error('Enter each company social link, or remove its empty row.');
      try{const url=new URL(/^https?:\/\//i.test(raw)?raw:'https://'+raw);if(!['https:','http:'].includes(url.protocol)||url.username||url.password||!url.hostname.includes('.'))throw Error();const hosts={Instagram:['instagram.com','www.instagram.com'],Facebook:['facebook.com','www.facebook.com','m.facebook.com','fb.com','www.fb.com'],YouTube:['youtube.com','www.youtube.com','m.youtube.com','youtu.be']};if(hosts[link.platform]&&!hosts[link.platform].includes(url.hostname.toLowerCase()))throw Error();return {platform:link.platform,url:url.href}}
      catch{throw Error('Enter a valid '+link.platform+' link, or choose Other.')}
    });
  }
  if(!companySocials.length&&companyInstagram&&hasSocialMedia!=='no')companySocials=[{platform:'Instagram',url:companyInstagram}];
  if(hasSocialMedia==='yes'&&!companySocials.length)throw Error('Add a company social link, or choose No.');
  return {requirements,companyName,phone,email,whatsapp,website,companyInstagram,hasSocialMedia,companySocials,additionalDetails,budget,currency:'INR'};
}
function installCreatorLinks(app,db,auth) {
  const creator=async handle=>{
    if(!publicHandle(handle))return null;
    const row=await db.prepare("SELECT c.id,c.handle,c.city,c.category,c.image,u.name,u.details FROM creator_profiles c JOIN users u ON u.id=c.id WHERE lower(c.handle)=lower(?) AND u.status='approved'").get(handle);
    if(!row)return null;
    const details=JSON.parse(row.details||'{}');
    if(details.onboardingRequired)return null;
    return {id:row.id,name:row.name,handle:row.handle,city:row.city,category:row.category,photoUrl:require('./profile-photo').photoUrl(row.id,details,row.image)};
  };
  const categoryProfile=async value=>{
    if(typeof value!=='string'||!value.trim()||value.length>80||/[\x00-\x1f]/.test(value))return null;
    const name=value.trim();return {id:'category:'+name.toLowerCase(),name,handle:name,isCategory:true,city:'',photoUrl:null};
  };
  require('./lead-tracking').installLeadTracking(app,db,creator,rateLimit);
  require('./lead-tracking').installLeadTracking(app,db,categoryProfile,rateLimit,'public-categories');
  app.get('/api/public-categories/:handle',async(req,res)=>{const profile=await categoryProfile(req.params.handle);if(!profile)return res.status(400).json({error:'Choose a category.'});res.json(profile)});
  app.get('/api/creator-link',auth(['creator']),async(req,res)=>{
    const row=await db.prepare('SELECT handle FROM creator_profiles WHERE id=?').get(req.user.id);
    const profile=await creator(row?.handle);
    if(!profile)return res.status(400).json({error:'Complete your creator profile to share your link.'});
    res.json({handle:profile.handle,path:'/'+encodeURIComponent(profile.handle)});
  });
  app.get('/api/public-creators/:handle',async(req,res)=>{
    const profile=await creator(req.params.handle);
    if(!profile)return res.status(404).json({error:'This creator link is not available.'});
    res.json(profile);
  });
  const submitInquiry=async(req,res,profile)=>{
    if(!profile)return res.status(404).json({error:'This creator link is not available.'});
    if(req.body.creatorId && req.body.creatorId!==profile.id)return res.status(409).json({error:'This creator link changed. Reload it before submitting.'});
    let details;
    try{details=validateInquiry(req.body);if(profile.isCategory&&profile.name.toLowerCase()==='other'){const description=typeof req.body.categoryDescription==='string'?req.body.categoryDescription.trim():'';if(!description||description.length>300)throw Error('Describe your category.');details.categoryDescription=description}}catch(error){return res.status(400).json({error:error.message})}
    const reference='INQ-'+crypto.randomBytes(8).toString('hex').toUpperCase();
    const saved={...details,categoryName:profile.isCategory?profile.name:'',source:profile.isCategory?'category-form':'creator-bio-link',entrySource:profile.isCategory?'category':await require('./lead-tracking').visitSource(db,req.body.visitToken,profile.id)||require('./lead-tracking').sourceOf(req.body.source),creatorId:profile.isCategory?null:profile.id,creatorHandle:profile.isCategory?'':profile.handle,creatorName:profile.isCategory?'':profile.name};
    await db.transaction(async()=>{
      await db.prepare("INSERT INTO collaboration_requests(id,brand_id,creator_id,title,details,budget,date) VALUES(?,NULL,?,?,?,?,?)").run(reference,profile.isCategory?null:profile.id,details.companyName?`${details.companyName} · Video requirement`:'Video requirement',JSON.stringify(saved),details.budget,'');
      for(const admin of await db.prepare("SELECT id FROM users WHERE role='admin'").all())await db.prepare('INSERT INTO notifications(id,user_id,message) VALUES(?,?,?)').run(crypto.randomUUID(),admin.id,profile.isCategory?`New category inquiry ${reference}: ${profile.name}.`:`New creator-link inquiry ${reference} for ${profile.name} (@${profile.handle}).`);
    });
    await require('./lead-tracking').mutateVisit(db,req.body.visitToken,profile.id,data=>{data.submittedReference=reference;data.draft={...details};data.consent=true}).catch(()=>{});
    const message=['CreoMela collaboration request',`Reference: ${reference}`,profile.isCategory?`Category: ${profile.name}${details.categoryDescription?' · '+details.categoryDescription:''}`:`Creator: ${profile.name} (@${profile.handle})`,`Company / name: ${details.companyName || 'Not provided'}`,`Requirement: ${details.requirements}`,`Calling number: ${details.phone}`,`WhatsApp number: ${details.whatsapp}`,`Email: ${details.email}`,`Budget: INR ${details.budget}`,`Company social media: ${details.companySocials.length?details.companySocials.map(link=>link.platform+': '+link.url).join('\n'):'Not provided'}`,`Website: ${details.website || 'Not provided'}`,`More details: ${details.additionalDetails || 'Not provided'}`].join('\n');
    const number=await require('./admin-access').inquiryNumber(db);
    res.status(201).json({ok:true,reference,whatsappUrl:'https://wa.me/'+number+'?text='+encodeURIComponent(message)});
  };
  const inquiryLimit=rateLimit({windowMs:15*60*1000,limit:10,message:{error:'Too many requests. Please try again later.'}});
  app.post('/api/public-creators/:handle/inquiries',inquiryLimit,async(req,res)=>submitInquiry(req,res,await creator(req.params.handle)));
  app.post('/api/public-categories/:handle/inquiries',inquiryLimit,async(req,res)=>submitInquiry(req,res,await categoryProfile(req.params.handle)));
  // Intake is ready for the future admin portal; no new admin UI is added here.
  app.get('/api/admin/inquiries',auth(['admin']),async(req,res)=>{
    const rows=await db.prepare("SELECT id,creator_id,details,status,created FROM collaboration_requests WHERE brand_id IS NULL AND id LIKE 'INQ-%' ORDER BY created DESC").all();
    res.json(rows.map(row=>({...row,details:JSON.parse(row.details)})));
  });
}
module.exports={publicHandle,validateInquiry,installCreatorLinks};
