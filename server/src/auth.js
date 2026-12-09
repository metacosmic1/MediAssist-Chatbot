import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
export const hashToken = token => crypto.createHash('sha256').update(token).digest('hex');
export const passwordHash = password => bcrypt.hashSync(password, 12);
export const verifyPassword = (password, hash) => bcrypt.compareSync(password, hash);
const sessionAgeMs = 1000*60*60*24*7;
export function issueSession(db, res, user, secure = false) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions(id_hash,user_id,expires_at) VALUES (?,?,?)').run(hashToken(token),user.id,Date.now()+sessionAgeMs);
  res.cookie('mediassist_session',token,{httpOnly:true,sameSite:'lax',secure,path:'/',maxAge:sessionAgeMs});
}
export function clearSession(db, req, res, secure = false) {
  if(req.cookies?.mediassist_session) db.prepare('DELETE FROM sessions WHERE id_hash=?').run(hashToken(req.cookies.mediassist_session));
  res.clearCookie('mediassist_session',{httpOnly:true,sameSite:'lax',secure,path:'/'});
}
export function sessionAuth(db) {
  return (req,res,next)=>{
    const token=req.cookies?.mediassist_session;
    if(token){
      const user=db.prepare(`SELECT u.id,u.name,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id_hash=? AND s.expires_at>?`).get(hashToken(token),Date.now());
      if(user)req.user=user;
    }
    next();
  };
}
export function requireUser(req,res,next){if(!req.user)return res.status(401).json({error:'Please log in to continue.'});next();}
export function requireAdmin(req,res,next){if(req.user?.role!=='admin')return res.status(403).json({error:'Admin access required.'});next();}
