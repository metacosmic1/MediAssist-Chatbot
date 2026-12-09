import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export function openDatabase(file = process.env.DATABASE_PATH || './data/mediassist.sqlite') {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'patient' CHECK (role IN ('patient','admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, floor TEXT NOT NULL,
      wing TEXT NOT NULL, hours TEXT NOT NULL, description TEXT NOT NULL, icon TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS doctors (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, department_id INTEGER NOT NULL REFERENCES departments(id),
      specialty TEXT NOT NULL, available_days TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      doctor_id INTEGER NOT NULL REFERENCES doctors(id),
      visit_date TEXT NOT NULL, visit_time TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'confirmed'
        CHECK (status IN ('confirmed','cancelled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS chats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('user','assistant')),
      content TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_appointments_user ON appointments(user_id);
    CREATE INDEX IF NOT EXISTS idx_chats_user ON chats(user_id,id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_active_booking ON appointments(doctor_id,visit_date,visit_time) WHERE status='confirmed';
  `);
  // Seed only synthetic directory information: never real patient records or default passwords.
  const count = db.prepare('SELECT COUNT(*) AS n FROM departments').get().n;
  if (!count) {
    const rows = [
      [1,'Cardiology','2nd floor','East Wing','Mon–Sat, 09:00–17:00','Heart health, cardiac screening and specialist consultations','heart-pulse'],
      [2,'Neurology','3rd floor','West Wing','Mon–Fri, 09:00–16:00','Brain, spine and nervous system care','brain'],
      [3,'Orthopedics','1st floor','North Wing','Mon–Sat, 09:00–18:00','Bone, joint and musculoskeletal care','bone'],
      [4,'General Medicine','Ground floor','Central Wing','Daily, 08:00–20:00','Routine checkups, fever and general health concerns','stethoscope'],
      [5,'Pediatrics','1st floor','East Wing','Mon–Sat, 09:00–17:00','Medical care for infants, children and adolescents','baby'],
      [6,'Emergency','Ground floor','South Entrance','24 hours, 7 days','Emergency triage and urgent medical care','siren']
    ];
    const insert = db.prepare('INSERT INTO departments VALUES (?,?,?,?,?,?,?)');
    const addDoctor = db.prepare('INSERT INTO doctors VALUES (?,?,?,?,?)');
    db.transaction(() => {
      for (const row of rows) insert.run(...row);
      [[1,'Dr. Ananya Mehta',1,'Cardiologist','Mon,Wed,Fri'],[2,'Dr. Arjun Rao',2,'Neurologist','Tue,Thu,Fri'],[3,'Dr. Kavya Nair',3,'Orthopedic specialist','Mon,Wed,Sat'],[4,'Dr. Rohan Sen',4,'General physician','Mon,Tue,Wed,Thu,Fri'],[5,'Dr. Priya Shah',5,'Pediatrician','Mon,Thu,Sat']].forEach(row=>addDoctor.run(...row));
    })();
  }
  return db;
}
