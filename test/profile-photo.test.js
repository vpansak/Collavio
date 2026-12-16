const {test}=require('node:test');
const assert=require('node:assert/strict');
const sharp=require('sharp');

test('profile photos persist as sanitized thumbnails and appear on profiles, search and posts',async()=>{
  const base=(process.env.TEST_BASE_URL||'http://localhost:3000')+'/api';
  const call=async(path,method='GET',body,cookie)=>{const response=await fetch(base+path,{method,headers:{...(body instanceof FormData?{}:{'Content-Type':'application/json'}),...(cookie?{cookie}:{})},body:body?(body instanceof FormData?body:JSON.stringify(body)):undefined});return {response,data:response.headers.get('content-type')?.includes('application/json')?await response.json():null,cookie:response.headers.get('set-cookie')?.split(';')[0]}};
  const upload=(bytes,type='image/png')=>{const form=new FormData();form.append('photo',new Blob([bytes],{type}),'profile.png');return form};
  const image=await sharp({create:{width:600,height:400,channels:3,background:'#a54b27'}}).png().toBuffer();
  assert.equal((await call('/profile-photo','POST',upload(image))).response.status,401);
  const suffix=Date.now(),email=`photo-${suffix}@example.com`;
  const body={role:'creator',name:'Photo Creator',email,instagramUrl:`https://instagram.com/photo.${suffix}/`,whatsapp:'9876543210',phone:'9876543210',age:25,country:'IN',state:'UP',city:'Gorakhpur',dob:'2000-01-02',password:'TestPassword123!',confirmPassword:'TestPassword123!',terms:true,profilePhoto:{data:'forged',version:'forged'}};
  const registered=await call('/register','POST',body);assert.equal(registered.response.status,200);const cookie=registered.cookie,id=registered.data.applicationId;
  assert.equal((await call('/onboarding','GET',null,cookie)).data.photoUrl,null);
  assert.equal((await call('/profile-photo','POST',upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')),cookie)).response.status,400);
  assert.equal((await call('/profile-photo','POST',upload(Buffer.alloc(3*1024*1024+1)),cookie)).response.status,413);
  const saved=await call('/profile-photo','POST',upload(image),cookie);assert.equal(saved.response.status,200);assert.match(saved.data.photoUrl,/^\/api\/profile-photo\//);
  const photo=await fetch((process.env.TEST_BASE_URL||'http://localhost:3000')+saved.data.photoUrl);assert.equal(photo.status,200);assert.match(photo.headers.get('content-type'),/image\/jpeg/);
  const metadata=await sharp(Buffer.from(await photo.arrayBuffer())).metadata();assert.equal(metadata.width,256);assert.equal(metadata.height,256);assert.equal(metadata.format,'jpeg');assert.equal(metadata.exif,undefined);
  const details=(await call('/onboarding','GET',null,cookie)).data;assert.equal(details.photoUrl,saved.data.photoUrl);assert.equal(details.email,email);assert.equal(details.profilePhoto,undefined);
  assert.equal((await call('/onboarding','POST',body,cookie)).response.status,200);
  assert.equal((await call('/onboarding','GET',null,cookie)).data.photoUrl,saved.data.photoUrl);
  const creator=(await call('/creators/'+id)).data;assert.equal(creator.image,saved.data.photoUrl);assert.equal(creator.details,undefined);
  assert.equal((await call('/posts','POST',{platform:'Direct video',url:'https://media.example.com/video.mp4'},cookie)).response.status,201);
  const post=(await call('/posts?creator='+id)).data[0];assert.equal(post.image,saved.data.photoUrl);assert.equal(post.type,'Direct video');assert.equal(post.details,undefined);
  const replacement=await call('/profile-photo','POST',upload(image),cookie);assert.equal(replacement.response.status,200);assert.notEqual(replacement.data.photoUrl,saved.data.photoUrl);
  const brand=await call('/register','POST',{role:'brand',name:'Photo Brand',email:`brand-photo-${suffix}@example.com`,password:'TestPassword123!',terms:true});
  assert.equal((await call('/profile-photo','POST',upload(image),brand.cookie)).response.status,200);
});
