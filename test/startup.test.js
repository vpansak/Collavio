const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
test('Vercel requests return safe JSON when database configuration is missing',async()=>{
 const source=`const handler=require('./server');const server=require('http').createServer(handler);server.listen(0,'127.0.0.1',()=>console.log(server.address().port))`;
 const child=spawn(process.execPath,['-e',source],{cwd:process.cwd(),env:{...process.env,VERCEL:'1',NODE_ENV:'production',DATABASE_URL:''},stdio:['ignore','pipe','pipe']});
 try{
  const port=await new Promise((resolve,reject)=>{child.stdout.once('data',d=>resolve(Number(String(d).trim())));child.once('error',reject);child.once('exit',()=>reject(Error('Server exited early')))});
  for(const path of ['/api/session','/api/creators']){
   const r=await fetch('http://127.0.0.1:'+port+path);assert.equal(r.status,503);assert.match(r.headers.get('content-type'),/application\/json/);const b=await r.json();assert.equal(b.code,'SERVICE_UNAVAILABLE');assert.ok(!JSON.stringify(b).includes('DATABASE_URL'));
  }
 }finally{child.kill();}
});
