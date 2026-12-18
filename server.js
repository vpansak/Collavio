async function createApp() {
  const express = require('express'),
    bcrypt = require('bcryptjs'),
    crypto = require('crypto'),
    cookieParser = require('cookie-parser'),
    helmet = require('helmet'),
    {
      rateLimit
    } = require('express-rate-limit');
  const app = express(),
    db = require('./database').createDatabase();
  await db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT,email TEXT UNIQUE,password TEXT,role TEXT,status TEXT DEFAULT 'pending',details TEXT DEFAULT '{}'); CREATE TABLE IF NOT EXISTS creator_profiles(id TEXT PRIMARY KEY REFERENCES users(id),handle TEXT,city TEXT,category TEXT,followers INTEGER,views INTEGER,rating REAL,engagement REAL,image TEXT,cover TEXT,about TEXT,available INTEGER DEFAULT 1,verified INTEGER DEFAULT 0,featured INTEGER DEFAULT 0,budget INTEGER DEFAULT 5000); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),expires INTEGER); CREATE TABLE IF NOT EXISTS collaboration_requests(id TEXT PRIMARY KEY,brand_id TEXT REFERENCES users(id),creator_id TEXT REFERENCES users(id),title TEXT,details TEXT,budget INTEGER,date TEXT,status TEXT DEFAULT 'NEW REQUEST',created TEXT DEFAULT CURRENT_TIMESTAMP); CREATE TABLE IF NOT EXISTS saved_creators(user_id TEXT,creator_id TEXT,PRIMARY KEY(user_id,creator_id)); CREATE TABLE IF NOT EXISTS notifications(id TEXT PRIMARY KEY,user_id TEXT,message TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP); CREATE TABLE IF NOT EXISTS admin_notes(id TEXT PRIMARY KEY,request_id TEXT,note TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP); CREATE TABLE IF NOT EXISTS payments(id TEXT PRIMARY KEY,request_id TEXT,amount INTEGER,commission INTEGER,status TEXT DEFAULT 'Pending',gateway_reference TEXT); CREATE TABLE IF NOT EXISTS reviews(id TEXT PRIMARY KEY,request_id TEXT UNIQUE,creator_id TEXT,brand_id TEXT,rating REAL,comment TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP); CREATE TABLE IF NOT EXISTS portfolio_items(id TEXT PRIMARY KEY,creator_id TEXT,url TEXT,type TEXT); CREATE TABLE IF NOT EXISTS platform_settings(key TEXT PRIMARY KEY,value TEXT);`);
  await db.exec(`CREATE TABLE IF NOT EXISTS media_files(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),mime TEXT,path TEXT,name TEXT); CREATE TABLE IF NOT EXISTS business_profiles(id TEXT PRIMARY KEY REFERENCES users(id),category TEXT,city TEXT,address TEXT); CREATE TABLE IF NOT EXISTS categories(id TEXT PRIMARY KEY,name TEXT UNIQUE); CREATE TABLE IF NOT EXISTS campaigns(id TEXT PRIMARY KEY,request_id TEXT REFERENCES collaboration_requests(id),status TEXT,deliverables TEXT); CREATE TABLE IF NOT EXISTS payouts(id TEXT PRIMARY KEY,payment_id TEXT REFERENCES payments(id),creator_id TEXT,amount INTEGER,status TEXT DEFAULT 'Pending'); CREATE TABLE IF NOT EXISTS creator_ratings(id TEXT PRIMARY KEY,review_id TEXT REFERENCES reviews(id),quality INTEGER,creativity INTEGER,professionalism INTEGER,communication INTEGER,timeliness INTEGER);`);
  const id = () => crypto.randomUUID(),
    q = async (s, ...p) => await db.prepare(s).all(...p),
    one = async (s, ...p) => await db.prepare(s).get(...p),
    run = async (s, ...p) => await db.prepare(s).run(...p);
  const demo = process.env.DEMO_MODE !== 'false' && process.env.NODE_ENV !== 'production' && !process.env.VERCEL;
  if (demo && !(await one('SELECT id FROM users LIMIT 1'))) {
    const pass = bcrypt.hashSync('DemoPass123!', 12);
    for (const [uid, name, email, role] of [['admin', 'Studio Admin', 'admin@collab.studio', 'admin'], ['brand', 'The Good Company', 'brand@collab.studio', 'brand']]) await run('INSERT INTO users(id,name,email,password,role,status) VALUES(?,?,?,?,?,?)', uid, name, email, pass, role, 'approved');
    const people = [['aanya', 'Aanya Sharma', 'aanya.creates', 'Mumbai', 'Lifestyle', 128000, 245000, 4.9, 6.2, 'photo-1534528741775-53994a69daeb', 'photo-1469334031218-e382a71b716b'], ['rohan', 'Rohan Mehta', 'rohan.ontheroad', 'Bengaluru', 'Travel', 86400, 182000, 4.9, 7.1, 'photo-1500648767791-00dcc994a43e', 'photo-1464822759023-fed622ff2c3b'], ['isha', 'Isha Kapoor', 'ishaeats', 'Delhi', 'Food', 215000, 380000, 5, 8.4, 'photo-1524504388940-b1c1722653e1', 'photo-1414235077428-338989a2e8c0'], ['arjun', 'Arjun Verma', 'arjun.moves', 'Pune', 'Fitness', 64200, 92000, 4.8, 5.8, 'photo-1506794778202-cad84cf45f1d', 'photo-1534438327276-14e5300c3a48'], ['meera', 'Meera Joshi', 'meerastyled', 'Mumbai', 'Fashion', 176000, 310000, 4.9, 6.8, 'photo-1524250502761-1ac6f2e30d43', 'photo-1483985988355-763728e1935b'], ['kabir', 'Kabir Sethi', 'kabir.frames', 'Jaipur', 'Photography', 43900, 78000, 4.8, 5.4, 'photo-1517841905240-472988babdf9', 'photo-1476514525535-07fb3b4ae5f1']];
    for (const [uid, name, handle, city, category, followers, views, rating, engagement, image, cover] of people) {
      await run('INSERT INTO users(id,name,email,password,role,status) VALUES(?,?,?,?,?,?)', uid, name, uid + '@collab.studio', pass, 'creator', 'approved');
      await run('INSERT INTO creator_profiles(id,handle,city,category,followers,views,rating,engagement,image,cover,about,verified,featured) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', uid, handle, city, category, followers, views, rating, engagement, image, cover, `Creating thoughtful ${category.toLowerCase()} stories that connect people with brands they love. Based in ${city}, available for collaborations across India.`, 1, 1);
    }
  }
  app.use(helmet({
    contentSecurityPolicy: false
  }));
  app.post('/api/webhooks/razorpay', express.raw({
    type: 'application/json'
  }), async (req, res) => {
    if (!process.env.RAZORPAY_WEBHOOK_SECRET) return res.status(503).json({
      error: 'Payment integration is not configured.'
    });
    const signature = req.headers['x-razorpay-signature'];
    const expected = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(req.body).digest('hex');
    if (typeof signature !== 'string' || signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return res.sendStatus(401);
    let event;
    try {
      event = JSON.parse(req.body);
    } catch {
      return res.sendStatus(400);
    }
    if (event.event === 'payment.captured') {
      const payment = event.payload?.payment?.entity;
      const record = payment && (await one('SELECT * FROM payments WHERE id=?', payment.notes?.invoice_id || ''));
      if (!record || payment.currency !== 'INR' || payment.amount !== record.amount * 100 || payment.status !== 'captured') return res.status(400).json({
        error: 'Payment does not match an invoice.'
      });
      await run("UPDATE payments SET status='Received',gateway_reference=? WHERE id=? AND status='Pending'", payment.id, record.id);
    }
    res.json({
      ok: true
    });
  });
  app.use(express.json({
    limit: '1mb'
  }));
  app.use(cookieParser());


  app.use('/api', (req,res,next)=>{res.set('Cache-Control','no-store');next()});
  app.use('/api', rateLimit({
    windowMs: 60000,
    limit: 200
  }));
  app.use(async (req, res, next) => {
    const administrative=req.path==='/api/admin'||req.path.startsWith('/api/admin/');
    const sessionUser=await require('./session-access').loadSessionUser(db,req.cookies,{administrative,demo});
    if(sessionUser)req.user=await require('./account-access').approvePendingAccount(db,sessionUser);
    next();
  });
  const auth = roles => (req, res, next) => {
    if (req.user?.status === 'blocked' || req.user?.status === 'rejected') return res.status(403).json({
      error: 'This account is not active.'
    });
    if (!req.user) return res.status(401).json({
      error: 'Please sign in to continue.'
    });
    if (roles && !roles.includes(req.user.role)) return res.status(403).json({
      error: 'You do not have access to this action.'
    });
    next();
  };
  const notify = async (uid, message) => await run('INSERT INTO notifications(id,user_id,message) VALUES(?,?,?)', id(), uid, message);
  app.use('/api', (req, res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin) {
      try {
        if (new URL(req.headers.origin).host !== req.headers.host) return res.status(403).json({
          error: 'Invalid request origin.'
        });
      } catch {
        return res.sendStatus(403);
      }
    }
    next();
  });
  app.use('/api/admin',(req,res,next)=>{res.set('Cache-Control','no-store');next()});
  require('./admin-portal').installAdminPortal(app,db,auth);
  require('./managed-accounts').installManagedAccounts(app,db,auth);
  await require('./onboarding').installOnboarding(app, db, auth);
  require('./profile-photo').installProfilePhotos(app, db, auth);
  require('./creator-links').installCreatorLinks(app, db, auth);
  const createSession = async (req, res, userId, options={}) => {
    await require('./account-access').approvePendingAccount(db, await one('SELECT id,status FROM users WHERE id=?', userId));
    await require('./session-access').issueSession(db,req,res,userId,{...options,secure:process.env.NODE_ENV==='production'});
  };
  await require('./google-auth').installGoogleAuth(app, db, {
    createSession
  });
  require('./instagram-auth').installInstagramAuth(app,db,{createSession,auth});
  require('./verification').installVerification(app,db,auth);
  app.get('/api/notifications',auth(),async(req,res)=>{
    const rows=await q('SELECT id,message,created FROM notifications WHERE user_id=? ORDER BY created DESC LIMIT 100',req.user.id);
    const seen=await one('SELECT value FROM platform_settings WHERE key=?','notifications-read:'+req.user.id);
    let ids=[];try{ids=JSON.parse(seen?.value||'[]')}catch{}
    const read=new Set(Array.isArray(ids)?ids:[]);
    res.set('Cache-Control','no-store').json(rows.map(n=>({...n,read:read.has(n.id)})));
  });
  app.post('/api/notifications/read',auth(),async(req,res)=>{
    const rows=await q('SELECT id FROM notifications WHERE user_id=? ORDER BY created DESC LIMIT 100',req.user.id);
    await run("INSERT INTO platform_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",'notifications-read:'+req.user.id,JSON.stringify(rows.map(n=>n.id)));
    res.json({ok:true});
  });
  app.get('/api/admin/session',(req,res)=>res.json({user:req.user?.adminAccess&&!['blocked','rejected'].includes(req.user.status)?req.user:null}));
  const adminLogout=(req,res)=>require('./session-access').logoutSession(db,req,res,{administrative:true});
  app.post('/api/admin/logout',adminLogout);
  app.post('/api/admin/exit',adminLogout);
  app.get('/api/session', (req, res) => res.json({
    user: req.user?.role==='admin'?null:req.user || null,
    demo
  }));
  app.post('/api/login', rateLimit({
    windowMs: 900000,
    limit: 30
  }), async (req, res) => {
    const u = await require('./managed-accounts').findCreatorLogin(db,req.body.identifier || req.body.email);
    if (!u || typeof req.body.password !== 'string' || !u.password || !(await bcrypt.compare(req.body.password, u.password))) return res.status(400).json({
      error: 'Email or password is incorrect.'
    });
    if (['blocked', 'rejected'].includes(u.status)) return res.status(403).json({
      error: 'This account is not active.'
    });
    await createSession(req, res, u.id);
    res.json({
      ok: true
    });
  });
  app.post('/api/logout',(req,res)=>require('./session-access').logoutSession(db,req,res));
  app.get('/api/locations', (req, res) => {
    const { Country, State } = require('country-state-city');
    res.json(req.query.country ? State.getStatesOfCountry(String(req.query.country)).map(s => ({code:s.isoCode,name:s.name})) : Country.getAllCountries().map(c => ({code:c.isoCode,name:c.name})));
  });
  app.post('/api/register', async (req, res) => {
    const b = { ...req.body };
    if (b.role === 'creator') {
      try { Object.assign(b, require('./creator-registration').creatorDetails(b)); }
      catch (error) { return res.status(400).json({error:error.message}); }
    }
    if (!['creator', 'brand'].includes(b.role) || !b.name || !/^\S+@\S+\.\S+$/.test(b.email) || String(b.password).length < 10 || !b.terms) return res.status(400).json({
      error: 'Complete required fields, accept the terms, and use a password of at least 10 characters.'
    });
    if (await one('SELECT id FROM users WHERE email=?', b.email.toLowerCase())) return res.status(409).json({
      error: 'An account already exists with that email.'
    });
    if (b.role === 'creator' && await require('./influencer-management').instagramOwner(db,String(b.handle||'').toLowerCase())) return res.status(409).json({error:'That username is already registered. Choose another username.'});
    if (b.role === 'creator' && (await one('SELECT id FROM creator_profiles WHERE lower(handle)=lower(?)', b.handle || ''))) return res.status(409).json({
      error: 'That username is already registered. Choose another username.'
    });
    const uid = id();
    await run("INSERT INTO users(id,name,email,password,role,status,details) VALUES(?,?,?,?,?,'approved',?)", uid, b.name, b.email.toLowerCase(), await bcrypt.hash(b.password, 12), b.role, JSON.stringify(Object.fromEntries(Object.entries(b).filter(([k]) => !['password', 'confirmPassword', 'terms', 'profilePhoto', 'photoUrl'].includes(k)))));
    if (b.role === 'creator') await run('INSERT INTO creator_profiles(id,handle,city,category,followers,views,rating,engagement,about,budget) VALUES(?,?,?,?,?,?,?,?,?,?)', uid, b.handle || b.name.toLowerCase().replace(/\W/g, ''), b.city || '', b.category || 'Lifestyle', Number(b.followers) || 0, Number(b.views) || 0, 0, Number(b.engagement) || 0, b.about || '', Number(b.budget) || 5000);
    if (b.role === 'brand') await run('INSERT INTO business_profiles VALUES(?,?,?,?)', uid, b.businessCategory || '', b.city || '', b.address || '');
    if (b.role === 'creator') for (const key of ['reels', 'youtube', 'portfolio', 'intro']) {
      if (b[key] && /^https:\/\//.test(b[key])) await run('INSERT INTO portfolio_items VALUES(?,?,?,?)', id(), uid, b[key], key);
    }
    await notify('admin', `New ${b.role} registration: ${b.name}. Account active.`);
    await notify(uid, 'Your account is ready to use.');
    await createSession(req, res, uid);
    res.json({ok:true, applicationId:uid, status:'approved'});
  });
  app.get('/api/creators', async (req, res) => {
    const suggest=req.query.suggest==='1',term=String(req.query.q||'').trim().toLowerCase().replace(/^@/,'');
    if(suggest&&!term)return res.json([]);
    let rows = await q("SELECT c.id,u.name,c.handle,c.city,c.category,c.followers,c.views,c.rating,c.engagement,c.image,c.cover,c.about,c.available,c.verified,c.featured,u.details FROM creator_profiles c JOIN users u ON u.id=c.id WHERE u.status='approved'"+(suggest?" AND lower(u.email) NOT LIKE '%@collab.studio'":""));
    const reviewBadges=await require('./verification').badgeMap(db);
    rows = rows.filter(c=>!JSON.parse(c.details || '{}').onboardingRequired).map(c=>{
      const {details,...profile}=c;const location=JSON.parse(details || '{}');
      return {...profile,reviewBadge:reviewBadges[profile.id]||null,image:require('./profile-photo').photoUrl(profile.id,location,profile.image),country:location.country || '',state:location.state || ''};
    }).filter(c=>(!req.query.country || c.country===req.query.country) && (!req.query.state || c.state===req.query.state));
    if(suggest){rows=rows.filter(c=>c.handle.toLowerCase().startsWith(term)||c.name.toLowerCase().split(/\s+/).some(word=>word.startsWith(term)));rows.sort((a,b)=>a.name.localeCompare(b.name));return res.json(rows.slice(0,30))}
    const s = String(req.query.q || '').toLowerCase();
    rows = rows.filter(c => s.split(/\s+/).filter(t => !['in', 'creator', 'creators', 'a', 'the', 'and'].includes(t)).every(t => [c.name, c.handle, c.city, c.category, c.about].join(' ').toLowerCase().includes(t)) && (!req.query.category || c.category === req.query.category) && (!req.query.city || c.city === req.query.city) && (!req.query.available || c.available));
    const budgetIds = new Set(req.query.budget ? (await q('SELECT id FROM creator_profiles WHERE budget<=?', Number(req.query.budget))).map(c => c.id) : []);
    if (req.query.budget) rows = rows.filter(c => budgetIds.has(c.id));
    const sort = {
      followers: 'followers',
      views: 'views',
      rating: 'rating',
      engagement: 'engagement'
    }[req.query.sort];
    if (sort) rows.sort((a, b) => b[sort] - a[sort]);
    res.json(rows);
  });
  app.get('/api/creators/:id', async (req, res) => {
    const c = await one("SELECT c.id,u.name,c.handle,c.city,c.category,c.followers,c.views,c.rating,c.engagement,c.image,c.cover,c.about,c.available,c.verified,u.details FROM creator_profiles c JOIN users u ON c.id=u.id WHERE c.id=? AND u.status='approved'", req.params.id);
    if (!c || JSON.parse(c.details || '{}').onboardingRequired) return res.status(404).json({
      error: 'Creator not found.'
    });
    const {details,...publicProfile}=c;
    res.json({
      ...publicProfile,
      reviewBadge:(await require('./verification').badgeMap(db))[c.id]||null,
      image:require('./profile-photo').photoUrl(c.id,details,c.image),
      portfolio: await q('SELECT * FROM portfolio_items WHERE creator_id=?', c.id),
      reviews: await q('SELECT rating,comment,created FROM reviews WHERE creator_id=?', c.id)
    });
  });
  app.get('/api/dashboard', auth(), async (req, res) => {
    let requests = await q('SELECT r.*,u.name creator_name,b.name brand_name FROM collaboration_requests r JOIN users u ON u.id=r.creator_id JOIN users b ON b.id=r.brand_id');
    if (req.user.role !== 'admin') requests = requests.filter(r => r.brand_id === req.user.id || r.creator_id === req.user.id);
    res.json({
      requests,
      notifications: await q('SELECT * FROM notifications WHERE user_id=? ORDER BY created DESC', req.user.id),
      saved: (await q('SELECT creator_id FROM saved_creators WHERE user_id=?', req.user.id)).map(x => x.creator_id),
      payments: req.user.role === 'admin' ? await q('SELECT * FROM payments') : await q('SELECT p.* FROM payments p JOIN collaboration_requests r ON r.id=p.request_id WHERE r.brand_id=?', req.user.id),
      users: req.user.role === 'admin' ? await q('SELECT id,name,email,role,status,details FROM users') : [],
      profile: req.user.role === 'creator' ? await one('SELECT * FROM creator_profiles WHERE id=?', req.user.id) : null
    });
  });
  app.post('/api/saved/:id', auth(['brand']), async (req, res) => {
    const exists = await one('SELECT * FROM saved_creators WHERE user_id=? AND creator_id=?', req.user.id, req.params.id);
    if (exists) await run('DELETE FROM saved_creators WHERE user_id=? AND creator_id=?', req.user.id, req.params.id);else await run('INSERT INTO saved_creators VALUES(?,?)', req.user.id, req.params.id);
    res.json({
      saved: !exists
    });
  });
  app.post('/api/requests', auth(['brand']), async (req, res) => {
    if(req.user.onboardingRequired)return res.status(400).json({error:'Complete your profile to contact creators.'});
    if (req.user.status !== 'approved') return res.status(403).json({
      error: 'This account is not active.'
    });
    const b = req.body;
    if (!b.title || !b.details || !b.creator_id || !b.date || !(Number(b.budget) > 0)) return res.status(400).json({
      error: 'Complete the campaign brief, date and budget.'
    });
    if (!(await one("SELECT id FROM users WHERE id=? AND role='creator' AND status='approved'", b.creator_id))) return res.status(400).json({
      error: 'Creator is not available.'
    });
    const rid = 'COL-' + crypto.randomBytes(4).toString('hex').toUpperCase();
    await run('INSERT INTO collaboration_requests(id,brand_id,creator_id,title,details,budget,date) VALUES(?,?,?,?,?,?,?)', rid, req.user.id, b.creator_id, b.title, b.details, Number(b.budget), b.date);
    await notify('admin', `New collaboration request ${rid}`);
    await notify(req.user.id, `Request ${rid} submitted. Our team will be in touch.`);
    res.json({
      id: rid
    });
  });
  const statuses = ['NEW REQUEST', 'UNDER REVIEW', 'BRAND CONTACTED', 'CREATOR CONTACTED', 'CREATOR INTERESTED', 'PRICE NEGOTIATION', 'PRICE FINALIZED', 'AWAITING PAYMENT', 'PAYMENT RECEIVED', 'COLLABORATION CONFIRMED', 'IN PROGRESS', 'CONTENT SUBMITTED', 'COMPLETED', 'CANCELLED'];
  app.get('/api/statuses', (req, res) => res.json(statuses));
  app.patch('/api/requests/:id', auth(['admin']), async (req, res) => {
    const r = await one('SELECT * FROM collaboration_requests WHERE id=?', req.params.id);
    if (!r) return res.sendStatus(404);
    if (!statuses.includes(req.body.status)) return res.status(400).json({
      error: 'Invalid status'
    });
    if (['PAYMENT RECEIVED', 'COLLABORATION CONFIRMED', 'IN PROGRESS', 'CONTENT SUBMITTED', 'COMPLETED'].includes(req.body.status) && !(await one("SELECT id FROM payments WHERE request_id=? AND status='Received' AND gateway_reference IS NOT NULL", r.id))) return res.status(400).json({
      error: 'A confirmed gateway payment is required before advancing this campaign.'
    });
    await run('UPDATE collaboration_requests SET status=? WHERE id=?', req.body.status, r.id);
    if (req.body.note) await run('INSERT INTO admin_notes(id,request_id,note) VALUES(?,?,?)', id(), r.id, req.body.note);
    await notify(r.brand_id, `${r.id}: ${req.body.status}`);
    await notify(r.creator_id, `${r.id}: ${req.body.status}`);
    res.json({
      ok: true
    });
  });
  app.get('/api/requests/:id/notes', auth(['admin']), async (req, res) => res.json(await q('SELECT * FROM admin_notes WHERE request_id=?', req.params.id)));
  app.patch('/api/users/:id', auth(['admin']), async (req, res) => {
    if (!['approved', 'rejected', 'blocked', 'pending'].includes(req.body.status)) return res.sendStatus(400);
    if (req.params.id === req.user.id) return res.status(400).json({
      error: 'You cannot change your own admin access.'
    });
    await run('UPDATE users SET status=? WHERE id=?', req.body.status, req.params.id);
    await notify(req.params.id, `Your account is ${req.body.status}.`);
    res.json({
      ok: true
    });
  });
  app.post('/api/payments', auth(['admin']), async (req, res) => {
    const b = req.body;
    if (!(await one('SELECT id FROM collaboration_requests WHERE id=?', b.request_id)) || !(b.amount > 0) || b.commission < 0 || b.commission > b.amount) return res.status(400).json({
      error: 'Choose a valid request, amount and commission.'
    });
    await run('INSERT INTO payments(id,request_id,amount,commission) VALUES(?,?,?,?)', 'INV-' + crypto.randomBytes(4).toString('hex').toUpperCase(), b.request_id, Number(b.amount), Number(b.commission));
    res.json({
      ok: true
    });
  });
  app.get('/api/payments/:id/invoice', auth(), async (req, res) => {
    const p = await one('SELECT p.*,r.brand_id FROM payments p JOIN collaboration_requests r ON r.id=p.request_id WHERE p.id=?', req.params.id);
    if (!p || req.user.role !== 'admin' && p.brand_id !== req.user.id) return res.sendStatus(403);
    res.type('text/plain').send(`CREOMELA — INVOICE\n${p.id}\nRequest: ${p.request_id}\nAmount: INR ${p.amount}\nStatus: ${p.status}\nPayment provider not configured. This invoice does not confirm payment.`);
  });
  app.patch('/api/profile', auth(), async (req, res) => {
    const b = req.body;
    if (!b.name || !b.city) return res.status(400).json({
      error: 'Name and city are required.'
    });
    await run('UPDATE users SET name=? WHERE id=?', b.name, req.user.id);
    if (req.user.role === 'creator') await run('UPDATE creator_profiles SET city=?,about=?,available=? WHERE id=?', b.city, b.about || '', b.available ? 1 : 0, req.user.id);
    res.json({
      ok: true
    });
  });
  app.get('/api/posts', async (req, res) => {
    const rows = await q("SELECT p.*,c.handle,c.image,c.category,c.rating,u.name,u.details FROM portfolio_items p JOIN users u ON u.id=p.creator_id JOIN creator_profiles c ON c.id=u.id WHERE u.status='approved' ORDER BY p.id DESC");
    const posts = [];
    const reviewBadges=await require('./verification').badgeMap(db);
    for (const item of rows) {
      if (req.query.creator && item.creator_id !== req.query.creator) continue;
      const {details,...publicPost}=item;
      if(JSON.parse(details || '{}').onboardingRequired)continue;
      let instagramUrl = '';
      try { instagramUrl = require('./instagram-profile').instagramProfile(JSON.parse(details || '{}').instagramUrl).instagramUrl; } catch {}
      try { posts.push({...publicPost,reviewBadge:reviewBadges[item.creator_id]||null,instagramUrl,image:require('./profile-photo').photoUrl(item.creator_id,details,item.image),embed:require('./post-links').videoEmbed(item.type,item.url)}); } catch {}
    }
    res.json(req.query.creator ? posts : posts.slice(0,100));
  });
  app.post('/api/posts', auth(['creator']), async (req, res) => {
    if(req.user.onboardingRequired)return res.status(400).json({error:'Complete your profile before posting.'});
    if (req.user.status !== 'approved') return res.status(403).json({error:'This account is not active.'});
    const {platform,url} = req.body;
    let embed;
    try { embed = require('./post-links').videoEmbed(platform,url); }
    catch (error) { return res.status(400).json({error:error.message}); }
    const postId = Date.now().toString().padStart(16,'0') + '-' + id();
    await run('INSERT INTO portfolio_items VALUES(?,?,?,?)',postId,req.user.id,url,platform);
    res.status(201).json({id:postId,embed});
  });
  app.post('/api/portfolio', auth(['creator']), async (req, res) => {
    if(req.user.onboardingRequired)return res.status(400).json({error:'Complete your profile before posting.'});
    if (req.user.status !== 'approved') return res.status(403).json({error:'This account is not active.'});
    const b = req.body;
    try {
      const u = new URL(b.url);
      if (u.protocol !== 'https:') throw Error();
    } catch {
      return res.status(400).json({
        error: 'Enter a valid HTTPS portfolio URL.'
      });
    }
    await run('INSERT INTO portfolio_items VALUES(?,?,?,?)', id(), req.user.id, b.url, b.type || 'video');
    res.json({
      ok: true
    });
  });
  app.post('/api/reviews', auth(['brand']), async (req, res) => {
    const b = req.body,
      r = await one("SELECT * FROM collaboration_requests WHERE id=? AND brand_id=? AND status='COMPLETED'", b.request_id, req.user.id);
    if (!r || !(b.rating >= 1 && b.rating <= 5) || !b.comment) return res.status(400).json({
      error: 'Reviews require a completed collaboration and a rating from 1 to 5.'
    });
    if (await one('SELECT id FROM reviews WHERE request_id=?', r.id)) return res.status(400).json({
      error: 'Already reviewed.'
    });
    await run('INSERT INTO reviews(id,request_id,creator_id,brand_id,rating,comment) VALUES(?,?,?,?,?,?)', id(), r.id, r.creator_id, req.user.id, Number(b.rating), b.comment);
    await run('UPDATE creator_profiles SET rating=(SELECT AVG(rating) FROM reviews WHERE creator_id=?) WHERE id=?', r.creator_id, r.creator_id);
    res.json({
      ok: true
    });
  });
  const multer = require('multer'),
    fs = require('fs');
  const uploadDirectory = process.env.VERCEL ? '/tmp/collavio-uploads' : 'data/uploads';
  fs.mkdirSync(uploadDirectory, {
    recursive: true
  });
  const upload = multer({
    dest: uploadDirectory,
    limits: {
      fileSize: 30 * 1024 * 1024,
      files: 1
    }
  });
  app.post('/api/uploads', auth(['creator']), (req,res,next)=>{if(req.user.onboardingRequired)return res.status(400).json({error:'Complete your profile before posting.'});if(req.user.status !== 'approved')return res.status(403).json({error:'This account is not active.'});if(process.env.VERCEL)return res.status(503).json({error:'Permanent media storage is not configured yet. Add portfolio links instead.'});next()}, upload.single('file'), async (req, res) => {
    if (!req.file) return res.status(400).json({
      error: 'Choose a portfolio file.'
    });
    const bytes = fs.readFileSync(req.file.path).subarray(0, 16);
    let mime;
    if (bytes[0] === 0xff && bytes[1] === 0xd8) mime = 'image/jpeg';else if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) mime = 'image/png';else if (bytes.toString('ascii', 4, 8) === 'ftyp') mime = 'video/mp4';else if (bytes.subarray(0, 4).equals(Buffer.from([26, 69, 223, 163]))) mime = 'video/webm';
    if (!mime) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({
        error: 'Use a JPEG, PNG, MP4 or WebM file.'
      });
    }
    const mediaId = req.file.filename;
    await run('INSERT INTO media_files VALUES(?,?,?,?,?)', mediaId, req.user.id, mime, req.file.path, req.file.originalname);
    await run('INSERT INTO portfolio_items VALUES(?,?,?,?)', id(), req.user.id, '/media/' + mediaId, mime.startsWith('video') ? 'uploaded video' : 'uploaded image');
    res.json({
      ok: true
    });
  });
  app.get('/media/:id', async (req, res) => {
    const m = await one('SELECT m.*,u.status FROM media_files m JOIN users u ON u.id=m.user_id WHERE m.id=?', req.params.id);
    if (!m || m.status !== 'approved' && req.user?.id !== m.user_id && req.user?.role !== 'admin') return res.sendStatus(404);
    res.type(m.mime).set('Content-Disposition', 'inline').sendFile(require('path').resolve(m.path));
  });
  app.use(express.static('public'));
  app.use((req, res) => res.sendFile(__dirname + '/public/index.html'));
  app.use((err, req, res, next) => {
    console.error(err.message);
    res.status(500).json({
      error: 'Something went wrong. Please try again.'
    });
  });
  if (!process.env.VERCEL) app.listen(Number(process.env.PORT) || 3000, '0.0.0.0', () => console.log('CreoMela running'));
  return app;
}
let ready;
module.exports = async (req, res) => {
  try {
    ready ||= createApp();
    const app = await ready;
    return app(req, res);
  } catch (error) {
    // Return JSON even when initialization fails, instead of an unhandled rejection.
    console.error('Application initialization failed:', error.name);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Retry-After', '60');
    res.end(JSON.stringify({error:'CreoMela is temporarily unavailable. Please try again shortly.',code:'SERVICE_UNAVAILABLE'}));
  }
};
if (!process.env.VERCEL) {
  ready = createApp();
  ready.catch(error => {console.error('Application startup failed:', error.message);process.exitCode=1});
}
