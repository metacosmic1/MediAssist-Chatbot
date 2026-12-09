import 'dotenv/config';
import {openDatabase} from './db.js';
import {passwordHash} from './auth.js';
const [email,password,name='MediAssist Admin']=process.argv.slice(2);
if(!email||!/^\S+@\S+\.\S+$/.test(email)||!password||password.length<12){console.error('Usage: node server/src/create-admin.js admin@example.com "LongUniquePassword123!" "Admin Name"');process.exit(1);}
const db=openDatabase();
const existing=db.prepare('SELECT id FROM users WHERE email=?').get(email.toLowerCase());
if(existing){console.error('Account already exists. For security, no existing account is promoted automatically.');process.exit(1);}
db.prepare("INSERT INTO users(name,email,password_hash,role) VALUES (?,?,?,'admin')").run(name,email.toLowerCase(),passwordHash(password));
console.log('Admin account created. Keep the password private.');db.close();
