(function(){
'use strict';
var $ = function(s){ return document.querySelector(s); };
var esc = function(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
var D = null, dirty = false, view = "beats", editId = null, busy = 0;

/* ---------- api ---------- */
function api(path, opts){
  opts = opts || {}; opts.credentials = "same-origin";
  return fetch(path, opts).then(function(r){
    return r.json().catch(function(){ return null; }).then(function(j){
      if(r.status===401 && path!=="/api/login"){ showLogin(); throw new Error("Please log in."); }
      if(!r.ok) throw new Error((j && j.error) || "Request failed");
      return j;
    });
  });
}
function toast(m, bad){ var t=$("#toast"); t.textContent=m; t.className="toast on"+(bad?" bad":""); clearTimeout(toast.t); toast.t=setTimeout(function(){ t.className="toast"; },3800); }

/* ---------- login ---------- */
function showLogin(){ $("#app").hidden = true; $("#login").hidden = false; $("#pw").focus(); }
$("#loginForm").addEventListener("submit", function(e){
  e.preventDefault(); $("#loginErr").textContent = "";
  api("/api/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:$("#pw").value})})
    .then(function(){ $("#pw").value=""; init(); })
    .catch(function(err){ $("#loginErr").textContent = err.message; });
});
$("#logoutBtn").addEventListener("click", function(){
  if(dirty && !confirm("You have unsaved changes. Log out anyway?")) return;
  dirty = false; api("/api/logout",{method:"POST"}).then(showLogin);
});
function init(){
  api("/api/admin/store").then(function(d){
    D = d; dirty = false; editId = null; $("#login").hidden = true; $("#app").hidden = false; renderAll(); pushPreview();
  }).catch(function(){});
}

/* ---------- save + preview ---------- */
function pushPreview(){ var f=$("#preview"); if(f && f.contentWindow) f.contentWindow.postMessage({type:"ni-preview",data:D}, location.origin); }
$("#preview").addEventListener("load", pushPreview);
function changed(){ dirty = true; updateStatus(); pushPreview(); }
function updateStatus(){
  $("#saveBtn").disabled = !dirty || busy>0;
  var s = $("#status"); s.textContent = busy>0 ? "Uploading…" : dirty ? "Unsaved changes" : "All changes published"; s.className = "status"+(dirty?" dirty":"");
}
$("#saveBtn").addEventListener("click", function(){
  $("#saveBtn").disabled = true;
  api("/api/admin/store",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(D)})
    .then(function(d){ D = d; dirty = false; renderAll(); pushPreview(); toast("Saved. Your live store is updated."); })
    .catch(function(err){ toast(err.message, true); updateStatus(); });
});
window.addEventListener("beforeunload", function(e){ if(dirty){ e.preventDefault(); e.returnValue = ""; } });
$("#devDesk").addEventListener("click", function(){ $("#frame").classList.remove("phone"); });
$("#devPhone").addEventListener("click", function(){ $("#frame").classList.add("phone"); });

/* ---------- helpers ---------- */
function setPath(o, p, v){ var k=p.split("."), c=o; for(var i=0;i<k.length-1;i++){ if(c[k[i]]==null) c[k[i]]={}; c=c[k[i]]; } c[k[k.length-1]]=v; }
function readVal(el){
  var t = el.dataset.t, v = el.type==="checkbox" ? el.checked : el.value;
  if(t==="num") return Number(v)||0;
  if(t==="tags") return v.split(",").map(function(s){ return s.trim(); }).filter(Boolean);
  if(t==="lines") return v.split("\n").map(function(s){ return s.trim(); }).filter(Boolean);
  return v;
}
var cur = function(){ return D.items.find(function(i){ return i.id===editId; }); };
var rid = function(){ return Math.random().toString(36).slice(2,8); };

/* ---------- views ---------- */
function renderAll(){
  document.querySelectorAll("#tabs button").forEach(function(b){ b.setAttribute("aria-current", b.dataset.view===view); });
  var p = $("#panel");
  p.innerHTML = view==="beats"||view==="kits" ? (editId && cur() ? itemForm(cur()) : itemList(view==="kits"?"kit":"beat")) : view==="page" ? pageView() : view==="design" ? designView() : payView();
  updateStatus();
}
$("#tabs").addEventListener("click", function(e){ if(e.target.dataset.view){ view=e.target.dataset.view; editId=null; renderAll(); } });

function itemList(kind){
  var rows = D.items.filter(function(i){ return i.kind===kind; });
  var noun = kind==="kit" ? "kit" : "beat";
  return '<div class="bar"><h2>'+(kind==="kit"?"Sound kits":"Beats")+'</h2><button class="primary" data-act="new" data-kind="'+kind+'">+ New '+noun+'</button></div>'+
    (rows.length ? rows.map(function(i,n){
      var meta = kind==="kit" ? "$"+i.price+(i.tags[0]?" · "+i.tags.join(", "):"") : [i.bpm?i.bpm+" BPM":"", i.key, i.tags.join(", ")].filter(Boolean).join(" · ");
      return '<div class="li"><div><b>'+esc(i.title)+'</b>'+(i.hidden?'<span class="badge">Hidden</span>':"")+(i.audio?"":'<span class="badge">No audio</span>')+'<small>'+esc(meta)+'</small></div>'+
        '<div class="acts"><button class="ghost sm" data-act="up" data-id="'+i.id+'" aria-label="Move up">↑</button><button class="ghost sm" data-act="down" data-id="'+i.id+'" aria-label="Move down">↓</button><button class="ghost sm" data-act="edit" data-id="'+i.id+'">Edit</button></div></div>';
    }).join("") : '<div class="empty">No '+noun+'s yet. Click “New '+noun+'” to add your first one.</div>')+
    '<p class="hint">Changes show in the preview right away. Click “Save &amp; publish” to update your live store.</p>';
}

function upBox(label, kind, url, accept){
  return '<div class="up"><p>'+label+'</p><input type="file" accept="'+accept+'" data-up="'+kind+'">'+
    (url ? (kind==="audio" ? '<audio controls src="'+esc(url)+'"></audio>' : '<img src="'+esc(url)+'" alt="">')+'<button class="rm" data-act="rmfile" data-kind="'+kind+'">Remove file</button>' : "")+'</div>';
}
function itemForm(it){
  var kit = it.kind==="kit", lic = D.settings.licenses, st = it.stripe||{};
  return '<div class="bar"><h2>'+(kit?"Edit kit":"Edit beat")+'</h2><button class="ghost" data-act="back">← Back to list</button></div>'+
    '<label for="f1">Title</label><input id="f1" type="text" data-f="title" value="'+esc(it.title)+'" maxlength="120">'+
    (kit ? '<div class="two"><div><label for="f2">Price (USD)</label><input id="f2" type="number" min="0" data-f="price" data-t="num" value="'+esc(it.price)+'"></div>'+
           '<div><label for="f3">Kit type</label><input id="f3" type="text" data-f="tags" data-t="tags" value="'+esc(it.tags.join(", "))+'" placeholder="Drum kit"></div></div>'+
           '<label for="f4">Description</label><textarea id="f4" rows="3" data-f="desc" maxlength="500" placeholder="60 drums, 20 808s, 15 loops">'+esc(it.desc)+'</textarea>'
         : '<div class="two"><div><label for="f2">BPM</label><input id="f2" type="number" min="0" max="300" data-f="bpm" data-t="num" value="'+esc(it.bpm||"")+'"></div>'+
           '<div><label for="f3">Key</label><input id="f3" type="text" data-f="key" value="'+esc(it.key)+'" placeholder="F# min"></div></div>'+
           '<label for="f4">Tags (comma separated)</label><input id="f4" type="text" data-f="tags" data-t="tags" value="'+esc(it.tags.join(", "))+'" placeholder="Trap, Dark">')+
    upBox("Preview audio (MP3, WAV, M4A). Upload a short or tagged preview, not your full file.","audio",it.audio,"audio/*")+
    (kit ? upBox("Cover image (JPG, PNG, WEBP)","image",it.cover,"image/*") : "")+
    '<details><summary>Stripe payment links (optional)</summary>'+
      (kit ? '<label for="s0">Kit link</label><input id="s0" type="url" data-f="stripe.kit" value="'+esc(st.kit||"")+'" placeholder="https://buy.stripe.com/...">'
           : lic.map(function(l,n){ return '<label for="s'+n+'">'+esc(l.name)+' link</label><input id="s'+n+'" type="url" data-f="stripe.'+esc(l.id)+'" value="'+esc(st[l.id]||"")+'" placeholder="https://buy.stripe.com/...">'; }).join(""))+
    '</details>'+
    '<label class="check"><input type="checkbox" data-f="hidden"'+(it.hidden?" checked":"")+'> Hide from my store (draft)</label>'+
    '<div class="row-end"><button class="danger" data-act="delete">Delete</button><button class="primary" data-act="back">Done</button></div>';
}

function pageView(){
  var s = D.settings, t = s.text;
  return '<div class="bar"><h2>Page</h2></div>'+
    '<label for="p1">Store name</label><input id="p1" type="text" data-s="name" value="'+esc(s.name)+'" maxlength="60">'+
    '<label for="p2">Main headline</label><input id="p2" type="text" data-s="text.headline" value="'+esc(t.headline)+'" maxlength="120">'+
    '<label for="p3">Intro text</label><textarea id="p3" rows="3" data-s="text.sub" maxlength="300">'+esc(t.sub)+'</textarea>'+
    '<label for="p4">Beats section title</label><input id="p4" type="text" data-s="text.beatsTitle" value="'+esc(t.beatsTitle)+'" maxlength="60">'+
    '<label for="p5">Sound kits section title</label><input id="p5" type="text" data-s="text.kitsTitle" value="'+esc(t.kitsTitle)+'" maxlength="60">'+
    '<label for="p6">Licenses section title</label><input id="p6" type="text" data-s="text.licTitle" value="'+esc(t.licTitle)+'" maxlength="60">'+
    '<p class="hint">Colors, fonts and layout are in the Design tab.</p>';
}

var PRESETS = [
  {n:"Midnight Black",bg:"#050506",panel:"#0e0e11",text:"#ededf0",accent:"#ffffff"},
  {n:"Graphite + Orange",bg:"#101113",panel:"#1a1c1f",text:"#f2f2f2",accent:"#ff6a00"},
  {n:"Deep Blue",bg:"#060a14",panel:"#0d1424",text:"#e8eefc",accent:"#4da3ff"},
  {n:"Crimson",bg:"#0a0405",panel:"#160a0c",text:"#f6eaea",accent:"#ff3b4e"},
  {n:"Gold",bg:"#0a0805",panel:"#15110a",text:"#f5efe2",accent:"#e6b422"},
  {n:"Light",bg:"#f4f4f1",panel:"#ffffff",text:"#111111",accent:"#111111"}
];
function colorField(label, path, val){ return '<div><label>'+label+'</label><input type="color" data-s="'+path+'" value="'+esc(val)+'" aria-label="'+label+'"></div>'; }
function selectField(label, path, val, opts){
  return '<div><label>'+label+'</label><select data-s="'+path+'">'+opts.map(function(o){ return '<option value="'+esc(o[0])+'"'+(o[0]===val?" selected":"")+'>'+esc(o[1])+'</option>'; }).join("")+'</select></div>';
}
function checkField(label, path, val){ return '<label class="check"><input type="checkbox" data-s="'+path+'"'+(val?" checked":"")+'> '+label+'</label>'; }
function designView(){
  var s = D.settings, t = s.theme, fonts = Object.keys(D.fonts||{}).map(function(f){ return [f,f]; });
  return '<div class="bar"><h2>Design</h2><button class="ghost sm" data-act="resetdesign">Reset design</button></div>'+
    '<label>Quick looks (you can still change anything after)</label><div class="presets">'+PRESETS.map(function(p,i){
      return '<button class="ghost sm" data-act="preset" data-i="'+i+'"><span class="dot" style="background:'+p.bg+';border-color:'+p.accent+'"></span>'+esc(p.n)+'</button>'; }).join("")+'</div>'+
    '<h3 class="sec">Colors</h3><div class="cgrid">'+
      colorField("Background","theme.bg",t.bg)+colorField("Cards and panels","theme.panel",t.panel)+colorField("Text","theme.text",t.text)+colorField("Buttons and highlights","accent",s.accent)+'</div>'+
    '<h3 class="sec">Fonts</h3><div class="two">'+selectField("Headings","theme.headingFont",t.headingFont,fonts)+selectField("Body text","theme.bodyFont",t.bodyFont,fonts)+'</div>'+
    '<p class="hint">Fonts load from Google Fonts. Check the preview to see how each one looks.</p>'+
    '<h3 class="sec">Layout</h3><div class="two">'+
      selectField("Corners","theme.radius",t.radius,[["sharp","Sharp"],["soft","Soft"],["round","Rounded"],["pill","Extra round"]])+
      selectField("Headline size","theme.heroSize",t.heroSize,[["small","Small"],["medium","Medium"],["large","Large"],["huge","Huge"]])+
      selectField("Headline alignment","theme.align",t.align,[["left","Left"],["center","Center"]])+
      selectField("Meter height","theme.meterHeight",t.meterHeight,[["short","Short"],["medium","Medium"],["tall","Tall"]])+'</div>'+
    '<h3 class="sec">Audio meter colors (bottom, middle, top)</h3><div class="cgrid three">'+
      colorField("Low","theme.meterLow",t.meterLow)+colorField("Middle","theme.meterMid",t.meterMid)+colorField("Top","theme.meterHigh",t.meterHigh)+'</div>'+
    '<h3 class="sec">Show or hide</h3>'+
      checkField("Audio meter","theme.showMeter",t.showMeter)+checkField("Drum and sound kits section","theme.showKits",t.showKits)+checkField("Licenses section","theme.showLicenses",t.showLicenses);
}

function payView(){
  var s = D.settings;
  return '<div class="bar"><h2>Licenses &amp; payments</h2></div>'+
    '<label for="y1">Contact email (shown in the footer)</label><input id="y1" type="email" data-s="email" value="'+esc(s.email)+'">'+
    '<label for="y2">PayPal username (from paypal.me/yourname)</label><input id="y2" type="text" data-s="paypalUser" value="'+esc(s.paypalUser)+'" placeholder="yourname">'+
    '<p class="hint">Buyers pay with PayPal or a debit/credit card on PayPal’s own page. Leave this empty and checkout shows a “not set up” message.</p>'+
    '<div class="bar" style="margin-top:22px"><h2>Beat licenses</h2>'+(s.licenses.length<6?'<button class="ghost" data-act="addlic">+ Add license</button>':"")+'</div>'+
    s.licenses.map(function(l,i){
      return '<div class="licbox"><div class="two"><div><label for="l'+i+'n">Name</label><input id="l'+i+'n" type="text" data-s="licenses.'+i+'.name" value="'+esc(l.name)+'" maxlength="60"></div>'+
        '<div><label for="l'+i+'p">Price (USD)</label><input id="l'+i+'p" type="number" min="0" data-s="licenses.'+i+'.price" data-t="num" value="'+esc(l.price)+'"></div></div>'+
        '<label for="l'+i+'k">What buyers get (one per line)</label><textarea id="l'+i+'k" rows="4" data-s="licenses.'+i+'.perks" data-t="lines">'+esc(l.perks.join("\n"))+'</textarea>'+
        (s.licenses.length>1?'<button class="rm ghost sm" style="margin-top:10px" data-act="rmlic" data-i="'+i+'">Remove this license</button>':"")+'</div>';
    }).join("");
}

/* ---------- events ---------- */
$("#panel").addEventListener("input", function(e){
  var el = e.target;
  if(el.dataset.s){ setPath(D.settings, el.dataset.s, readVal(el)); changed(); }
  else if(el.dataset.f){ var it = cur(); if(it){ setPath(it, el.dataset.f, readVal(el)); changed(); } }
});
$("#panel").addEventListener("change", function(e){
  var el = e.target;
  if(el.dataset.up && el.files && el.files[0]) upload(el.files[0], el.dataset.up);
});
$("#panel").addEventListener("click", function(e){
  var b = e.target.closest("[data-act]"); if(!b) return;
  var a = b.dataset.act, id = b.dataset.id;
  if(a==="new"){
    var kit = b.dataset.kind==="kit", it = {id:"n"+rid(), kind:b.dataset.kind, title:"", tags:[], bpm:0, key:"", price:kit?25:0, desc:"", audio:"", cover:"", stripe:{}, hidden:false};
    D.items.unshift(it); editId = it.id; changed(); renderAll();
    var f = $("#f1"); if(f) f.focus();
  }
  else if(a==="edit"){ editId = id; renderAll(); }
  else if(a==="back"){ var c = cur(); if(c && !c.title.trim()){ c.title = "Untitled"; changed(); } editId = null; renderAll(); }
  else if(a==="delete"){ var c2 = cur(); if(c2 && confirm("Delete “"+(c2.title||"this item")+"”?")){ D.items = D.items.filter(function(i){ return i.id!==editId; }); editId = null; changed(); renderAll(); } }
  else if(a==="up"||a==="down"){ move(id, a==="up"?-1:1); }
  else if(a==="rmfile"){ var c3 = cur(); if(c3){ c3[b.dataset.kind==="audio"?"audio":"cover"] = ""; changed(); renderAll(); } }
  else if(a==="preset"){ var pr = PRESETS[+b.dataset.i]; D.settings.theme.bg=pr.bg; D.settings.theme.panel=pr.panel; D.settings.theme.text=pr.text; D.settings.accent=pr.accent; changed(); renderAll(); }
  else if(a==="resetdesign"){ if(confirm("Reset all colors, fonts and layout to the original look?")){ D.settings.theme = JSON.parse(JSON.stringify(D.themeDefaults)); D.settings.accent = "#ffffff"; changed(); renderAll(); } }
  else if(a==="addlic"){ D.settings.licenses.push({id:"l"+rid(), name:"New license", price:49, perks:[]}); changed(); renderAll(); }
  else if(a==="rmlic"){ if(confirm("Remove this license?")){ D.settings.licenses.splice(+b.dataset.i,1); changed(); renderAll(); } }
});
function move(id, dir){
  var i = D.items.findIndex(function(x){ return x.id===id; }); if(i<0) return;
  var kind = D.items[i].kind, j = i + dir;
  while(j>=0 && j<D.items.length && D.items[j].kind!==kind) j += dir;
  if(j<0 || j>=D.items.length) return;
  var t = D.items[i]; D.items[i] = D.items[j]; D.items[j] = t; changed(); renderAll();
}

/* ---------- uploads ---------- */
function upload(file, kind){
  var it = cur(); if(!it) return;
  var limit = kind==="audio" ? 80 : 10;
  if(file.size > limit*1024*1024){ toast("That file is over "+limit+" MB.", true); return; }
  busy++; updateStatus();
  var xhr = new XMLHttpRequest();
  xhr.open("POST", "/api/admin/upload?kind="+kind+"&name="+encodeURIComponent(file.name));
  xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
  xhr.upload.onprogress = function(e){ if(e.lengthComputable) $("#status").textContent = "Uploading… "+Math.round(e.loaded/e.total*100)+"%"; };
  xhr.onload = function(){
    busy--; var j = null; try{ j = JSON.parse(xhr.responseText); }catch(e){}
    if(xhr.status===401){ showLogin(); return; }
    if(xhr.status!==200 || !j || !j.url){ toast((j && j.error) || "Upload failed.", true); updateStatus(); return; }
    it[kind==="audio"?"audio":"cover"] = j.url; changed(); renderAll(); toast("File uploaded.");
  };
  xhr.onerror = function(){ busy--; toast("Upload failed. Check your connection.", true); updateStatus(); };
  xhr.send(file);
}

init();
})();
