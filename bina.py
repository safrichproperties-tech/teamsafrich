# Bina site/ daripada halaman.html. Jalankan: python3 bina.py
import os
D=os.path.dirname(os.path.abspath(__file__))
s=open(D+'/halaman.html',encoding='utf-8').read()
def r(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:80]); s=s.replace(a,b)
def w(p):
    os.makedirs(D+'/site/'+p,exist_ok=True); open(D+'/site/'+p+'/index.html','w',encoding='utf-8').write(s)
r('data-mode="demo"','data-mode="agent"')
r("const r=await new Promise((y,n)=>google.script.run.withSuccessHandler(y).withFailureHandler(()=>n(new Error('Tak dapat sambung. Cuba sekali lagi.')))[fn](...a));",
  "let r;try{const q=await fetch('/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fn,args:a})});r=await q.json()}catch{throw new Error('Tak dapat sambung. Semak internet dan cuba sekali lagi.')}")
if 'name="viewport"' not in s: r('<title>','<meta name="viewport" content="width=device-width,initial-scale=1"><title>')
r('<title>','<meta name="robots" content="noindex"><title>')
w('report')
r('data-mode="agent"','data-mode="admin"')
r('<title>Report card ejen</title>','<title>Dashboard report card</title>')
w('admin-report')
