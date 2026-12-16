const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validateOnboarding}=require('../onboarding');
const basic={name:'Test Creator',email:'creator@example.com',instagramUrl:'https://instagram.com/creator.flow/',whatsapp:'9876543210',phone:'9876543210',age:24,country:'IN',state:'UP',city:'Gorakhpur'};

test('creator setup accepts blank optional socials and validates identity, location, age and links',()=>{
  const result=validateOnboarding(basic,'creator',basic.email);
  assert.equal(result.handle,'creator.flow');assert.equal(result.instagramFollowers,null);assert.equal(result.youtubeUrl,'');assert.equal(result.countryName,'India');
  for(const change of [{email:'bad'},{age:-1},{age:1.5},{state:'XX'},{instagramUrl:'https://instagram.com.evil.test/name/'},{instagramUrl:'https://instagram.com/reel/'},{youtubeUrl:'https://evil.test/video'},{facebookFollowers:-2},{website:'javascript:alert(1)',instagramFollowers:'lots'}])assert.throws(()=>validateOnboarding({...basic,...change},'creator',basic.email));
  assert.equal(validateOnboarding({...basic,email:'contact@example.com',instagramUrl:'@Creator.Flow'},'creator',basic.email).contactEmail,'contact@example.com');assert.equal(validateOnboarding({...basic,instagramUrl:'creator.flow'},'creator',basic.email).instagramUrl,'https://www.instagram.com/creator.flow/');
  const custom=validateOnboarding({...basic,username:'@My.Creator'},'creator',basic.email);assert.equal(custom.handle,'my.creator');assert.equal(custom.username,'my.creator');assert.equal(custom.instagramUrl,'https://www.instagram.com/creator.flow/');assert.equal(validateOnboarding({...basic,username:'  '},'creator',basic.email).handle,'creator.flow');
  for(const username of ['admin','bad name','x'.repeat(31),'..','@',123])assert.throws(()=>validateOnboarding({...basic,username},'creator',basic.email));
  const brand=validateOnboarding({...basic,businessCategory:'Hotel',website:''},'brand',basic.email);assert.equal(brand.website,'');assert.equal(brand.businessCategory,'Hotel');assert.equal(brand.age,undefined);
});

test('authenticated creator and brand setup persists only own profile and supports location search',async()=>{
  const base=(process.env.TEST_BASE_URL||'http://localhost:3000')+'/api';
  const call=async(path,method='GET',body,cookie)=>{const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}};
  assert.equal((await call('/onboarding')).status,401);
  const suffix=Date.now();const email=`setup-${suffix}@example.com`;
  const created=await call('/register','POST',{...basic,email,instagramUrl:`https://instagram.com/setup.${suffix}/`,dob:'2000-01-02',role:'creator',password:'TestPassword123!',confirmPassword:'TestPassword123!',terms:true});
  assert.equal(created.status,200);const cookie=created.cookie;
  const body={...basic,email,instagramUrl:`https://instagram.com/final.${suffix}/`,role:'admin',instagramFollowers:1234,youtubeSubscribers:'',facebookFollowers:''};
  assert.equal((await call('/onboarding','POST',{...body,photoUrl:'/forged',profilePhoto:{data:'forged',version:'forged'}},cookie)).status,400);
  const uploadPhoto=async cookie=>{const bytes=await require('sharp')({create:{width:40,height:40,channels:3,background:'#a64518'}}).png().toBuffer();const photo=new FormData();photo.append('photo',new Blob([bytes],{type:'image/png'}),'photo.png');const response=await fetch(base+'/profile-photo',{method:'POST',headers:{cookie},body:photo});assert.equal(response.status,200)};
  await uploadPhoto(cookie);
  const contactEmail='contact-'+suffix+'@example.com';body.email=contactEmail;body.instagramUrl='@instagram.'+suffix;body.username='chosen.'+suffix;
  assert.equal((await call('/onboarding','POST',body,cookie)).status,200);
  const own=await call('/onboarding','GET',null,cookie);assert.equal(own.data.name,basic.name);assert.equal(own.data.email,contactEmail);assert.equal(own.data.contactEmail,undefined);assert.equal(own.data.username,'chosen.'+suffix);assert.equal(own.data.instagramUrl,'https://www.instagram.com/instagram.'+suffix+'/');assert.equal(own.data.role,'creator');assert.equal(own.data.onboardingRequired,false);assert.equal(own.data.password,undefined);
  const session=await call('/session','GET',null,cookie);assert.equal(session.data.user.email,email);assert.equal(session.data.user.onboardingRequired,false);assert.equal(session.data.user.role,'creator');
  const creators=(await call('/creators?country=IN&state=UP&city=Gorakhpur&q=chosen.'+suffix)).data;
  assert.equal(creators.length,1);assert.equal(creators[0].followers,1234);for(const key of ['details','email','phone','whatsapp','age'])assert.equal(creators[0][key],undefined);
  const occupied=await call('/register','POST',{...basic,name:'Other',email:'occupied-'+suffix+'@example.com',instagramUrl:'occupied.'+suffix,dob:'2000-01-02',role:'creator',password:'TestPassword123!',confirmPassword:'TestPassword123!',terms:true});assert.equal(occupied.status,200);assert.equal((await call('/onboarding','POST',{...body,username:'OCCUPIED.'+suffix},cookie)).status,409);
  const link=(await call('/creator-link','GET',null,cookie)).data;assert.equal(link.path,'/chosen.'+suffix);
  assert.equal((await call('/onboarding','POST',{...body,username:'setup.'+suffix},cookie)).status,200);
  assert.equal((await call('/onboarding','POST',{...body,username:''},cookie)).status,200);assert.equal((await call('/creator-link','GET',null,cookie)).data.path,'/instagram.'+suffix);
  const brandEmail=`brand-setup-${suffix}@example.com`;const brand=await call('/register','POST',{name:'Brand',email:brandEmail,role:'brand',password:'TestPassword123!',terms:true});assert.equal(brand.status,200);
  await uploadPhoto(brand.cookie);
  assert.equal((await call('/onboarding','POST',{...basic,email:brandEmail,name:'My Hotel',businessCategory:'Hotel',website:''},brand.cookie)).status,200);
  const ownBrand=(await call('/onboarding','GET',null,brand.cookie)).data;assert.equal(ownBrand.businessCategory,'Hotel');assert.equal(ownBrand.website,'');assert.equal(ownBrand.role,'brand');
});
