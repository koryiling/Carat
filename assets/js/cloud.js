/* Carat 克拉岛 · 云端账号（Supabase）阶段 1：登录 / 注册 / 个人资料
   publishable key 可以放在前端；secret key 绝不能放这里。 */
(function (G) {
  const URL_ = 'https://plkqudzorxqkoueiurix.supabase.co';
  const KEY = 'sb_publishable_M81kgc9rsP47K3RYwDWbhQ_i3HXkAR8';
  const off = G.CARAT_DEMO || /[?&](demo|local)=1/.test(location.search) || !G.supabase;
  const sb = off ? null : G.supabase.createClient(URL_, KEY, { auth: { persistSession: true, storageKey: 'carat_cloud_auth' } });
  const mail = u => String(u).trim().toLowerCase() + '@carat.app';
  const err = (code, msg) => { const e = new Error(msg || code); e.code = code === 'CLOUD' ? (msg || code) : code; e.cloud = true; return e; };
  const MAP = { 'Invalid login credentials': 'LOGIN_FAILED', 'User already registered': 'USERNAME_TAKEN' };
  const wrap = e => err(MAP[e.message] || 'CLOUD', e.message);

  async function loadMe(id) {
    const [p, a] = await Promise.all([
      sb.from('profiles').select('*').eq('id', id).single(),
      sb.from('admin_accounts').select('*').eq('user_id', id).maybeSingle()
    ]);
    if (p.error) throw wrap(p.error);
    return { profile: p.data, admin: a.data || null };
  }
  async function signIn(q, pw) {
    let username = String(q).trim();
    if (/^\d{5}$/.test(username)) { // 用 5 位数 ID 登录
      const r = await sb.from('profiles').select('username').eq('display_id', username).maybeSingle();
      if (r.data) username = r.data.username;
    }
    const r = await sb.auth.signInWithPassword({ email: mail(username), password: pw });
    if (r.error) throw wrap(r.error);
    sb.from('profiles').update({ last_login_at: new Date().toISOString() }).eq('id', r.data.user.id).then(() => {});
    return loadMe(r.data.user.id);
  }
  async function signUp(username, pw, nickname) {
    const r = await sb.auth.signUp({ email: mail(username), password: pw, options: { data: { username, nickname } } });
    if (r.error) throw wrap(r.error);
    if (!r.data.session) throw err('CLOUD', 'Supabase 需要关闭 Confirm email');
    return loadMe(r.data.user.id);
  }
  async function signOut() { if (sb) await sb.auth.signOut(); }
  // 本地资料改动 → 同步到云端（失败不影响本地）
  const FIELDS = { nickname: 'nickname', signature: 'signature', region: 'region' };
  async function pushProfile(cloudId, patch) {
    if (!sb || !cloudId) return;
    const row = {};
    Object.keys(patch).forEach(k => { if (FIELDS[k]) row[FIELDS[k]] = patch[k]; });
    if (patch.gender) { row.gender = patch.gender; row.birthday = patch.birthday; row.profile_done = true; }
    if (!Object.keys(row).length) return;
    const r = await sb.from('profiles').update(row).eq('id', cloudId);
    if (r.error) console.warn('[cloud] profile sync failed', r.error.message);
  }
  const C = G.CaratStore;
  if (sb && C) {
    const up = C.updateProfile, cp = C.completeProfile;
    C.updateProfile = (id, patch) => { const r = up(id, patch); const u = C.S.users[id]; pushProfile(u && u.cloudId, patch); return r; };
    C.completeProfile = (id, v) => { const r = cp(id, v); const u = C.S.users[id]; pushProfile(u && u.cloudId, { gender: u.gender, birthday: u.birthday }); return r; };
  }
  G.CaratCloud = { on: !off, signIn, signUp, signOut, pushProfile, loadMe };
})(typeof window !== 'undefined' ? window : globalThis);
