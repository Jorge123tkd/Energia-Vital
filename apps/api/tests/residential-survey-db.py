import sqlite3
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'migrations'
db=sqlite3.connect(':memory:')
db.execute('PRAGMA foreign_keys=ON')
db.executescript((root/'001_init.sql').read_text())
db.execute("INSERT INTO admin_users(id,email,password_hash,role) VALUES('a','a@invalid.test','x','admin'),('o','o@invalid.test','x','operator')")
db.execute("INSERT INTO requests(id,type,title,status,priority) VALUES('r','consultation','QA','pending','medium')")
db.executescript((root/'030_residential_survey.sql').read_text())
def add(rev,actor='o',request='r'):
    db.execute("INSERT INTO residential_survey_versions VALUES(?,?,?,?,?,?)",(request,rev,'partial','{}',actor,'2026-11-27'))
def rejects(fn):
    try: fn()
    except sqlite3.IntegrityError: return
    raise AssertionError('must reject')
add(1)
rejects(lambda:add(1))
rejects(lambda:add(3))
rejects(lambda:add(2,'missing'))
add(2)
rejects(lambda:db.execute("UPDATE residential_survey_versions SET body_json='{}'"))
rejects(lambda:db.execute('DELETE FROM residential_survey_versions'))
db.execute("UPDATE requests SET status='cancelled' WHERE id='r'")
rejects(lambda:add(3))
assert db.execute('SELECT count(*) FROM residential_survey_versions').fetchone()==(2,)
assert db.execute('SELECT count(*) FROM customers').fetchone()==(0,)
print('PASS residential survey database: revision concurrency, immutable history, closed requests and no artificial accounts')


# Execute the actual scoped INSERT and predicates against a reduced schema.
# The separate migration suite above verifies immutability and the real trigger.
import re
route=(root.parent/'src'/'routes'/'residential.ts').read_text()
sql=re.search(r'prepare\("(INSERT INTO residential_survey_versions[^"]+)"\+guard\)',route).group(1)
guard=re.search(r'guard="( AND EXISTS\(SELECT 1 FROM admin_users[^"]+)"',route).group(1)
cases=[
 ('authorized',None,'p',0,1),
 ('wrong project',None,'wrong',0,0),
 ('operator',"UPDATE admin_users SET role='operator'",'p',0,0),
 ('inactive',"UPDATE admin_users SET is_active=0",'p',0,0),
 ('wrong category',"UPDATE request_intake SET customer_type='mipyme'",'p',0,0),
 ('unlinked',"DELETE FROM warehouse_project_links",'p',0,0),
 ('closed',"UPDATE requests SET status='completed'",'p',0,0),
 ('stale survey',None,'p',1,0),
 ('work order',"INSERT INTO commercial_quote_versions VALUES('q','r'); INSERT INTO service_work_orders VALUES('q')",'p',0,0)
]
for name,setup,project,expected,changes in cases:
 local=sqlite3.connect(':memory:')
 local.executescript("""
 CREATE TABLE requests(id TEXT,status TEXT);
 CREATE TABLE admin_users(id TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE request_intake(request_id TEXT,customer_type TEXT);
 CREATE TABLE warehouse_project_links(project_id TEXT,request_id TEXT);
 CREATE TABLE commercial_quote_versions(id TEXT,request_id TEXT);
 CREATE TABLE service_work_orders(quote_id TEXT);
 CREATE TABLE residential_survey_versions(request_id TEXT,revision INTEGER,mode TEXT,body_json TEXT,actor_id TEXT,created_at TEXT,PRIMARY KEY(request_id,revision));
 INSERT INTO requests VALUES('r','pending');
 INSERT INTO admin_users VALUES('a','admin',1);
 INSERT INTO request_intake VALUES('r','persona');
 INSERT INTO warehouse_project_links VALUES('p','r');
 """)
 if setup: local.executescript(setup)
 assert local.execute(sql+guard,('r',expected+1,'partial','{}','a','qa','r','r',expected,'r','a',project,'r')).rowcount==changes,name
 assert local.execute('SELECT COUNT(*) FROM residential_survey_versions').fetchone()[0]==changes,name
 if changes:
  assert local.execute(sql+guard,('r',1,'partial','{}','a','qa','r','r',0,'r','a','p','r')).rowcount==0
 local.close()
print('PASS residential V2 scoped insert: nine scenarios and stale retry')
