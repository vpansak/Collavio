const {test}=require('node:test');
const assert=require('node:assert/strict');
const {creatorDetails,whatsappApplication}=require('../creator-registration');
const {videoEmbed}=require('../post-links');

test('creator signup validates location, profile URL, birth date and matching passwords',()=>{
  const body={instagramUrl:'https://www.instagram.com/creator.test/',country:'IN',state:'UP',city:'Gorakhpur',dob:'2000-01-02',phone:'+919876543210',whatsapp:'+919876543210',password:'secret-test-password',confirmPassword:'secret-test-password'};
  assert.equal(creatorDetails(body).handle,'creator.test');
  for(const change of [{instagramUrl:'https://instagram.com.evil.test/person/'},{instagramUrl:'https://instagram.com/reel/abc/'},{state:'XX'},{dob:'2000-02-31'},{confirmPassword:'different'}])assert.throws(()=>creatorDetails({...body,...change}));
  const link=new URL(whatsappApplication({...body,...creatorDetails(body),name:'Test',email:'test@example.com'},'application-test'));
  assert.equal(link.hostname,'wa.me');
  assert.match(link.searchParams.get('text'),/Application: application-test/);
  assert.ok(!link.searchParams.get('text').includes(body.password));
});

test('video embeds accept each selected provider and reject mismatched and unsafe links',()=>{
  assert.equal(videoEmbed('Direct video','https://media.example.com/original.mp4?token=test'),'https://media.example.com/original.mp4?token=test');
  assert.throws(()=>videoEmbed('Direct video','https://instagram.com/reel/abc/'));
  assert.throws(()=>videoEmbed('Direct video','http://media.example.com/original.mp4'));
  for(const [platform,url] of [['Instagram','https://www.instagram.com/reel/ABC123/'],['YouTube','https://youtu.be/abcdefghijk'],['Facebook','https://www.facebook.com/reel/123456789/'],['Google Drive','https://drive.google.com/file/d/abcdefghijk/view']])assert.match(videoEmbed(platform,url),/^https:\/\//);
  for(const [platform,url] of [['YouTube','https://youtube.com.evil.test/watch?v=abcdefghijk'],['YouTube','javascript:alert(1)'],['Instagram','https://youtube.com/watch?v=abcdefghijk'],['Google Drive','https://drive.google.com/']])assert.throws(()=>videoEmbed(platform,url));
});

test('signup activates accounts immediately; pending sessions and logins activate while moderation remains enforced',async()=>{
  const base=process.env.TEST_BASE_URL||'http://localhost:3000';
  const request=async(path,method='GET',body,cookie)=>{
    const r=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});
    return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
  };
  const suffix=Date.now().toString();
  const body={role:'creator',name:'New Creator',instagramUrl:`https://instagram.com/test.${suffix}/`,country:'IN',state:'UP',city:'Gorakhpur',dob:'2000-01-02',phone:'+919876543210',whatsapp:'+919876543210',email:`creator-${suffix}@example.com`,password:'TestPassword123!',confirmPassword:'TestPassword123!',terms:true};
  const created=await request('/register','POST',body);assert.equal(created.status,200);assert.ok(created.cookie);assert.ok(created.data.whatsappUrl);
  const cookie=created.cookie;
  const session=await request('/session','GET',null,cookie);assert.equal(session.data.user.status,'approved');assert.equal(created.data.status,'approved');
  const post={platform:'YouTube',url:'https://youtu.be/abcdefghijk'};
  assert.ok((await request('/creators')).data.some(c=>c.id===session.data.user.id));
  const admin=await request('/login','POST',{email:'admin@collab.studio',password:'DemoPass123!'});
  const setStatus=async status=>assert.equal((await request('/users/'+session.data.user.id,'PATCH',{status},admin.cookie)).status,200);
  await setStatus('pending');
  assert.equal((await request('/session','GET',null,cookie)).data.user.status,'approved');
  await setStatus('pending');
  const relogin=await request('/login','POST',{email:body.email,password:body.password});
  assert.equal(relogin.status,200);
  assert.equal((await request('/session','GET',null,relogin.cookie)).data.user.status,'approved');
  for(const status of ['blocked','rejected']) {
    await setStatus(status);
    assert.equal((await request('/login','POST',{email:body.email,password:body.password})).status,403);
    assert.equal((await request('/posts','POST',post,cookie)).status,403);
  }
  await setStatus('approved');
  assert.equal((await request('/posts','POST',post,cookie)).status,201);
  const feed=(await request('/posts?creator='+session.data.user.id)).data;
  assert.equal(feed.length,1);assert.equal(feed[0].handle,`test.${suffix}`);
  for(const key of ['email','password','details','phone','dob'])assert.equal(feed[0][key],undefined);
  const users=(await request('/dashboard','GET',null,admin.cookie)).data.users;
  const details=JSON.parse(users.find(u=>u.id===session.data.user.id).details);
  assert.equal(details.password,undefined);assert.equal(details.confirmPassword,undefined);
  const brand=await request('/register','POST',{role:'brand',name:'Instant Brand',email:`brand-${suffix}@example.com`,password:'TestPassword123!',terms:true});
  assert.equal(brand.status,200);assert.equal(brand.data.status,'approved');
  assert.equal((await request('/session','GET',null,brand.cookie)).data.user.status,'approved');
});
