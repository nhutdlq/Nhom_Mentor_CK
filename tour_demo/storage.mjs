import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

// Owns the connection, parameter binding and transaction boundary.
export class SQLiteStore {
 constructor(path) {
  this.db=new DatabaseSync(path);
  this.db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
  this.db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
 }
 one(sql,...values){return this.db.prepare(sql).get(...values);}
 all(sql,...values){return this.db.prepare(sql).all(...values);}
 run(sql,...values){return this.db.prepare(sql).run(...values);}
 tx(fn){this.db.exec('BEGIN IMMEDIATE');try{const result=fn();this.db.exec('COMMIT');return result;}catch(error){this.db.exec('ROLLBACK');throw error;}}
 close(){this.db.close();}
}
export class TourDAL {
 constructor(store){this.store=store;}
 getTour(id){return this.store.one('SELECT * FROM tours WHERE id=?',id);}
 list(){return this.store.all('SELECT t.*,d.name difficulty FROM tours t JOIN difficulty_levels d ON d.id=t.difficulty_id ORDER BY t.id');}
}
export class DifficultyLevelDAL {
 constructor(store){this.store=store;}
 list(){return this.store.all('SELECT * FROM difficulty_levels ORDER BY id');}
}
export class UserDAL {
 constructor(store){this.store=store;}
 get(id){return this.store.one('SELECT id,username,name,active,must_change FROM users WHERE id=?',id);}
 list(){return this.store.all('SELECT id,username,name,active,must_change FROM users ORDER BY id');}
}
export class RoleDAL {
 constructor(store){this.store=store;}
 list(){return this.store.all('SELECT * FROM roles ORDER BY code');}
}
export class UserRoleDAL {
 constructor(store){this.store=store;}
 list(id){return this.store.all('SELECT role_code FROM user_roles WHERE user_id=? ORDER BY role_code',id).map(x=>x.role_code);}
}
export class SessionDAL {
 constructor(store){this.store=store;}
 revoke(userId){this.store.run('DELETE FROM sessions WHERE user_id=?',userId);}
}
export class AuditLogDAL {
 constructor(store){this.store=store;}
 append(actor,action,type,id,detail,now){this.store.run('INSERT INTO audit_logs(actor,action,entity_type,entity_id,detail,created_at) VALUES(?,?,?,?,?,?)',actor,action,type,String(id),detail,now);}
}
