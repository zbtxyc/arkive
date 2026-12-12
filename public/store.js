(function(){
'use strict';
var $ = function(s){ return document.querySelector(s); };
var esc = function(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
var ICON_PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>';
var ICON_PAUSE = '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
var CURRENCY = "USD";
var money = function(n){ return new Intl.NumberFormat("en-US",{style:"currency",currency:CURRENCY,maximumFractionDigits:0}).format(n); };

var S = null, FONTS = {}, items = [], cart = [], chosen = {}, filter = "All", current = null, playing = false;
try { cart = JSON.parse(localStorage.getItem("ni_cart")||"[]"); } catch(e){}
var saveCart = function(){ try{ localStorage.setItem("ni_cart", JSON.stringify(cart)); }catch(e){} };
var find = function(id){ return items.find(function(i){ return i.id===id; }); };
var licOf = function(it,l){ return it.kind==="kit" ? {id:"kit",name:"Sound kit",price:Number(it.price)||0} : S.licenses.find(function(x){ return x.id===l; }); };

function mix(hex, amt){ // lighten a #rrggbb color toward white
  var n = parseInt(hex.slice(1),16), r=n>>16&255, g=n>>8&255, b=n&255;
  var f = function(c){ return Math.round(c+(255-c)*amt); };
  return "#"+[f(r),f(g),f(b)].map(function(c){ return c.toString(16).padStart(2,"0"); }).join("");
}

function setData(d){
  S = d.settings; if(d.fonts) FONTS = d.fonts; items = d.items.filter(function(i){ return !i.hidden; });
  cart = cart.filter(function(c){ var it=find(c.k); return it && licOf(it,c.l); }); saveCart();
  if(current && !find(current)){ current=null; playing=false; audioEl.pause(); $("#player").classList.remove("on"); }
  paint();
}

function rgb(h){ var n=parseInt(h.slice(1),16); return [n>>16&255,n>>8&255,n&255]; }
function hexOf(a){ return "#"+a.map(function(c){ return Math.round(c).toString(16).padStart(2,"0"); }).join(""); }
function mixc(a,b,t){ var x=rgb(a), y=rgb(b); return hexOf([0,1,2].map(function(i){ return x[i]+(y[i]-x[i])*t; })); }
function lumOf(h){ var c=rgb(h); return (.299*c[0]+.587*c[1]+.114*c[2])/255; }
var RADII = {sharp:[0,0],soft:[8,6],round:[14,10],pill:[22,999]};
var HEROES = {small:"clamp(2rem,6vw,3.6rem)",medium:"clamp(2.4rem,7.5vw,4.6rem)",large:"clamp(2.8rem,9vw,5.8rem)",huge:"clamp(3.2rem,12vw,8rem)"};
var METERS = {short:"80px",medium:"120px",tall:"180px"};
function applyTheme(){
  var T = S.theme || {}, r = document.documentElement.style, bg = T.bg||"#050506", panel = T.panel||"#0e0e11", text = T.text||"#ededf0";
  r.setProperty("--bg",bg); r.setProperty("--panel",panel); r.setProperty("--text",text);
  r.setProperty("--panel2",mixc(panel,text,.07)); r.setProperty("--line",mixc(bg,text,.16)); r.setProperty("--muted",mixc(text,bg,.5));
  var b = rgb(bg), p = rgb(panel);
  r.setProperty("--bg-glass","rgba("+b.join(",")+",.92)"); r.setProperty("--panel-glass","rgba("+p.join(",")+",.98)");
  r.colorScheme = lumOf(bg)>.5 ? "light" : "dark";
  var hf = T.headingFont||"Bricolage Grotesque", bf = T.bodyFont||"Figtree";
  r.setProperty("--display","'"+hf+"','Segoe UI',system-ui,sans-serif"); r.setProperty("--body","'"+bf+"','Segoe UI',system-ui,sans-serif");
  var rad = RADII[T.radius]||RADII.round; r.setProperty("--r",rad[0]+"px"); r.setProperty("--rs",rad[1]+"px");
  r.setProperty("--hero-size",HEROES[T.heroSize]||HEROES.large); r.setProperty("--meter-h",METERS[T.meterHeight]||METERS.medium);
  document.body.dataset.align = T.align==="center" ? "center" : "left";
  $("#kits").hidden = T.showKits===false; $("#licenses").hidden = T.showLicenses===false;
  var nk = document.querySelector('nav a[href="#kits"]'), nl = document.querySelector('nav a[href="#licenses"]');
  if(nk) nk.hidden = T.showKits===false; if(nl) nl.hidden = T.showLicenses===false;
  $("#eq").style.display = T.showMeter===false ? "none" : "block";
  viz.setColors(T.meterLow||"#2bd45a", T.meterMid||"#ffb300", T.meterHigh||"#ff6a00"); viz.resize();
  var fams = []; [hf,bf].forEach(function(n){ if(fams.indexOf(n)<0 && Object.prototype.hasOwnProperty.call(FONTS,n)) fams.push(n); });
  if(fams.length){
    var url = "https://fonts.googleapis.com/css2?"+fams.map(function(n){ var w=FONTS[n]; return "family="+n.replace(/ /g,"+")+(w?":wght@"+w:""); }).join("&")+"&display=swap";
    var l = document.getElementById("themefonts");
    if(!l){ l = document.createElement("link"); l.id="themefonts"; l.rel="stylesheet"; document.head.appendChild(l); }
    if(l.getAttribute("href")!==url) l.setAttribute("href",url);
  }
}
function paint(){
  applyTheme();
  var root = document.documentElement.style;
  root.setProperty("--accent", S.accent); root.setProperty("--accent2", mix(S.accent,.4));
  (function(){ var n=parseInt(S.accent.slice(1),16), l=(.299*(n>>16&255)+.587*(n>>8&255)+.114*(n&255))/255; root.setProperty("--on-accent", l>.6?"#050506":"#ffffff"); })();
  var parts = S.name.trim().split(/\s+/), first = parts.shift();
  $("#logo").innerHTML = esc(first) + (parts.length ? "<span> "+esc(parts.join(" "))+"</span>" : "");
  $("#footName").textContent = S.name;
  document.title = S.name + " | Beats & Sound Kits";
  ["headline","sub","beatsTitle","kitsTitle","licTitle"].forEach(function(k){ $("#"+k).textContent = S.text[k]; });
  $("#mail").href = "mailto:"+S.email; $("#mail").textContent = S.email;
  $("#yr").textContent = new Date().getFullYear();
  $("#licBox").innerHTML = S.licenses.map(function(l){ return '<div class="lic"><h3>'+esc(l.name)+'</h3><div class="p">'+money(l.price)+'</div><ul>'+l.perks.map(function(p){ return "<li>"+esc(p)+"</li>"; }).join("")+"</ul></div>"; }).join("");
  renderFilters(); renderBeats(); renderKits(); renderCart(); setPlaying(playing);
}

/* player */
var audioEl = new Audio();
function load(id){
  var it = find(id); if(!it||!it.audio) return;
  current = id; viz.prepare(); audioEl.src = it.audio;
  audioEl.play().then(function(){ setPlaying(true); }).catch(function(){ setPlaying(false); toast("Could not play this preview."); });
  $("#pTitle").textContent = it.title + (it.kind==="beat"&&it.bpm ? " · "+it.bpm+" BPM" : "");
  $("#player").classList.add("on"); $("#pBar").style.width = "0";
}
function toggle(id){
  if(current===id){ if(playing){ audioEl.pause(); setPlaying(false); } else { viz.prepare(); audioEl.play(); setPlaying(true); } }
  else load(id);
}
function setPlaying(v){
  playing = v;
  $("#pBtn").innerHTML = v ? ICON_PAUSE : ICON_PLAY;
  viz.setActive(v);
  document.querySelectorAll("[data-id]").forEach(function(r){
    var on = r.dataset.id===current; r.classList.toggle("playing", on);
    var p = r.querySelector(".play"); if(p) p.innerHTML = on && v ? ICON_PAUSE : ICON_PLAY;
  });
}

/* mixer-style level meter: green to orange LED segments, driven by the real audio */
var viz = (function(){
  var el = $("#eq"), cv = document.createElement("canvas");
  cv.id = "eq"; cv.className = "eq"; cv.setAttribute("aria-hidden","true"); el.parentNode.replaceChild(cv, el);
  var g = cv.getContext("2d"), BAR = 12, GAP = 4, SEG = 6, SGAP = 2;
  var W = 0, H = 0, bars = 0, NS = 0, off = 0, lv = [], pk = [], hold = [];
  var actx = null, an = null, bins = null, ok = false, failed = false, silent = 0;
  var active = false, running = false, t0 = performance.now();
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var GREEN = "43,212,90", AMBER = "255,179,0", ORANGE = "255,106,0";

  function size(){
    var dpr = window.devicePixelRatio || 1; W = cv.clientWidth; H = cv.clientHeight; if(!W) return;
    cv.width = W*dpr; cv.height = H*dpr; g.setTransform(dpr,0,0,dpr,0,0);
    bars = Math.max(8, Math.floor((W+GAP)/(BAR+GAP))); off = (W - (bars*(BAR+GAP)-GAP))/2;
    NS = Math.floor((H+SGAP)/(SEG+SGAP));
    while(lv.length<bars){ lv.push(0); pk.push(0); hold.push(0); } lv.length = pk.length = hold.length = bars;
    draw();
  }
  function colorFor(s){ var f = s/NS; return f<.55 ? GREEN : f<.8 ? AMBER : ORANGE; }
  function draw(){
    if(!W) return; g.clearRect(0,0,W,H);
    for(var i=0;i<bars;i++){
      var x = off + i*(BAR+GAP), lit = Math.round(lv[i]*NS), pkSeg = Math.min(NS-1, Math.round(pk[i]*NS)-1);
      for(var s=0;s<NS;s++){
        var y = H - (s+1)*(SEG+SGAP) + SGAP, c = colorFor(s);
        g.fillStyle = (s<lit || s===pkSeg) ? "rgb("+c+")" : "rgba("+c+",.12)";
        g.fillRect(x, y, BAR, SEG);
      }
    }
  }
  function levels(t){
    var out = new Array(bars), i, tot = 0;
    if(ok && an && active){
      an.getByteFrequencyData(bins); var N = 100;
      for(i=0;i<bars;i++){
        var lo = Math.floor(Math.pow(i/bars,1.6)*N), hi = Math.max(lo+1, Math.floor(Math.pow((i+1)/bars,1.6)*N)), m = 0;
        for(var b=lo;b<hi;b++) if(bins[b]>m) m = bins[b];
        tot += m; out[i] = Math.min(1, Math.pow(m/255,1.4)*1.25);
      }
      silent = tot===0 ? silent+1 : 0;
      if(silent < 45) return out;
    }
    for(i=0;i<bars;i++){   // fallback motion if the browser can't read the audio
      var k = i/bars, w = Math.abs(Math.sin(t*2.1+i*.55))*(.6+.4*Math.sin(t*3.3+i*1.3));
      out[i] = active ? Math.min(1, (.12 + .8*w) * (1 - k*.45)) : 0;
    }
    return out;
  }
  function tick(){
    var t = (performance.now()-t0)/1000, target = levels(t), moving = false;
    for(var i=0;i<bars;i++){
      lv[i] = Math.max(target[i], lv[i]-.035);
      if(lv[i] >= pk[i]){ pk[i] = lv[i]; hold[i] = 22; } else if(hold[i]>0){ hold[i]--; } else { pk[i] = Math.max(0, pk[i]-.018); }
      if(lv[i]>.004 || pk[i]>.004) moving = true;
    }
    draw();
    if(active || moving) requestAnimationFrame(tick); else running = false;
  }
  function kick(){ if(still || running) return; running = true; requestAnimationFrame(tick); }
  window.addEventListener("resize", size);
  size();
  return {
    setColors: function(a,b,c){ GREEN = rgb(a).join(","); AMBER = rgb(b).join(","); ORANGE = rgb(c).join(","); draw(); },
    resize: size,
    prepare: function(){
      if(failed) return;
      try{
        if(!actx){
          var AC = window.AudioContext || window.webkitAudioContext; actx = new AC();
          var src = actx.createMediaElementSource(audioEl); an = actx.createAnalyser();
          an.fftSize = 256; an.smoothingTimeConstant = .7; src.connect(an); an.connect(actx.destination);
          bins = new Uint8Array(an.frequencyBinCount); ok = true;
        }
        if(actx.state==="suspended") actx.resume();
      }catch(e){ failed = true; ok = false; }
    },
    setActive: function(v){ active = v; if(v){ silent = 0; kick(); } else kick(); }
  };
})();

audioEl.addEventListener("timeupdate",function(){ if(audioEl.duration) $("#pBar").style.width = audioEl.currentTime/audioEl.duration*100+"%"; });
audioEl.addEventListener("ended",function(){ setPlaying(false); });
$("#pBtn").onclick = function(){ if(current) toggle(current); };
$("#pAdd").onclick = function(){ if(current) addToCart(current); };

/* render */
function renderFilters(){
  var tags = ["All"].concat(Array.from(new Set(items.filter(function(i){ return i.kind==="beat"; }).reduce(function(a,b){ return a.concat(b.tags||[]); },[]))));
  if(tags.indexOf(filter)<0) filter="All";
  $("#filters").innerHTML = tags.length>2 ? tags.map(function(t){ return '<button class="chip" aria-pressed="'+(t===filter)+'" data-t="'+esc(t)+'">'+esc(t)+"</button>"; }).join("") : "";
}
function renderBeats(){
  var rows = items.filter(function(i){ return i.kind==="beat" && (filter==="All"||(i.tags||[]).indexOf(filter)>=0); });
  if(!rows.length){ $("#list").innerHTML = '<div class="emptybox">New beats are on the way. Check back soon.</div>'; return; }
  $("#list").innerHTML = rows.map(function(b){
    var l = S.licenses.some(function(x){ return x.id===chosen[b.id]; }) ? chosen[b.id] : S.licenses[0].id;
    var inCart = cart.some(function(c){ return c.k===b.id&&c.l===l; });
    var meta = [b.bpm?b.bpm+" BPM":"", b.key||"", (b.tags||[]).join(", ")].filter(Boolean).join(" · ");
    return '<div class="row" data-id="'+esc(b.id)+'">'+
      '<button class="play" aria-label="Play '+esc(b.title)+'" '+(b.audio?"":"disabled")+'>'+ICON_PLAY+'</button>'+
      '<div class="info"><div class="title">'+esc(b.title)+'</div><div class="meta">'+esc(meta)+'</div></div>'+
      '<select class="sel" aria-label="License for '+esc(b.title)+'">'+S.licenses.map(function(x){ return '<option value="'+esc(x.id)+'"'+(x.id===l?" selected":"")+'>'+esc(x.name)+"</option>"; }).join("")+'</select>'+
      '<div class="price">'+money(S.licenses.find(function(x){ return x.id===l; }).price)+'</div>'+
      '<button class="add '+(inCart?"in":"")+'">'+(inCart?"In cart":"Add to cart")+'</button></div>';
  }).join("");
}
function renderKits(){
  var rows = items.filter(function(i){ return i.kind==="kit"; });
  if(!rows.length){ $("#kitBox").innerHTML = '<div class="emptybox" style="grid-column:1/-1;border:1px solid var(--line);border-radius:var(--r);background:var(--panel)">Drum and sound kits are coming soon.</div>'; return; }
  $("#kitBox").innerHTML = rows.map(function(k){
    var inCart = cart.some(function(c){ return c.k===k.id; });
    return '<div class="kit" data-id="'+esc(k.id)+'"><div class="cover">'+(k.cover?'<img src="'+esc(k.cover)+'" alt="">':"")+(k.audio?'<button class="play" aria-label="Play preview of '+esc(k.title)+'">'+ICON_PLAY+'</button>':"")+'</div>'+
      '<div class="body"><div class="title">'+esc(k.title)+'</div><div class="meta">'+esc((k.tags||[]).join(", "))+'</div><div class="desc">'+esc(k.desc||"")+'</div>'+
      '<div class="foot"><b>'+money(Number(k.price)||0)+'</b><button class="add '+(inCart?"in":"")+'">'+(inCart?"In cart":"Add to cart")+'</button></div></div></div>';
  }).join("");
}
document.addEventListener("click", function(e){
  var t = e.target;
  if(t.dataset && t.dataset.t){ filter=t.dataset.t; renderFilters(); renderBeats(); setPlaying(playing); return; }
  var host = t.closest(".row,.kit"); if(!host) return;
  var id = host.dataset.id, sel = host.querySelector(".sel");
  if(t.closest(".play")) toggle(id); else if(t.closest(".add")) addToCart(id, sel && sel.value);
});
document.addEventListener("change", function(e){
  if(e.target.matches(".sel")){ chosen[e.target.closest(".row").dataset.id] = e.target.value; renderBeats(); setPlaying(playing); }
});

/* cart */
function addToCart(id, lid){
  var it = find(id); if(!it) return;
  lid = it.kind==="kit" ? "kit" : (lid || chosen[id] || S.licenses[0].id);
  if(cart.some(function(c){ return c.k===id&&c.l===lid; })){ openCart(); return; }
  cart = cart.filter(function(c){ return c.k!==id; }); cart.push({k:id,l:lid}); saveCart();
  renderCart(); renderBeats(); renderKits(); setPlaying(playing); toast(it.title+" added to cart");
}
var priceOf = function(c){ return licOf(find(c.k),c.l).price; };
var cartTotal = function(){ return cart.reduce(function(s,c){ return s+priceOf(c); },0); };
function renderCart(){
  $("#count").textContent = cart.length; $("#total").textContent = money(cartTotal());
  $("#items").innerHTML = cart.length ? cart.map(function(c,i){ var it=find(c.k); return '<div class="item"><div><b>'+esc(it.title)+'</b><small>'+esc(licOf(it,c.l).name)+'</small><button data-rm="'+i+'">Remove</button></div><div>'+money(priceOf(c))+'</div></div>'; }).join("")
    : '<div class="empty">Your cart is empty. Add a beat or kit to get started.</div>';
  $("#pay").style.display = cart.length ? "" : "none";
  var link = cart.length===1 ? (find(cart[0].k).stripe||{})[cart[0].l] : "";
  $("#stripeBtn").style.display = link ? "" : "none";
}
$("#items").onclick = function(e){ if(e.target.dataset.rm!==undefined){ cart.splice(+e.target.dataset.rm,1); saveCart(); renderCart(); renderBeats(); renderKits(); setPlaying(playing); } };
function openCart(){ $("#drawer").classList.add("on"); $("#scrim").classList.add("on"); }
function closeCart(){ $("#drawer").classList.remove("on"); $("#scrim").classList.remove("on"); }
$("#openCart").onclick = openCart; $("#closeCart").onclick = closeCart; $("#scrim").onclick = closeCart;
document.addEventListener("keydown", function(e){ if(e.key==="Escape") closeCart(); });

/* checkout */
function needEmail(){
  var v = $("#email").value.trim();
  if(!/^\S+@\S+\.\S+$/.test(v)){ toast("Enter a valid email so we can send your files."); $("#email").focus(); return null; }
  return v;
}
$("#ppBtn").onclick = function(){
  if(!cart.length || !needEmail()) return;
  if(!S.paypalUser){ toast("Checkout is not set up yet. Please email "+S.email+"."); return; }
  window.open("https://www.paypal.me/"+encodeURIComponent(S.paypalUser)+"/"+cartTotal()+CURRENCY, "_blank", "noopener");
};
$("#stripeBtn").onclick = function(){
  var email = needEmail(); if(!email) return;
  var c = cart[0], u = new URL(find(c.k).stripe[c.l]); u.searchParams.set("prefilled_email", email);
  window.open(u.toString(), "_blank", "noopener");
};

var tt; function toast(m){ var t=$("#toast"); t.textContent=m; t.classList.add("on"); clearTimeout(tt); tt=setTimeout(function(){ t.classList.remove("on"); },3500); }
$("#pBtn").innerHTML = ICON_PLAY;

/* live preview from the admin window (same site only) */
window.addEventListener("message", function(e){
  if(e.origin!==location.origin || !e.data || e.data.type!=="ni-preview" || !e.data.data) return;
  setData(e.data.data);
});

fetch("/api/store",{cache:"no-store"}).then(function(r){ return r.json(); }).then(setData).catch(function(){
  $("#list").innerHTML = '<div class="emptybox">The store could not load. Please refresh.</div>';
});
})();
