const { Country, State } = require('country-state-city');

function validateOnboarding(body, role, email, managedByAdmin=false) {
  const text = (key, max = 160) => String(body[key] || '').trim().slice(0, max);
  const name = text('name', 120), city = text('city', 120);
  if (!name || !city) throw Error('Enter your name and city.');
  const contactEmail=text('email',254).toLowerCase();
  if((contactEmail||!managedByAdmin)&&!/^\S+@\S+\.\S+$/.test(contactEmail))throw Error('Enter a valid contact email address.');
  for (const key of ['whatsapp', 'phone']) if (!/^\+?[\d\s()-]{7,25}$/.test(text(key))) throw Error('Enter valid WhatsApp and contact numbers.');
  const country = Country.getCountryByCode(text('country'));
  const states = country ? State.getStatesOfCountry(country.isoCode) : [];
  const state = states.find(s => s.isoCode === text('state'));
  if (!country || (states.length && !state)) throw Error('Select your country and state.');
  const result = {name, city, email:contactEmail,contactEmail, phone:text('phone'), whatsapp:text('whatsapp'), country:country.isoCode, countryName:country.name, state:state?.isoCode || '', stateName:state?.name || ''};
  const link = (key, hosts) => {
    const value = text(key, 1000);
    if (!value) return '';
    let url;
    try { url = new URL(value); } catch { throw Error(`Enter a valid ${key} link.`); }
    if (url.protocol !== 'https:' || url.username || url.password || url.port || (hosts && !hosts.includes(url.hostname.replace(/^www\./,'')))) throw Error(`Enter a valid HTTPS ${key} link.`);
    return url.href;
  };
  if (role === 'creator') {
    Object.assign(result,require('./instagram-profile').instagramProfile(text('instagramUrl',1000)));
    Object.assign(result,require('./instagram-profile').profileUsername(body.username,result.handle));
    result.age = Number(body.age);
    if (!Number.isInteger(result.age) || result.age < 1 || result.age > 120) throw Error('Enter a valid age.');
    result.youtubeUrl = link('youtubeUrl', ['youtube.com','m.youtube.com','youtu.be']);
    result.facebookUrl = link('facebookUrl', ['facebook.com','m.facebook.com']);
    for (const key of ['instagramFollowers','youtubeSubscribers','facebookFollowers']) {
      const value = body[key];
      result[key] = value === '' || value == null ? null : Number(value);
      if (result[key] !== null && (!Number.isSafeInteger(result[key]) || result[key] < 0)) throw Error('Follower and subscriber counts must be positive whole numbers or blank.');
    }
  } else if (role === 'brand') {
    result.website = link('website');
    result.businessCategory = text('businessCategory', 80);
    if (!result.businessCategory) throw Error('Select your brand category.');
  } else throw Error('Choose a creator or brand account.');
  return result;
}

async function installOnboarding(app, db, auth) {
  app.get('/api/onboarding', auth(), async (req,res) => {
    const row = await db.prepare('SELECT name,email,role,details FROM users WHERE id=?').get(req.user.id);
    const details = JSON.parse(row.details || '{}');
    const allowed = ['username','instagramUrl','whatsapp','phone','country','state','city','age','instagramFollowers','youtubeSubscribers','youtubeUrl','facebookFollowers','facebookUrl','website','businessCategory','onboardingRequired','managedByAdmin'];
    res.json({...Object.fromEntries(allowed.filter(k=>details[k] !== undefined).map(k=>[k,details[k]])),name:row.name,email:details.contactEmail||details.email||row.email,role:row.role,photoUrl:require('./profile-photo').photoUrl(req.user.id,details)});
  });
  app.post('/api/onboarding', auth(), async (req,res) => {
    const photoRow=await db.prepare('SELECT details FROM users WHERE id=?').get(req.user.id);
    const savedPhoto=JSON.parse(photoRow?.details||'{}').profilePhoto;
    if(!savedPhoto?.data||!savedPhoto.version)return res.status(400).json({error:'Upload a profile photo before finishing your profile.'});
    let details;
    const original=JSON.parse(photoRow?.details||'{}');
    try { details = validateOnboarding(req.body,req.user.role,req.user.email,!!original.managedByAdmin); }
    catch(error) { return res.status(400).json({error:error.message}); }
    if(original.managedByAdmin && req.user.role==='creator'){
      const current=await db.prepare('SELECT handle FROM creator_profiles WHERE id=?').get(req.user.id);
      details.handle=current.handle;details.username=current.handle;
    }
    const mappedHandle=req.user.role==='creator'?await require('./influencer-management').instagramOwner(db,details.handle):null;
    if(mappedHandle&&mappedHandle!==req.user.id)return res.status(409).json({error:'That username is already in use. Choose another username.'});
    if (req.user.role === 'creator' && await db.prepare('SELECT id FROM creator_profiles WHERE lower(handle)=lower(?) AND id<>?').get(details.handle,req.user.id)) return res.status(409).json({error:'That username is already in use. Choose another username.'});
    try{await db.transaction(async()=>{
      if(original.managedByAdmin && req.user.role==='creator'){
        const manager=require('./influencer-management');
        await manager.lockNames(db);
        const newInstagram=require('./instagram-profile').instagramProfile(details.instagramUrl).handle;
        const oldInstagram=require('./instagram-profile').instagramProfile(original.instagramUrl).handle;
        await manager.reserveInstagram(db,newInstagram,req.user.id);
        if(oldInstagram!==newInstagram)await db.prepare('DELETE FROM platform_settings WHERE key=? AND value=?').run(manager.instagramKey(oldInstagram),req.user.id);
      }
      const row = await db.prepare('SELECT details FROM users WHERE id=?').get(req.user.id);
      const saved = {...JSON.parse(row.details || '{}'),...details,onboardingRequired:false,onboardingCompleted:true};
      await db.prepare('UPDATE users SET name=?,details=? WHERE id=?').run(details.name,JSON.stringify(saved),req.user.id);
      if (req.user.role === 'creator') await db.prepare('UPDATE creator_profiles SET handle=?,city=?,followers=? WHERE id=?').run(details.handle,details.city,details.instagramFollowers || 0,req.user.id);
      else await db.prepare('UPDATE business_profiles SET category=?,city=? WHERE id=?').run(details.businessCategory,details.city,req.user.id);
    })}catch(error){return res.status(409).json({error:error.message})}
    res.json({ok:true,role:req.user.role});
  });
}
module.exports = { validateOnboarding, installOnboarding };
