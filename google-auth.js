const crypto = require('node:crypto');
const {
  OAuth2Client
} = require('google-auth-library');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
async function installGoogleAuth(app, db, {
  createSession,
  OAuthClient = OAuth2Client,
  adminEmailAllowed = require('./admin-access').isAdminEmail
}) {
  await db.exec(`CREATE TABLE IF NOT EXISTS oauth_states (
    state_hash TEXT PRIMARY KEY, browser_hash TEXT NOT NULL, verifier TEXT NOT NULL,
    nonce TEXT NOT NULL, role TEXT NOT NULL, link_user_id TEXT, expires INTEGER NOT NULL
  ); CREATE TABLE IF NOT EXISTS oauth_identities (
    provider TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id),
    PRIMARY KEY(provider, subject), UNIQUE(provider, user_id)
  );`);
  const config = () => {
    const {
      GOOGLE_CLIENT_ID: clientId,
      GOOGLE_CLIENT_SECRET: clientSecret,
      GOOGLE_REDIRECT_URI: redirectUri
    } = process.env;
    if (!clientId || !clientSecret || !redirectUri) return null;
    try {
      const url = new URL(redirectUri);
      if (url.pathname !== '/api/auth/google/callback' || url.search || url.hash || url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) return null;
    } catch {
      return null;
    }
    return {
      clientId,
      clientSecret,
      redirectUri
    };
  };
  app.get('/api/auth/providers', (req, res) => res.json({
    google: !!config(),
    instagram: process.env.INSTAGRAM_UNIFIED_VISIBLE === 'true' && !!require('./instagram-auth').instagramConfig()
  }));
  app.get('/api/auth/google', async (req, res) => {
    const settings = config();
    if (!settings) return res.redirect(req.query.role==='admin'?'/admin#admin-error=not-configured':'/#auth-error=not-configured');
    const role = req.query.role;
    if (!['creator', 'brand', 'admin'].includes(role)) return res.status(400).json({
      error: 'Choose creator or brand.'
    });
    if(role==='brand' && ['login','signup'].includes(req.query.intent))return res.status(400).json({error:'Businesses can send requirements without an account.'});
    if (role!=='admin' && req.user && ['blocked', 'rejected'].includes(req.user.status)) return res.sendStatus(403);
    const intent=role==='admin'?'':(['login','signup'].includes(req.query.intent)?req.query.intent:'');
    const state = crypto.randomBytes(32).toString('base64url');
    const browser = crypto.randomBytes(32).toString('base64url');
    const verifier = crypto.randomBytes(48).toString('base64url');
    const nonce = crypto.randomBytes(32).toString('base64url');
    await db.prepare('DELETE FROM oauth_states WHERE expires < ?').run(Date.now());
    await db.prepare('INSERT INTO oauth_states VALUES(?,?,?,?,?,?,?)').run(hash(state), hash(browser), verifier, nonce, intent?intent+':'+role:role, role==='admin'||intent?null:req.user?.id || null, Date.now() + 600000);
    res.cookie(role==='admin'?'google_admin_oauth':'google_oauth', browser, {
      httpOnly: true,
      secure: settings.redirectUri.startsWith('https:'),
      sameSite: 'lax',
      path: '/api/auth/google',
      maxAge: 600000
    });
    const client = new OAuthClient(settings.clientId, settings.clientSecret, settings.redirectUri);
    res.redirect(client.generateAuthUrl({
      scope: ['openid', 'email', 'profile'],
      state,
      nonce,
      code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      prompt: 'select_account'
    }));
  });
  app.get('/api/auth/google/callback', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const settings = config();
    let adminFlow=false;
    const fail = code => res.redirect((adminFlow?'/admin#admin-error=':'/#auth-error=') + code);
    if (!settings) return fail('not-configured');
    const state = typeof req.query.state === 'string' && (await db.prepare('SELECT * FROM oauth_states WHERE state_hash=?').get(hash(req.query.state)));
    adminFlow=state?.role==='admin';
    const cookieName=adminFlow?'google_admin_oauth':'google_oauth',browser=req.cookies[cookieName];
    res.clearCookie(cookieName,{path:'/api/auth/google'});
    if (!state || !browser || state.browser_hash !== hash(browser) || state.expires < Date.now()) return fail('invalid-state');
    await db.prepare('DELETE FROM oauth_states WHERE state_hash=?').run(state.state_hash);
    if (req.query.error) return fail('cancelled');
    if (typeof req.query.code !== 'string') return fail('invalid-response');
    try {
      const client = new OAuthClient(settings.clientId, settings.clientSecret, settings.redirectUri);
      const {
        tokens
      } = await client.getToken({
        code: req.query.code,
        codeVerifier: state.verifier
      });
      if (!tokens.id_token) return fail('invalid-response');
      const ticket = await client.verifyIdToken({
        idToken: tokens.id_token,
        audience: settings.clientId
      });
      const identity = ticket.getPayload();
      if (!identity?.sub || !identity.email || identity.email_verified !== true || identity.nonce !== state.nonce) return fail('invalid-response');
      const email = identity.email.toLowerCase();
      const linked = await db.prepare("SELECT u.* FROM oauth_identities i JOIN users u ON u.id=i.user_id WHERE i.provider='google' AND i.subject=?").get(identity.sub);
      const parts=state.role.split(':'),intent=parts.length===2?parts[0]:'',accountRole=parts.at(-1);
      if(adminFlow) {
        adminFlow=true;
        if(!adminEmailAllowed(email))return fail('not-registered');
        let administrator=await db.prepare('SELECT * FROM users WHERE lower(email)=?').get(email);
        if(administrator && ['blocked','rejected'].includes(administrator.status))return fail('inactive-account');
        if(linked && administrator && linked.id!==administrator.id)return fail('not-registered');
        if(!administrator){
          const uid=crypto.randomUUID();
          await db.transaction(async()=>{
            await db.prepare("INSERT INTO users(id,name,email,password,role,status,details) VALUES(?,?,?,NULL,'admin','approved',?)").run(uid,'Admin',email,JSON.stringify({authProvider:'google',emailVerified:true,onboardingRequired:false,createdAt:new Date().toISOString()}));
            if(!linked)await db.prepare("INSERT INTO oauth_identities VALUES('google',?,?)").run(identity.sub,uid);
          });
          administrator=await db.prepare('SELECT * FROM users WHERE id=?').get(uid);
        }
        await createSession(req,res,administrator.id,{adminIdentity:{email,subject:identity.sub}});
        return res.redirect('/admin');
      }
      const existing=linked||await db.prepare('SELECT * FROM users WHERE lower(email)=?').get(email);
      if(intent==='signup' && existing && ['creator','brand'].includes(existing.role))return fail(existing.role==='creator'?'registered-creator':'registered-business');
      if(intent==='login' && existing?.role==='brand')return fail('business-account');
      let user = linked;
      if(intent && existing?.role==='admin'){
        if(['blocked','rejected'].includes(existing.status))return fail('inactive-account');
        const details={...JSON.parse(existing.details||'{}'),authProvider:'google',emailVerified:true,onboardingRequired:true};
        await db.transaction(async()=>{
          await db.prepare("UPDATE users SET name=?,role='creator',details=? WHERE id=?").run(String(identity.name||existing.name).slice(0,120),JSON.stringify(details),existing.id);
          if(!await db.prepare('SELECT id FROM creator_profiles WHERE id=?').get(existing.id))await db.prepare("INSERT INTO creator_profiles(id,handle,city,category,followers,views,rating,engagement,about) VALUES(?,?,'','Lifestyle',0,0,0,0,'')").run(existing.id,'creator_'+existing.id.replaceAll('-','').slice(0,12));
          if(!linked)await db.prepare("INSERT INTO oauth_identities VALUES('google',?,?)").run(identity.sub,existing.id);
        });
        user=await db.prepare('SELECT * FROM users WHERE id=?').get(existing.id);
      }else if(intent==='login' && !linked && existing){
        if(['blocked','rejected'].includes(existing.status))return fail('inactive-account');
        // Explicit Google-only login proves control of the registered email before migration.
        await db.prepare("INSERT INTO oauth_identities VALUES('google',?,?)").run(identity.sub,existing.id);user=existing;
      }
      if (state.link_user_id) {
        const local = await db.prepare('SELECT * FROM users WHERE id=?').get(state.link_user_id);
        if (!local || ['blocked', 'rejected'].includes(local.status) || local.email.toLowerCase() !== email || linked && linked.id !== local.id) return fail('link-conflict');
        if (!linked) await db.prepare("INSERT INTO oauth_identities VALUES('google',?,?)").run(identity.sub, local.id);
        user = local;
      } else if (!user) {
        // Never silently link a password account solely by its matching email.
        if (await db.prepare('SELECT id FROM users WHERE lower(email)=?').get(email)) return fail('account-exists');
        const uid = crypto.randomUUID();
        const name = String(identity.name || email.split('@')[0]).slice(0, 120);
        await db.transaction(async () => {
          await db.prepare("INSERT INTO users(id,name,email,password,role,status,details) VALUES(?,?,?,NULL,?,'approved',?)").run(uid, name, email, accountRole, JSON.stringify({
            authProvider: 'google',
            emailVerified: true,
            onboardingRequired: true
          }));
          if (accountRole === 'creator') await db.prepare("INSERT INTO creator_profiles(id,handle,city,category,followers,views,rating,engagement,about) VALUES(?,?,'','Lifestyle',0,0,0,0,'')").run(uid, 'creator_' + uid.replaceAll('-', '').slice(0, 12));else await db.prepare("INSERT INTO business_profiles VALUES(?,'','','')").run(uid);
          await db.prepare("INSERT INTO oauth_identities VALUES('google',?,?)").run(identity.sub, uid);
          await db.prepare('INSERT INTO notifications(id,user_id,message) VALUES(?,?,?)').run(crypto.randomUUID(), uid, 'Google account connected. Your account is ready to use.');
          for (const admin of await db.prepare("SELECT id FROM users WHERE role='admin'").all()) await db.prepare('INSERT INTO notifications(id,user_id,message) VALUES(?,?,?)').run(crypto.randomUUID(), admin.id, `New ${accountRole} Google registration: ${name}. Account active.`);
        });
        user = await db.prepare('SELECT * FROM users WHERE id=?').get(uid);
      }
      if (['blocked', 'rejected'].includes(user.status)) return fail('inactive-account');
      user = await require('./account-access').approvePendingAccount(db, user);
      await createSession(req, res, user.id);
      res.redirect(JSON.parse(user.details || '{}').onboardingRequired ? '/#onboarding' : '/#dashboard');
    } catch (error) {
      console.error('Google OAuth failed:', error.name); // Do not log codes or tokens.
      fail('failed');
    }
  });
}
module.exports = {
  installGoogleAuth
};
