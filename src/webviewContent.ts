import { DatabaseSchema } from './mysqlConnector';

/** Embed JSON safely inside an HTML <script>: escape characters that could close the tag or break the script. */
function safeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function getWebviewContent(schema: DatabaseSchema, opts: { nonce: string; cspSource: string }): string {
  const s = safeJson(schema);
  const { nonce, cspSource } = opts;

  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src ${cspSource} data:;">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>DB Visualizer</title>
<style>
:root{--bg:#1a1b2e;--tbl:#242640;--hdr:#2d2f52;--brd:#3d3f6e;--t1:#e8e9f3;--t2:#9d9fb8;--t3:#6b6d8a;--pk:#f59e0b;--fk:#6366f1;--uq:#10b981;--ln:#6366f1;--lnh:#818cf8;--sh:rgba(0,0,0,.4);--gr:#252742;--dn:#ef4444;--warn:#f59e0b}
*{margin:0;padding:0;box-sizing:border-box}
body{background:var(--bg);color:var(--t1);font-family:"Segoe UI",sans-serif;overflow:hidden;width:100vw;height:100vh}
#toolbar{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:100;display:flex;gap:6px;background:var(--tbl);border:1px solid var(--brd);border-radius:10px;padding:6px 10px;box-shadow:0 4px 20px var(--sh)}
.tb{background:0;border:1px solid transparent;color:var(--t2);padding:6px 12px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:500;transition:.15s}
.tb:hover{background:var(--hdr);color:var(--t1);border-color:var(--brd)}
.tb.pr{background:var(--fk);color:#fff;border-color:var(--fk)}
.tb.pr:hover{background:#4f46e5}
.td{width:1px;background:var(--brd);margin:2px 4px}
#dbt{font-weight:600;color:var(--t1);padding:6px 10px;font-size:13px;white-space:nowrap}
#stats{position:fixed;bottom:12px;left:12px;z-index:100;display:flex;gap:16px;background:var(--tbl);border:1px solid var(--brd);border-radius:8px;padding:6px 14px;font-size:11px;color:var(--t2)}
#stats span{color:var(--t1);font-weight:600}
#cv{width:100vw;height:100vh;position:relative;cursor:grab;background-image:radial-gradient(circle,var(--gr) 1px,transparent 1px);background-size:24px 24px}
#cv.g{cursor:grabbing}
#w{position:absolute;top:0;left:0;transform-origin:0 0}
#svg{position:absolute;top:-50000px;left:-50000px;width:100000px;height:100000px;pointer-events:none;z-index:1}
#svg path{fill:none;stroke:var(--ln);stroke-width:2;opacity:.5}
#svg path.hl{opacity:1;stroke:var(--lnh);stroke-width:3}
#svg .rm{fill:var(--ln);opacity:.6}#svg .rm.hl{fill:var(--lnh);opacity:1}
.tc{position:absolute;left:0;top:0;background:var(--tbl);border:1px solid var(--brd);border-radius:10px;min-width:240px;max-width:340px;box-shadow:0 4px 16px var(--sh);z-index:10;user-select:none;transition:box-shadow .2s,border-color .2s,opacity .2s;contain:layout style paint;will-change:transform}
.tc:hover{box-shadow:0 8px 30px var(--sh);border-color:var(--fk)}
.tc.dr{box-shadow:0 12px 40px var(--sh);border-color:var(--fk);z-index:50;opacity:.95;transition:none}
.tc.hl{border-color:var(--lnh);box-shadow:0 0 0 2px rgba(99,102,241,.3),0 8px 30px var(--sh)}
.tc.dm{opacity:.35}
.th{background:var(--hdr);padding:10px 14px;border-radius:9px 9px 0 0;cursor:move;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--brd)}
.tn{font-weight:700;font-size:13px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tm{font-size:10px;color:var(--t3);display:flex;gap:8px;align-items:center}.tm .en{color:var(--uq)}
.thb{display:none;gap:4px;margin-left:8px}
.th:hover .thb{display:flex}
.eib{background:none;border:none;color:var(--t3);cursor:pointer;padding:2px 4px;border-radius:3px;font-size:12px;line-height:1}
.eib:hover{color:var(--t1);background:rgba(255,255,255,.1)}
.eib.del:hover{color:var(--dn)}
.cols{padding:4px 0}
.cr{display:flex;align-items:center;padding:5px 14px;font-size:12px;gap:8px;transition:background .1s;position:relative}
.cr:hover{background:rgba(99,102,241,.08)}
.cra{display:none;gap:3px;position:absolute;right:8px;top:50%;transform:translateY(-50%)}
.cr:hover .cra{display:flex}
.cb{display:flex;gap:3px;flex-shrink:0;min-width:28px}
.b{font-size:8px;font-weight:700;padding:1px 4px;border-radius:3px;letter-spacing:.05em;text-transform:uppercase}
.bpk{background:rgba(245,158,11,.2);color:var(--pk)}.bfk{background:rgba(99,102,241,.2);color:var(--fk)}.buq{background:rgba(16,185,129,.15);color:var(--uq)}
.cn{font-weight:500;color:var(--t1);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pkr .cn{color:var(--pk)}.fkr .cn{color:var(--fk)}
.ct{color:var(--t3);font-size:11px;font-family:"JetBrains Mono","Fira Code",monospace;flex-shrink:0}
.nl{font-size:9px;color:var(--t3);flex-shrink:0}
.tf{padding:6px 14px;border-top:1px solid var(--brd);font-size:10px;color:var(--t3)}
.acb{padding:6px 14px;border-top:1px solid var(--brd);text-align:center}
.acb button{background:none;border:none;color:var(--fk);cursor:pointer;font-size:11px;padding:4px 8px;border-radius:4px}
.acb button:hover{background:rgba(99,102,241,.15)}
#tt{position:fixed;background:var(--tbl);border:1px solid var(--brd);border-radius:8px;padding:10px 14px;font-size:12px;z-index:200;pointer-events:none;display:none;box-shadow:0 8px 24px var(--sh);max-width:320px}
#tt .t1{font-weight:700;margin-bottom:4px}#tt .t2{color:var(--t2);font-size:11px;line-height:1.5;white-space:pre-line}
#mm{position:fixed;bottom:12px;right:12px;width:180px;height:130px;background:rgba(36,38,64,.9);border:1px solid var(--brd);border-radius:8px;z-index:100;overflow:hidden;cursor:pointer}
#mm canvas{width:100%;height:100%}
#mmv{position:absolute;border:1.5px solid var(--fk);background:rgba(99,102,241,.1);border-radius:2px;pointer-events:none}
#sb{position:fixed;top:60px;left:50%;transform:translateX(-50%);z-index:100;display:none;align-items:center;gap:6px}#sb.v{display:flex}
#si{background:var(--tbl);border:1px solid var(--fk);color:var(--t1);padding:8px 14px;border-radius:8px;font-size:13px;width:280px;outline:none;box-shadow:0 4px 20px var(--sh)}
#si::placeholder{color:var(--t3)}
#src{color:var(--t2);font-size:11px;white-space:nowrap;background:var(--tbl);border:1px solid var(--brd);border-radius:6px;padding:4px 8px}
#lg{position:fixed;top:60px;right:12px;z-index:100;background:var(--tbl);border:1px solid var(--brd);border-radius:8px;padding:10px 14px;font-size:11px;display:none}#lg.v{display:block}
.li{display:flex;align-items:center;gap:8px;margin:4px 0;color:var(--t2)}.ld{width:10px;height:10px;border-radius:3px;flex-shrink:0}
.cr.sm{background:rgba(99,102,241,.18)}
.tb.ac{border-color:var(--fk);color:var(--t1)}
body.dg .tc,body.dg .cr{transition:none!important}
#ver{position:fixed;top:12px;left:12px;z-index:100;font-size:11px;color:var(--t3);background:var(--tbl);border:1px solid var(--brd);border-radius:6px;padding:4px 10px}
#mo{position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(0,0,0,.6);z-index:300;display:none;align-items:center;justify-content:center}
#mo.v{display:flex}
.mdl{background:var(--tbl);border:1px solid var(--brd);border-radius:12px;padding:24px;min-width:380px;max-width:480px;box-shadow:0 16px 48px rgba(0,0,0,.5);display:none}
.mdl.v{display:block}
.mdl h3{margin-bottom:16px;font-size:16px;color:var(--t1)}
.mfg{margin-bottom:12px}
.mfg label{display:block;font-size:11px;color:var(--t2);margin-bottom:4px;text-transform:uppercase;letter-spacing:.05em}
.mfg input,.mfg select{width:100%;background:var(--bg);border:1px solid var(--brd);color:var(--t1);padding:8px 10px;border-radius:6px;font-size:13px;outline:none}
.mfg input:focus,.mfg select:focus{border-color:var(--fk)}
.mfg input[type="checkbox"]{width:auto;margin-right:6px;accent-color:var(--fk)}
.mchk{display:flex;gap:16px;flex-wrap:wrap;margin-top:4px}
.mchk label{display:flex;align-items:center;font-size:12px;color:var(--t1);text-transform:none;letter-spacing:0;cursor:pointer}
.mba{display:flex;gap:8px;margin-top:18px;justify-content:flex-end}
.mba button{padding:8px 16px;border-radius:6px;border:none;cursor:pointer;font-size:12px;font-weight:500}
.mbs{background:var(--fk);color:#fff}.mbs:hover{background:#4f46e5}
.mbc{background:var(--hdr);color:var(--t2);border:1px solid var(--brd)}.mbc:hover{color:var(--t1)}
.mbd{background:none;color:var(--dn);border:1px solid var(--dn);margin-right:auto}.mbd:hover{background:var(--dn);color:#fff}
.fkr-fields{display:none;margin-top:8px;padding:10px;background:var(--bg);border:1px solid var(--brd);border-radius:6px}
.fkr-fields.v{display:block}
.fkr-fields .mfg{margin-bottom:8px}
.fkr-fields .mfg:last-child{margin-bottom:0}
.fk-exists-warn,.val-err{display:none;margin-top:8px;padding:8px 10px;background:rgba(245,158,11,.12);border:1px solid var(--warn);border-radius:6px;font-size:11px;color:var(--warn)}
.fk-exists-warn.v,.val-err.v{display:block}
.val-err{background:rgba(239,68,68,.12);border-color:var(--dn);color:var(--dn)}
</style>
</head>
<body>
<div id="ver">DB Visualizer v0.4.2</div>
<div id="toolbar">
<span id="dbt">Loading...</span><div class="td"></div>
<button class="tb pr" onclick="nat()">+ Tabelle</button>
<div class="td"></div>
<button class="tb" onclick="zi()">+</button>
<button class="tb" onclick="zo()">-</button>
<button class="tb" onclick="fa()">Fit</button>
<div class="td"></div>
<button class="tb" onclick="ts()">Suche</button>
<button class="tb" onclick="al()">Layout</button>
<button class="tb" id="snpb" onclick="tgs()">Snap</button>
<button class="tb" onclick="tl()">Legende</button>
<div class="td"></div>
<button class="tb" onclick="es()">SQL Export</button>
<button class="tb pr" onclick="sync()" id="syncb">Sync DB</button>
</div>
<div id="sb"><input id="si" placeholder="Tabelle oder Spalte suchen..." oninput="os(this.value)"><span id="src"></span></div>
<div id="lg">
<div class="li"><div class="ld" style="background:var(--pk)"></div>Primary Key</div>
<div class="li"><div class="ld" style="background:var(--fk)"></div>Foreign Key</div>
<div class="li"><div class="ld" style="background:var(--uq)"></div>Unique</div>
<div class="li"><div class="ld" style="background:var(--ln)"></div>Beziehung</div>
</div>
<div id="cv"><div id="w"><svg id="svg" viewBox="-50000 -50000 100000 100000"></svg></div></div>
<div id="stats">
<div>Tabellen: <span id="st">0</span></div>
<div>Beziehungen: <span id="sr">0</span></div>
<div>Spalten: <span id="sc">0</span></div>
<div>Zoom: <span id="sz">100%</span></div>
</div>
<div id="mm"><canvas id="mc"></canvas><div id="mmv"></div></div>
<div id="tt"><div class="t1"></div><div class="t2"></div></div>

<div id="mo" onclick="if(event.target===this)hm()">
  <div class="mdl" id="table-modal">
    <h3 id="tm-title">Neue Tabelle</h3>
    <input type="hidden" id="tm-orig">
    <div class="mfg"><label>Tabellenname</label><input id="tm-name" placeholder="z.B. users"></div>
    <div class="val-err" id="tm-val"></div>
    <div class="mfg"><label>Engine</label>
      <select id="tm-engine"><option>InnoDB</option><option>MyISAM</option><option>MEMORY</option></select>
    </div>
    <div class="mfg"><label>Kommentar</label><input id="tm-comment" placeholder="Optional"></div>
    <div class="mba">
      <button class="mbd" id="tm-del" onclick="delt(document.getElementById('tm-orig').value)" style="display:none">Loeschen</button>
      <button class="mbc" onclick="hm()">Abbrechen</button>
      <button class="mbs" onclick="svt()">Speichern</button>
    </div>
  </div>

  <div class="mdl" id="col-modal">
    <h3 id="cm-title">Neue Spalte</h3>
    <input type="hidden" id="cm-tbl">
    <input type="hidden" id="cm-idx" value="-1">
    <div class="mfg"><label>Spaltenname</label><input id="cm-name" placeholder="z.B. email"></div>
    <div class="val-err" id="cm-val"></div>
    <div class="mfg"><label>Datentyp</label>
      <input id="cm-type" list="dtypes" placeholder="z.B. VARCHAR(255)">
      <datalist id="dtypes">
        <option value="INT"><option value="BIGINT"><option value="SMALLINT"><option value="TINYINT">
        <option value="VARCHAR(255)"><option value="VARCHAR(100)"><option value="VARCHAR(50)">
        <option value="TEXT"><option value="LONGTEXT"><option value="MEDIUMTEXT">
        <option value="CHAR(1)"><option value="CHAR(36)">
        <option value="DECIMAL(10,2)"><option value="FLOAT"><option value="DOUBLE">
        <option value="BOOLEAN">
        <option value="DATE"><option value="DATETIME"><option value="TIMESTAMP"><option value="TIME"><option value="YEAR">
        <option value="BLOB"><option value="LONGBLOB">
        <option value="JSON"><option value="ENUM('')">
      </datalist>
    </div>
    <div class="mfg"><label>Optionen</label>
      <div class="mchk">
        <label><input type="checkbox" id="cm-pk"> Primary Key</label>
        <label><input type="checkbox" id="cm-uq"> Unique</label>
        <label><input type="checkbox" id="cm-nn"> NOT NULL</label>
        <label><input type="checkbox" id="cm-ai"> Auto Increment</label>
      </div>
    </div>
    <div class="mfg"><label><input type="checkbox" id="cm-fk" onchange="tgfk()"> Foreign Key</label>
      <div class="fkr-fields" id="fk-fields">
        <div class="mfg"><label>Referenz-Tabelle</label>
          <select id="cm-fkt" onchange="ufkc();cfkd()"><option value="">-- Tabelle --</option></select>
        </div>
        <div class="mfg"><label>Referenz-Spalte</label>
          <select id="cm-fkc" onchange="cfkd()"><option value="">-- Spalte --</option></select>
        </div>
        <div class="fk-exists-warn" id="fk-warn">&#9888; Diese FK-Beziehung existiert bereits!</div>
      </div>
    </div>
    <div class="mfg"><label>Default-Wert</label><input id="cm-def" placeholder="Optional"></div>
    <div class="mfg"><label>Kommentar</label><input id="cm-cmt" placeholder="Optional"></div>
    <div class="mba">
      <button class="mbd" id="cm-del" onclick="delc()" style="display:none">Loeschen</button>
      <button class="mbc" onclick="hm()">Abbrechen</button>
      <button class="mbs" id="cm-save" onclick="svc()">Speichern</button>
    </div>
  </div>
</div>

<` + `script nonce="${nonce}">
var vsc=acquireVsCodeApi();
var S=${s};
var px=100,py=80,zm=1,idc=false,dsx=0,dsy=0,dt=null,tox=0,toy=0,P={},raf=0,snp=false,mmc=0,TC={},RC=[],TS={},_w,_svg,_mc,_ctx,_mmv;

/* ── Security: HTML escape to prevent XSS ── */
function he(s){if(!s)return"";return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}

/* ── Security: Validate MySQL identifier ── */
var IDENT_RE=/^[a-zA-Z0-9_$][a-zA-Z0-9_$]*$/;
function vi(s){return IDENT_RE.test(s)&&s.length<=64}

/* ── Security: Escape backticks for SQL identifiers ── */
function ei(s){return"\`"+s.replace(/\`/g,"\`\`")+"\`"}

function init(){
_w=document.getElementById("w");_svg=document.getElementById("svg");
_mc=document.getElementById("mc");_ctx=_mc.getContext("2d");_mmv=document.getElementById("mmv");
if(!S._deletedTables)S._deletedTables=[];
if(!S._deletedColumns)S._deletedColumns=[];
document.getElementById("dbt").textContent=S.databaseName;
us2();
if(S.tables.length){al()}
rt();rl();ut();um();
if(S.tables.length)setTimeout(fa,100);
}

function us2(){
document.getElementById("st").textContent=S.tables.length;
document.getElementById("sr").textContent=S.relationships.length;
document.getElementById("sc").textContent=S.tables.reduce(function(a,t){return a+t.columns.length},0);
}

function al(){
var c=Math.ceil(Math.sqrt(S.tables.length))||1,sx=320,sy=50;
var adj={};S.tables.forEach(function(t){adj[t.name]=0});
S.relationships.forEach(function(r){adj[r.fromTable]=(adj[r.fromTable]||0)+1;adj[r.toTable]=(adj[r.toTable]||0)+1});
var sorted=S.tables.slice().sort(function(a,b){return(adj[b.name]||0)-(adj[a.name]||0)});
var cy=[];for(var i=0;i<c;i++)cy.push(0);
sorted.forEach(function(t){
var bc=0;for(var i=1;i<c;i++)if(cy[i]<cy[bc])bc=i;
if(!P[t.name])P[t.name]={x:bc*sx,y:cy[bc]};
cy[bc]+=60+t.columns.length*28+30+sy;
});
rt();rl();um();
}

function sm(id){document.getElementById("mo").classList.add("v");document.querySelectorAll(".mdl").forEach(function(m){m.classList.remove("v")});document.getElementById(id).classList.add("v")}
function hm(){document.getElementById("mo").classList.remove("v");document.querySelectorAll(".mdl").forEach(function(m){m.classList.remove("v")})}

function nat(){
document.getElementById("tm-title").textContent="Neue Tabelle";
document.getElementById("tm-orig").value="";
document.getElementById("tm-name").value="";
document.getElementById("tm-engine").value="InnoDB";
document.getElementById("tm-comment").value="";
document.getElementById("tm-del").style.display="none";
document.getElementById("tm-val").classList.remove("v");
sm("table-modal");
document.getElementById("tm-name").focus();
}

function edt(name){
var t=S.tables.find(function(x){return x.name===name});
if(!t)return;
document.getElementById("tm-title").textContent="Tabelle bearbeiten";
document.getElementById("tm-orig").value=name;
document.getElementById("tm-name").value=t.name;
document.getElementById("tm-engine").value=t.engine||"InnoDB";
document.getElementById("tm-comment").value=t.comment||"";
document.getElementById("tm-del").style.display="";
document.getElementById("tm-val").classList.remove("v");
sm("table-modal");
document.getElementById("tm-name").focus();
}

function svt(){
var orig=document.getElementById("tm-orig").value;
var name=document.getElementById("tm-name").value.trim();
var valEl=document.getElementById("tm-val");
if(!name){valEl.textContent="Name darf nicht leer sein";valEl.classList.add("v");return}
if(!vi(name)){valEl.textContent="Nur Buchstaben, Zahlen, _ und $ erlaubt (max 64 Zeichen)";valEl.classList.add("v");return}
valEl.classList.remove("v");
var engine=document.getElementById("tm-engine").value;
var comment=document.getElementById("tm-comment").value.trim();
if(orig){
  var t=S.tables.find(function(x){return x.name===orig});
  if(!t)return;
  if(orig!==name){
    if(S.tables.find(function(x){return x.name===name&&x!==t})){valEl.textContent="Tabellenname existiert bereits";valEl.classList.add("v");return}
    if(!t._originalName)t._originalName=orig;
    S.relationships.forEach(function(r){
      if(r.fromTable===orig)r.fromTable=name;
      if(r.toTable===orig)r.toTable=name;
    });
    if(S._deletedColumns){S._deletedColumns.forEach(function(dc){if(dc.table===orig)dc.table=name})}
    if(P[orig]){P[name]=P[orig];delete P[orig]}
  }
  t.name=name;t.engine=engine;t.comment=comment;
}else{
  if(S.tables.find(function(x){return x.name===name})){valEl.textContent="Tabellenname existiert bereits";valEl.classList.add("v");return}
  var mxX=0;
  S.tables.forEach(function(t){var p=P[t.name];if(p){if(p.x+280>mxX)mxX=p.x+280}});
  var newT={name:name,columns:[{name:"id",type:"int",nullable:false,isPrimaryKey:true,isForeignKey:false,isUnique:false,isAutoIncrement:true,defaultValue:null,comment:""}],engine:engine,comment:comment,rowCount:0};
  S.tables.push(newT);
  P[name]={x:mxX+40,y:100};
}
hm();us2();rt();rl();um();
}

function delt(name){
if(!name)return;
if(!confirm("Tabelle '"+he(name)+"' wirklich loeschen?"))return;
var t=S.tables.find(function(x){return x.name===name});
if(t){
  var dbName=t._originalName||t.name;
  if(!S._deletedTables)S._deletedTables=[];
  S._deletedTables.push(dbName);
  if(S._deletedColumns){S._deletedColumns=S._deletedColumns.filter(function(dc){return dc.table!==dbName})}
}
S.tables=S.tables.filter(function(t){return t.name!==name});
S.relationships=S.relationships.filter(function(r){return r.fromTable!==name&&r.toTable!==name});
delete P[name];
hm();us2();rt();rl();um();
}

function nac(tableName){
document.getElementById("cm-title").textContent="Neue Spalte ("+tableName+")";
document.getElementById("cm-tbl").value=tableName;
document.getElementById("cm-idx").value="-1";
document.getElementById("cm-name").value="";
document.getElementById("cm-type").value="VARCHAR(255)";
document.getElementById("cm-pk").checked=false;
document.getElementById("cm-uq").checked=false;
document.getElementById("cm-nn").checked=true;
document.getElementById("cm-ai").checked=false;
document.getElementById("cm-fk").checked=false;
document.getElementById("cm-def").value="";
document.getElementById("cm-cmt").value="";
document.getElementById("fk-fields").classList.remove("v");
document.getElementById("fk-warn").classList.remove("v");
document.getElementById("cm-val").classList.remove("v");
document.getElementById("cm-del").style.display="none";
document.getElementById("cm-save").disabled=false;
pfkt();
sm("col-modal");
document.getElementById("cm-name").focus();
}

function edc(tableName,idx){
var t=S.tables.find(function(x){return x.name===tableName});
if(!t||idx<0||idx>=t.columns.length)return;
var c=t.columns[idx];
document.getElementById("cm-title").textContent="Spalte bearbeiten ("+he(tableName)+")";
document.getElementById("cm-tbl").value=tableName;
document.getElementById("cm-idx").value=idx;
document.getElementById("cm-name").value=c.name;
document.getElementById("cm-type").value=c.type;
document.getElementById("cm-pk").checked=c.isPrimaryKey;
document.getElementById("cm-uq").checked=c.isUnique;
document.getElementById("cm-nn").checked=!c.nullable;
document.getElementById("cm-ai").checked=c.isAutoIncrement;
document.getElementById("cm-def").value=c.defaultValue||"";
document.getElementById("cm-cmt").value=c.comment||"";
document.getElementById("cm-del").style.display="";
document.getElementById("fk-warn").classList.remove("v");
document.getElementById("cm-val").classList.remove("v");
document.getElementById("cm-save").disabled=false;
pfkt();
var fkRel=null;
S.relationships.forEach(function(r){if(r.fromTable===tableName&&r.fromColumn===c.name)fkRel=r});
if(fkRel){
  document.getElementById("cm-fk").checked=true;
  document.getElementById("fk-fields").classList.add("v");
  setTimeout(function(){
    document.getElementById("cm-fkt").value=fkRel.toTable;
    ufkc();
    setTimeout(function(){document.getElementById("cm-fkc").value=fkRel.toColumn;cfkd()},50);
  },50);
}else{
  document.getElementById("cm-fk").checked=false;
  document.getElementById("fk-fields").classList.remove("v");
}
sm("col-modal");
document.getElementById("cm-name").focus();
}

function cfkd(){
var tableName=document.getElementById("cm-tbl").value;
var idx=parseInt(document.getElementById("cm-idx").value);
var colName=document.getElementById("cm-name").value.trim();
var fkt=document.getElementById("cm-fkt").value;
var fkc=document.getElementById("cm-fkc").value;
var warn=document.getElementById("fk-warn");
var saveBtn=document.getElementById("cm-save");
if(!fkt||!fkc){warn.classList.remove("v");saveBtn.disabled=false;return}
var exists=false;
S.relationships.forEach(function(r){
  if(idx>=0){
    var t=S.tables.find(function(x){return x.name===tableName});
    if(t&&t.columns[idx]){
      var editColName=t.columns[idx].name;
      if(r.fromTable===tableName&&r.fromColumn===editColName)return;
    }
  }
  if(r.fromTable===tableName&&r.fromColumn===colName&&r.toTable===fkt&&r.toColumn===fkc){exists=true}
});
if(exists){warn.classList.add("v");saveBtn.disabled=true}
else{warn.classList.remove("v");saveBtn.disabled=false}
}

function svc(){
var tableName=document.getElementById("cm-tbl").value;
var idx=parseInt(document.getElementById("cm-idx").value);
var t=S.tables.find(function(x){return x.name===tableName});
if(!t)return;
var name=document.getElementById("cm-name").value.trim();
var type=document.getElementById("cm-type").value.trim();
var valEl=document.getElementById("cm-val");
if(!name||!type){valEl.textContent="Name und Typ sind Pflichtfelder";valEl.classList.add("v");return}
if(!vi(name)){valEl.textContent="Spaltenname: nur Buchstaben, Zahlen, _ und $ (max 64)";valEl.classList.add("v");return}
valEl.classList.remove("v");
var isPk=document.getElementById("cm-pk").checked;
var isUq=document.getElementById("cm-uq").checked;
var isNn=document.getElementById("cm-nn").checked;
var isAi=document.getElementById("cm-ai").checked;
var isFk=document.getElementById("cm-fk").checked;
var defVal=document.getElementById("cm-def").value.trim()||null;
var cmt=document.getElementById("cm-cmt").value.trim();
var dupCheck=t.columns.find(function(x,i){return x.name===name&&i!==idx});
if(dupCheck){valEl.textContent="Spaltenname '"+name+"' existiert bereits in dieser Tabelle";valEl.classList.add("v");return}

if(isFk){
  var fkt=document.getElementById("cm-fkt").value;
  var fkc=document.getElementById("cm-fkc").value;
  if(fkt&&fkc){
    var dupFk=false;
    S.relationships.forEach(function(r){
      if(idx>=0){var editColName=t.columns[idx].name;if(r.fromTable===tableName&&r.fromColumn===editColName)return}
      if(r.fromTable===tableName&&r.fromColumn===name&&r.toTable===fkt&&r.toColumn===fkc)dupFk=true;
    });
    if(dupFk){valEl.textContent="FK-Beziehung existiert bereits";valEl.classList.add("v");return}
  }
}

var col={name:name,type:type,nullable:!isNn,isPrimaryKey:isPk,isForeignKey:isFk,isUnique:isUq,isAutoIncrement:isAi,defaultValue:defVal,comment:cmt};

if(idx>=0&&idx<t.columns.length){
  var oldName=t.columns[idx].name;
  var oldOrigName=t.columns[idx]._originalName;
  if(oldName!==name){
    col._originalName=oldOrigName||oldName;
    S.relationships.forEach(function(r){
      if(r.toTable===tableName&&r.toColumn===oldName)r.toColumn=name;
    });
  }else if(oldOrigName){
    col._originalName=oldOrigName;
  }
  t.columns[idx]=col;
  S.relationships=S.relationships.filter(function(r){return !(r.fromTable===tableName&&r.fromColumn===oldName)});
}else{
  t.columns.push(col);
}

if(isFk){
  var fkt=document.getElementById("cm-fkt").value;
  var fkc=document.getElementById("cm-fkc").value;
  if(fkt&&fkc){
    var refTbl=S.tables.find(function(x){return x.name===fkt});
    if(refTbl){var refCol=refTbl.columns.find(function(x){return x.name===fkc});if(refCol){col.type=refCol.type;col.isAutoIncrement=false}}
    S.relationships=S.relationships.filter(function(r){return !(r.fromTable===tableName&&r.fromColumn===name)});
    S.relationships.push({id:"rel_"+Date.now(),fromTable:tableName,fromColumn:name,toTable:fkt,toColumn:fkc,constraintName:"fk_"+tableName+"_"+name,onDelete:"RESTRICT",onUpdate:"RESTRICT"});
  }
}
hm();us2();rt();rl();um();
}

function delc(){
var tableName=document.getElementById("cm-tbl").value;
var idx=parseInt(document.getElementById("cm-idx").value);
if(idx<0)return;
delcq(tableName,idx);
}

function delcq(tableName,idx){
var t=S.tables.find(function(x){return x.name===tableName});
if(!t||idx<0||idx>=t.columns.length)return;
var col=t.columns[idx];
var colName=col.name;
if(!confirm("Spalte '"+he(colName)+"' loeschen?"))return;
var dbTblName=t._originalName||t.name;
var dbColName=col._originalName||col.name;
if(!S._deletedColumns)S._deletedColumns=[];
S._deletedColumns.push({table:dbTblName,column:dbColName});
S.relationships=S.relationships.filter(function(r){return !(r.fromTable===tableName&&r.fromColumn===colName)&&!(r.toTable===tableName&&r.toColumn===colName)});
t.columns.splice(idx,1);
hm();us2();rt();rl();um();
}

function tgfk(){
var f=document.getElementById("fk-fields");
if(document.getElementById("cm-fk").checked){f.classList.add("v");pfkt();cfkd()}
else{f.classList.remove("v");document.getElementById("fk-warn").classList.remove("v");document.getElementById("cm-save").disabled=false}
}

function pfkt(){
var sel=document.getElementById("cm-fkt");
var cur=sel.value;
sel.innerHTML='<option value="">-- Tabelle --</option>';
S.tables.forEach(function(t){
  var o=document.createElement("option");o.value=t.name;o.textContent=t.name;sel.appendChild(o);
});
if(cur)sel.value=cur;
}

function ufkc(){
var tblName=document.getElementById("cm-fkt").value;
var sel=document.getElementById("cm-fkc");
sel.innerHTML='<option value="">-- Spalte --</option>';
var t=S.tables.find(function(x){return x.name===tblName});
if(!t)return;
t.columns.forEach(function(c){
  var o=document.createElement("option");o.value=c.name;o.textContent=c.name+" ("+c.type+")";sel.appendChild(o);
});
}

/* ── Render tables (XSS-safe: uses textContent + createElement instead of innerHTML for dynamic data) ── */
function rt(){
document.querySelectorAll(".tc").forEach(function(e){e.remove()});
S.tables.forEach(function(t){
var p=P[t.name]||{x:0,y:0};
var card=document.createElement("div");card.className="tc";card.id="t-"+t.name;
card.style.transform="translate("+p.x+"px,"+p.y+"px)";
var rel=[];
S.relationships.forEach(function(r){if(r.fromTable===t.name)rel.push(r.toTable);if(r.toTable===t.name)rel.push(r.fromTable)});

var hd=document.createElement("div");hd.className="th";

var tnSpan=document.createElement("span");tnSpan.className="tn";tnSpan.textContent=t.name;
hd.appendChild(tnSpan);

var tmSpan=document.createElement("span");tmSpan.className="tm";
var enSpan=document.createElement("span");enSpan.className="en";enSpan.textContent=t.engine;
tmSpan.appendChild(enSpan);
if(t.rowCount){var rcSpan=document.createElement("span");rcSpan.textContent="~"+t.rowCount;tmSpan.appendChild(rcSpan)}
hd.appendChild(tmSpan);

var thb=document.createElement("span");thb.className="thb";
var edBtn=document.createElement("button");edBtn.className="eib";edBtn.innerHTML="&#9998;";edBtn.title="Bearbeiten";
edBtn.onclick=function(e){e.stopPropagation();edt(t.name)};
var delBtn=document.createElement("button");delBtn.className="eib del";delBtn.innerHTML="&#10005;";delBtn.title="Loeschen";
delBtn.onclick=function(e){e.stopPropagation();delt(t.name)};
thb.appendChild(edBtn);thb.appendChild(delBtn);
hd.appendChild(thb);

hd.onmousedown=function(e){if(e.target.closest(".eib"))return;e.stopPropagation();dt=t.name;tox=(e.clientX-px)/zm-p.x;toy=(e.clientY-py)/zm-p.y;card.classList.add("dr");document.body.classList.add("dg");document.body.style.userSelect="none"};
card.onmouseenter=function(){if(!dt)hr(t.name,rel)};
card.onmouseleave=function(){if(!dt)ch()};
card.appendChild(hd);

var cd=document.createElement("div");cd.className="cols";
t.columns.forEach(function(col,ci){
var row=document.createElement("div");
row.className="cr"+(col.isPrimaryKey?" pkr":"")+(col.isForeignKey?" fkr":"");
row.setAttribute("data-t",t.name);row.setAttribute("data-c",col.name);

var cbDiv=document.createElement("div");cbDiv.className="cb";
if(col.isPrimaryKey){var bpk=document.createElement("span");bpk.className="b bpk";bpk.textContent="PK";cbDiv.appendChild(bpk)}
if(col.isForeignKey){var bfk=document.createElement("span");bfk.className="b bfk";bfk.textContent="FK";cbDiv.appendChild(bfk)}
if(col.isUnique&&!col.isPrimaryKey){var buq=document.createElement("span");buq.className="b buq";buq.textContent="UQ";cbDiv.appendChild(buq)}
row.appendChild(cbDiv);

var cnSpan=document.createElement("span");cnSpan.className="cn";cnSpan.textContent=col.name;row.appendChild(cnSpan);
var ctSpan=document.createElement("span");ctSpan.className="ct";ctSpan.textContent=col.type;row.appendChild(ctSpan);
var nlSpan=document.createElement("span");nlSpan.className="nl";nlSpan.textContent=col.nullable?"NULL":"";row.appendChild(nlSpan);

var craSpan=document.createElement("span");craSpan.className="cra";
var ceBtn=document.createElement("button");ceBtn.className="eib";ceBtn.innerHTML="&#9998;";ceBtn.title="Bearbeiten";
ceBtn.onclick=function(e){e.stopPropagation();edc(t.name,ci)};
var cdBtn=document.createElement("button");cdBtn.className="eib del";cdBtn.innerHTML="&#10005;";cdBtn.title="Loeschen";
cdBtn.onclick=function(e){e.stopPropagation();delcq(t.name,ci)};
craSpan.appendChild(ceBtn);craSpan.appendChild(cdBtn);
row.appendChild(craSpan);

row.onmouseenter=function(e){stt(e,col,t.name)};
row.onmouseleave=htt;
cd.appendChild(row);
});
card.appendChild(cd);
if(t.comment){var f=document.createElement("div");f.className="tf";f.textContent=t.comment;card.appendChild(f)}
var ab=document.createElement("div");ab.className="acb";
var addColBtn=document.createElement("button");addColBtn.textContent="+ Spalte hinzufuegen";
addColBtn.onclick=function(e){e.stopPropagation();nac(t.name)};
ab.appendChild(addColBtn);
card.appendChild(ab);
_w.appendChild(card);
});
TC={};TS={};S.tables.forEach(function(t){var el=document.getElementById("t-"+t.name);if(el){TC[t.name]=el;TS[t.name]={w:el.offsetWidth,h:el.offsetHeight}}});
}

function rl(){
_svg.innerHTML="";
var defs=document.createElementNS("http://www.w3.org/2000/svg","defs");
defs.innerHTML='<marker id="ah" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto"><polygon points="0 0,8 3,0 6" class="rm"/></marker><marker id="ahh" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto"><polygon points="0 0,8 3,0 6" class="rm hl"/></marker>';
_svg.appendChild(defs);
S.relationships.forEach(function(r){
var fc=TC[r.fromTable],tc=TC[r.toTable];
if(!fc||!tc)return;
var fr=fc.querySelector('[data-c="'+CSS.escape(r.fromColumn)+'"]'),tr=tc.querySelector('[data-c="'+CSS.escape(r.toColumn)+'"]');
if(!fr||!tr)return;
var fp=P[r.fromTable],tp=P[r.toTable];var fx=fp.x,fy=fp.y,fw=(TS[r.fromTable]||{w:240}).w;
var tx=tp.x,ty=tp.y,tw=(TS[r.toTable]||{w:240}).w;
var fry=fr.offsetTop+fr.offsetHeight/2,try2=tr.offsetTop+tr.offsetHeight/2;
var x1,y1,x2,y2;
if(fx+fw/2<tx+tw/2){x1=fx+fw;y1=fy+fry;x2=tx;y2=ty+try2}else{x1=fx;y1=fy+fry;x2=tx+tw;y2=ty+try2}
var cp=Math.max(60,Math.abs(x2-x1)*0.4);
var path=document.createElementNS("http://www.w3.org/2000/svg","path");
path.setAttribute("d","M "+x1+" "+y1+" C "+(x1+(x1<x2?cp:-cp))+" "+y1+", "+(x2+(x1<x2?-cp:cp))+" "+y2+", "+x2+" "+y2);
path.setAttribute("marker-end","url(#ah)");
path.setAttribute("data-f",r.fromTable);path.setAttribute("data-t2",r.toTable);path.setAttribute("data-fc",r.fromColumn);path.setAttribute("data-tc",r.toColumn);
_svg.appendChild(path);
});
RC=[];_svg.querySelectorAll("path").forEach(function(p){var fn=p.getAttribute("data-f"),tn=p.getAttribute("data-t2"),fcn=p.getAttribute("data-fc"),tcn=p.getAttribute("data-tc");var fc=TC[fn],tc=TC[tn];if(!fc||!tc)return;var fr=fc.querySelector('[data-c="'+CSS.escape(fcn)+'"]'),tr=tc.querySelector('[data-c="'+CSS.escape(tcn)+'"]');if(!fr||!tr)return;RC.push({p:p,fc:fc,tc:tc,fr:fr,tr:tr,fn:fn,tn:tn,fw:(TS[fn]||{w:240}).w,tw:(TS[tn]||{w:240}).w,fry:fr.offsetTop+fr.offsetHeight/2,try2:tr.offsetTop+tr.offsetHeight/2})});
}

function ul(){var dn=dt;RC.forEach(function(r){if(dn&&r.fn!==dn&&r.tn!==dn)return;var fp=P[r.fn],tp=P[r.tn];var x1,y1,x2,y2;if(fp.x+r.fw/2<tp.x+r.tw/2){x1=fp.x+r.fw;y1=fp.y+r.fry;x2=tp.x;y2=tp.y+r.try2}else{x1=fp.x;y1=fp.y+r.fry;x2=tp.x+r.tw;y2=tp.y+r.try2}var cp=Math.max(60,Math.abs(x2-x1)*0.4);r.p.setAttribute("d","M "+x1+" "+y1+" C "+(x1+(x1<x2?cp:-cp))+" "+y1+", "+(x2+(x1<x2?-cp:cp))+" "+y2+", "+x2+" "+y2)})}

function hr(name,rel){
for(var n in TC){var c=TC[n];if(n===name||rel.indexOf(n)>=0){c.classList.add("hl");c.classList.remove("dm")}else{c.classList.add("dm");c.classList.remove("hl")}}
RC.forEach(function(r){if(r.fn===name||r.tn===name){r.p.classList.add("hl");r.p.setAttribute("marker-end","url(#ahh)")}else{r.p.classList.remove("hl")}});
}
function ch(){
for(var n in TC){TC[n].classList.remove("hl","dm")}
RC.forEach(function(r){r.p.classList.remove("hl");r.p.setAttribute("marker-end","url(#ah)")});
}

function stt(e,col,tbl){
var tt=document.getElementById("tt");
var d="Typ: "+col.type;
if(col.isPrimaryKey)d+="\\nPrimary Key";
if(col.isForeignKey){var r=null;S.relationships.forEach(function(x){if(x.fromTable===tbl&&x.fromColumn===col.name)r=x});if(r)d+="\\nFK -> "+r.toTable+"."+r.toColumn+"\\nON DELETE: "+r.onDelete+"\\nON UPDATE: "+r.onUpdate}
if(col.isAutoIncrement)d+="\\nAuto Increment";
if(col.defaultValue!==null)d+="\\nDefault: "+col.defaultValue;
if(col.comment)d+="\\n"+col.comment;
tt.querySelector(".t1").textContent=tbl+"."+col.name;
tt.querySelector(".t2").textContent=d;
tt.style.left=(e.clientX+12)+"px";tt.style.top=(e.clientY+12)+"px";tt.style.display="block";
}
function htt(){document.getElementById("tt").style.display="none"}

function ut(){
document.getElementById("w").style.transform="translate("+px+"px,"+py+"px) scale("+zm+")";
document.getElementById("sz").textContent=Math.round(zm*100)+"%";
var gs=24*zm;var cv=document.getElementById("cv");
cv.style.backgroundSize=gs+"px "+gs+"px";cv.style.backgroundPosition=px+"px "+py+"px";
}

var cv=document.getElementById("cv");
cv.onmousedown=function(e){if(!e.target.closest(".tc")&&!e.target.closest("#mo")){idc=true;dsx=e.clientX-px;dsy=e.clientY-py;cv.classList.add("g");document.body.classList.add("dg");document.body.style.userSelect="none";e.preventDefault()}};
document.onmousemove=function(e){if(!idc&&!dt)return;e.preventDefault();if(raf)return;raf=requestAnimationFrame(function(){raf=0;if(idc){px=e.clientX-dsx;py=e.clientY-dsy;ut();mmc++;if(mmc%6===0)um()}if(dt){var p=P[dt];p.x=(e.clientX-px)/zm-tox;p.y=(e.clientY-py)/zm-toy;if(snp){p.x=Math.round(p.x/20)*20;p.y=Math.round(p.y/20)*20}var c=TC[dt];if(c){c.style.transform="translate("+p.x+"px,"+p.y+"px)"}ul()}})};
document.onmouseup=function(){if(idc){idc=false;cv.classList.remove("g")}if(dt){var el=TC[dt];if(el)el.classList.remove("dr");dt=null}document.body.classList.remove("dg");document.body.style.userSelect="";mmc=0;um()};
cv.onwheel=function(e){e.preventDefault();var d=e.deltaY>0?-0.08:0.08;var nz=Math.max(0.2,Math.min(3,zm+d));var r=cv.getBoundingClientRect();var mx=e.clientX-r.left,my=e.clientY-r.top;px=mx-(mx-px)*(nz/zm);py=my-(my-py)*(nz/zm);zm=nz;ut();um()};

function zi(){zm=Math.min(3,zm+0.15);ut();um()}
function zo(){zm=Math.max(0.2,zm-0.15);ut();um()}
function fa(){
if(!S.tables.length)return;
var mnX=1e9,mnY=1e9,mxX=-1e9,mxY=-1e9;
S.tables.forEach(function(t){var p=P[t.name];if(!p)return;var sz=TS[t.name]||{w:240,h:100};mnX=Math.min(mnX,p.x);mnY=Math.min(mnY,p.y);mxX=Math.max(mxX,p.x+sz.w);mxY=Math.max(mxY,p.y+sz.h)});
var pad=80,cw=mxX-mnX+pad*2,ch2=mxY-mnY+pad*2,vw=window.innerWidth,vh=window.innerHeight;
zm=Math.min(1.2,Math.min(vw/cw,vh/ch2));
px=(vw-cw*zm)/2-mnX*zm+pad*zm;py=(vh-ch2*zm)/2-mnY*zm+pad*zm;
ut();um();
}

function ts(){var b=document.getElementById("sb");b.classList.toggle("v");if(b.classList.contains("v"))document.getElementById("si").focus()}
function os(q){q=q.toLowerCase().trim();document.querySelectorAll(".cr").forEach(function(r){r.classList.remove("sm")});var mc=0;document.querySelectorAll(".tc").forEach(function(c){var n=c.id.substring(2);if(!q){c.classList.remove("dm","hl");return}var tm=n.toLowerCase().indexOf(q)>=0;var cm=false;c.querySelectorAll(".cr").forEach(function(r){var cn=(r.getAttribute("data-c")||"").toLowerCase();var ct=r.querySelector(".ct");var cty=ct?ct.textContent.toLowerCase():"";if(cn.indexOf(q)>=0||cty.indexOf(q)>=0){r.classList.add("sm");cm=true}});if(tm||cm){c.classList.add("hl");c.classList.remove("dm");mc++}else{c.classList.add("dm");c.classList.remove("hl")}});var sr=document.getElementById("src");if(sr)sr.textContent=q?mc+" Treffer":""}
document.onkeydown=function(e){if((e.ctrlKey||e.metaKey)&&e.key==="f"){e.preventDefault();ts()}if(e.key==="Escape"){var mo=document.getElementById("mo");if(mo.classList.contains("v")){hm();return}document.getElementById("sb").classList.remove("v");document.getElementById("si").value="";os("");document.getElementById("lg").classList.remove("v");document.querySelectorAll(".cr").forEach(function(r){r.classList.remove("sm")})}};
function tgs(){snp=!snp;var b=document.getElementById("snpb");if(snp){b.classList.add("ac")}else{b.classList.remove("ac")}}
function tl(){document.getElementById("lg").classList.toggle("v")}

function es(){
var sql="-- DB Visualizer Export\\n-- Database: "+S.databaseName+"\\n\\n";
S.tables.forEach(function(t){
sql+="CREATE TABLE "+ei(t.name)+" (\\n";
var defs=t.columns.map(function(c){var d="  "+ei(c.name)+" "+c.type;if(!c.nullable)d+=" NOT NULL";if(c.isAutoIncrement)d+=" AUTO_INCREMENT";if(c.defaultValue!==null){var dv=c.defaultValue;if(dv.indexOf("(")>=0)d+=" DEFAULT ("+dv+")";else d+=" DEFAULT "+dv}return d});
var pks=t.columns.filter(function(c){return c.isPrimaryKey}).map(function(c){return ei(c.name)});
if(pks.length)defs.push("  PRIMARY KEY ("+pks.join(", ")+")");
t.columns.filter(function(c){return c.isUnique&&!c.isPrimaryKey}).forEach(function(c){defs.push("  UNIQUE KEY "+ei("uq_"+c.name)+" ("+ei(c.name)+")")});
S.relationships.filter(function(r){return r.fromTable===t.name}).forEach(function(r){defs.push("  FOREIGN KEY ("+ei(r.fromColumn)+") REFERENCES "+ei(r.toTable)+" ("+ei(r.toColumn)+") ON DELETE "+r.onDelete+" ON UPDATE "+r.onUpdate)});
sql+=defs.join(",\\n")+"\\n) ENGINE="+t.engine+";\\n\\n";
});
vsc.postMessage({command:"exportSQL",data:sql});
}

function sync(){
var btn=document.getElementById("syncb");
btn.textContent="Sync...";btn.disabled=true;
vsc.postMessage({command:"sync",schema:S});
}

window.addEventListener("message",function(e){
var msg=e.data;
if(msg.command==="syncResult"){
var btn=document.getElementById("syncb");
btn.textContent="Sync DB";btn.disabled=false;
if(msg.clearTracking){
  S._deletedTables=[];
  S._deletedColumns=[];
  S.tables.forEach(function(t){delete t._originalName;t.columns.forEach(function(c){delete c._originalName})});
}
}
});

function um(){
_mc.width=180;_mc.height=130;_ctx.clearRect(0,0,180,130);
if(!S.tables.length)return;
var mnX=1e9,mnY=1e9,mxX=-1e9,mxY=-1e9;
S.tables.forEach(function(t){var p=P[t.name];if(!p)return;var sz=TS[t.name]||{w:240,h:100};mnX=Math.min(mnX,p.x);mnY=Math.min(mnY,p.y);mxX=Math.max(mxX,p.x+sz.w);mxY=Math.max(mxY,p.y+sz.h)});
var pad=40,ww=mxX-mnX+pad*2,wh=mxY-mnY+pad*2,sc=Math.min(180/ww,130/wh);
_ctx.strokeStyle="rgba(99,102,241,.3)";_ctx.lineWidth=1;
S.relationships.forEach(function(r){var p1=P[r.fromTable],p2=P[r.toTable];if(!p1||!p2)return;_ctx.beginPath();_ctx.moveTo((p1.x-mnX+pad)*sc,(p1.y-mnY+pad)*sc);_ctx.lineTo((p2.x-mnX+pad)*sc,(p2.y-mnY+pad)*sc);_ctx.stroke()});
S.tables.forEach(function(t){var p=P[t.name];if(!p)return;var sz=TS[t.name]||{w:240,h:100};var w=sz.w*sc,h=sz.h*sc;_ctx.fillStyle="rgba(45,47,82,.9)";_ctx.fillRect((p.x-mnX+pad)*sc,(p.y-mnY+pad)*sc,w,h);_ctx.strokeStyle="rgba(61,63,110,.8)";_ctx.strokeRect((p.x-mnX+pad)*sc,(p.y-mnY+pad)*sc,w,h)});
_mmv.style.left=((-px/zm-mnX+pad)*sc)+"px";_mmv.style.top=((-py/zm-mnY+pad)*sc)+"px";_mmv.style.width=((window.innerWidth/zm)*sc)+"px";_mmv.style.height=((window.innerHeight/zm)*sc)+"px";
}
window.onresize=um;
document.getElementById("mm").onclick=function(e){if(!S.tables.length)return;var r=e.currentTarget.getBoundingClientRect();var cx=e.clientX-r.left,cy=e.clientY-r.top;var mnX=1e9,mnY=1e9,mxX=-1e9,mxY=-1e9;S.tables.forEach(function(t){var p=P[t.name];if(!p)return;var sz=TS[t.name]||{w:240,h:100};mnX=Math.min(mnX,p.x);mnY=Math.min(mnY,p.y);mxX=Math.max(mxX,p.x+sz.w);mxY=Math.max(mxY,p.y+sz.h)});var pad=40,ww=mxX-mnX+pad*2,wh=mxY-mnY+pad*2,sc=Math.min(180/ww,130/wh);var wx=cx/sc+mnX-pad,wy=cy/sc+mnY-pad;px=-wx*zm+window.innerWidth/2;py=-wy*zm+window.innerHeight/2;ut();um()};
init();
<` + `/script>
</body>
</html>`;
}
