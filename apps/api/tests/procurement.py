#!/usr/bin/env python3
"""Procurement integration with the existing warehouse ledger. Fictitious data only."""
import sqlite3
from pathlib import Path
db=sqlite3.connect(':memory:')
db.execute('PRAGMA foreign_keys=ON')
root=Path(__file__).resolve().parents[1]/'migrations'
for n in range(1,28):
    db.executescript(next(root.glob(f'{n:03d}_*.sql')).read_text())
db.execute("INSERT INTO admin_users(id,email,password_hash,role) VALUES('a','a@invalid.test','fake','admin'),('o','o@invalid.test','fake','operator')")
db.execute("INSERT INTO requests(id,type,title,status) VALUES('r','installation','Trabajo','approved')")
db.execute("INSERT INTO warehouse_project_links(project_id,request_id,linked_by) VALUES('p','r','a')")
db.execute("INSERT INTO warehouse_items(id,name,unit,created_by) VALUES('panel','Panel','unit','a'),('battery','Batería','unit','a')")
db.execute("INSERT INTO warehouse_project_requirements VALUES('p','panel',120000,'a')")
def reject(fn):
    try: fn()
    except sqlite3.IntegrityError: return
    raise AssertionError('Expected rejection')
reject(lambda:db.execute("INSERT INTO procurement_suppliers(id,name,country,created_by) VALUES('bad','Bad','China','o')"))
db.execute("INSERT INTO procurement_suppliers(id,name,country,created_by) VALUES('s','Fábrica ficticia','China','a')")
db.execute("INSERT INTO procurement_orders(id,supplier_id,project_id,currency,incoterm,reference,created_by) VALUES('po','s','p','USD','EXW','RFQ-1','a')")
reject(lambda:db.execute("UPDATE procurement_orders SET status='ordered',approved_by='a',approved_at='now' WHERE id='po'"))
db.execute("INSERT INTO procurement_lines VALUES('l','po','panel',120000,600000)")
def receive(id,q,item='panel',line='l'):
    db.execute("INSERT INTO warehouse_movements(id,item_id,kind,quantity_milli,actor,reference,purchase_line_id) VALUES(?,?,'receive',?,'a','test',?)",(id,item,q,line))
reject(lambda:receive('x',1000))
reject(lambda:db.execute("UPDATE procurement_orders SET status='ordered',approved_by='o',approved_at='now' WHERE id='po'"))
db.execute("UPDATE procurement_orders SET status='ordered',approved_by='a',approved_at='now' WHERE id='po'")
reject(lambda:db.execute("DELETE FROM procurement_lines WHERE id='l'"))
def shortage():
    return db.execute("SELECT uncovered_milli,shared_available_milli,ordered_not_received_milli FROM procurement_project_shortages").fetchone()
assert shortage()==(120000,0,120000)
reject(lambda:receive('x',1000,'battery'))
receive('r1',70000)
assert shortage()==(120000,70000,50000)
reject(lambda:receive('r1',70000))
reject(lambda:receive('x',51000))
reject(lambda:db.execute("UPDATE procurement_orders SET status='closed' WHERE id='po'"))
reject(lambda:db.execute("UPDATE procurement_orders SET status='cancelled' WHERE id='po'"))
db.execute("INSERT INTO warehouse_movements(id,item_id,project_id,kind,quantity_milli,actor,reference) VALUES('reserve','panel','p','reserve',70000,'a','test')")
assert shortage()==(50000,0,50000)
receive('r2',50000)
db.execute("UPDATE procurement_orders SET status='closed' WHERE id='po'")
assert shortage()==(50000,50000,0)
reject(lambda:receive('x',1000))
assert db.execute("SELECT received_milli,outstanding_milli FROM procurement_line_balances").fetchone()==(120000,0)
assert db.execute("SELECT on_hand_milli,reserved_milli FROM warehouse_balances WHERE item_id='panel'").fetchone()==(120000,70000)
print('PASS procurement: supplier, approval, partial receipt, no overreceipt, outstanding vs physical, order closure, shortage')


# Scoped purchase commitments: actual route SQL against reduced schema.
# Full physical ledger/receipt triggers were exercised above.
import re
source=(root.parent/'src'/'routes'/'warehouse.ts').read_text()
start=source.index("warehouseRoutes.post('/procurement/orders'")
end=source.index("warehouseRoutes.post('/procurement/receipts'",start)
purchase=source[start:end]
actor=re.search(r'const actorGuard="([^"]+)"',source).group(1)
link=re.search(r'guard="( AND EXISTS\(SELECT 1 FROM warehouse_project_links[^"]+)"',purchase).group(1)
create=re.search(r"prepare\('(INSERT INTO procurement_orders[^']+)'\+actorGuard\+guard\)",purchase).group(1)+actor+link
approval=re.search(r'const sql=b.decision===.approve.\?"([^"]+)"\+actorGuard:',purchase).group(1)+actor
approval+=re.search(r'const guard=proof\?\.ok&&proof\.mode===.v2.\?"([^"]+)"',purchase).group(1)
cases=[
 ('active',None,'p','r',1),('wrong project',None,'x','r',0),('wrong request',None,'p','x',0),
 ('closed',"UPDATE requests SET status='completed'",'p','r',0),
 ('cancelled',"UPDATE requests SET status='cancelled'",'p','r',0),
 ('inactive',"UPDATE admin_users SET is_active=0",'p','r',0),
 ('operator',"UPDATE admin_users SET role='operator'",'p','r',0),
 ('unlinked','DELETE FROM warehouse_project_links','p','r',0)
]
for label,setup,p,r,expected in cases:
    local=sqlite3.connect(':memory:')
    local.executescript("""
    CREATE TABLE requests(id,status);
    CREATE TABLE warehouse_project_links(project_id,request_id);
    CREATE TABLE admin_users(id,is_active,role);
    CREATE TABLE procurement_orders(id PRIMARY KEY,supplier_id,project_id,currency,incoterm,reference,created_by,status DEFAULT 'draft',approved_by,approved_at);
    INSERT INTO requests VALUES('r','pending');
    INSERT INTO warehouse_project_links VALUES('p','r');
    INSERT INTO admin_users VALUES('a',1,'admin');
    """)
    if setup: local.execute(setup)
    assert local.execute(create,('new','s',p,'USD','EXW','QA','a','a',p,r)).rowcount==expected,label
    local.execute("INSERT INTO procurement_orders(id,project_id) VALUES('existing',?)",(p,))
    assert local.execute(approval,('a','now','existing','a',r)).rowcount==expected,label
    if expected: assert local.execute(approval,('a','now','existing','a',r)).rowcount==0
    local.close()
print('PASS 16/16 scoped purchase predicates and duplicate approval guard; reduced schema')
