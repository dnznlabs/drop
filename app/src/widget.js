/* ═══ drop widget — the second document `App` serves. MIT. ═══

   Ported from dnznlabs/rake `app/src/widget.js` at a5ab262: the skeleton (one IIFE, the mounts
   found by attribute, one stylesheet injected once, the host's font and ink, the luminance guess,
   `esc`, a decoder that answers `null` rather than throwing, the provider rule, the full and
   compact variants). The link is always drawn, where Rake's is opt-in.
   What it reads and draws is Drop's.

   One `eth_call` of `snapshot(0, 0)`, and one of `allocationOf(address)` when there is an address
   to look up; a token drop adds `decimals()` and `symbol()`. Nothing else: no block, no logs, no
   analytics, never a transaction and never an account prompt, so the one thing a host can do with
   it is show a drop. Criterion 3 greps this file for the two write-side method names; keep both out
   of it, comments included.

   Mount:

     <div data-drop="0x…"          the drop to read
          data-chain="8453"        the chain it is on; defaults to 1
          data-rpc="https://…"     optional: read through this endpoint instead of the wallet
          data-for="0x…"           optional: show this address's own amount and status
          data-variant="compact"   optional: name, a thin bar and one line of totals; the default
                                   is the dapp's featured block — the tall bar and its four ticks
          data-theme="dark|light"  optional: overrides the host-luminance guess
          data-link="https://…"    optional: where "view the drop →" points, another copy of the
                                   dapp; by default the copy that served this script
     ></div>

   Without `data-rpc` the read goes through `window.ethereum`, and only after `eth_chainId` agrees
   with `data-chain`: a wallet on another chain is a failure state, never a silent read of another
   chain's address. Neither is a failure state too. Without `data-for`, the wallet path shows the
   first account the wallet already exposes, if any.

   `app/build.mjs` minifies this into `app/dist/widget.js` and refuses above 10,240 bytes. */
(function () {
'use strict';
/* `cast sig` of each. Literals, because this file carries no keccak: `test/fixtures/abi/selectors.txt`
   is the oracle for the first two and `test/widget.test.mjs` compares them; the last two are ERC-20's. */
var SNAP = '0x37c3071a', ALLOC = '0xa4f82f27', DEC = '0x313ce567', SYM = '0x95d89b41';
/* The page's `CHAINS`, so a chain reads by the same name in the widget and in the dapp. */
var CHAINS = {
 '1': 'mainnet', '10': 'op mainnet', '8453': 'base', '42161': 'arbitrum', '4326': 'megaeth', '4663': 'robinhood',
 '11155111': 'sepolia', '84532': 'base sepolia', '31337': 'anvil', '31338': 'anvil-b'
};
/* Read now: `currentScript` is null by the time a deferred mount runs. Inlined into the dapp it has
   no src, so its link resolves against the page itself and stays in the same tab. */
var SRC = document.currentScript && document.currentScript.src;
var WEI = 10n ** 18n, DUST = 10n ** 14n;

/* One stylesheet under `#dp-css`. The bar is `drop.css`'s: funded the rail, allocated the hatched
   span, claimed the accent fill. Ink and rules are the host's `currentColor`; the accent, amber and
   red are `theme.css:5–6`'s, light and dark, and `test/widget.test.mjs` pins every literal to it. */
var CSS = '.dp{font:inherit;color:inherit;--dp-ac:oklch(.47 .09 190);--dp-am:#B8741A;--dp-er:#B23A2E}'
+ '.dp.dp-dk{--dp-ac:oklch(.58 .09 190);--dp-am:#CE9640;--dp-er:#D06456}'
+ '.dp-h{font-weight:600}'
+ '.dp-m{font-size:11px;opacity:.55;margin-top:2px}'
+ '.dp-b{position:relative;overflow:hidden;height:14px;margin-top:9px;border:1px solid currentColor}'
+ '.dp-x{border:1px dashed var(--dp-er)}'
+ '.dp-ld{border-style:dashed;opacity:.4}'
+ '.dp-a,.dp-c{position:absolute;top:0;bottom:0;left:0}'
+ '.dp-a{background:repeating-linear-gradient(-45deg,currentColor 0 1px,transparent 1px 5px)}'
+ '.dp-c{background:var(--dp-ac)}'
+ '.dp-t{display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px 12px;font-size:12px;margin-top:7px}'
+ '.dp-t b{font-variant-numeric:tabular-nums}'
+ '.dp-ok{color:var(--dp-ac)}.dp-wn{color:var(--dp-am)}.dp-no{color:var(--dp-er)}.dp-dm{opacity:.55}'
+ '.dp-msg{font-size:12px;opacity:.55;margin-top:7px}'
+ '.dp-err{font-size:12px;color:var(--dp-er);margin-top:7px}'
+ '.dp-rt{all:unset;cursor:pointer;border-bottom:1px solid var(--dp-er)}'
/* The full variant is the dapp's featured block: `--bar-h`'s 32 px, and `.ticks.rt`'s four columns
   with `.glyph.c`'s swatches, at theme.css's sizes. */
+ '.dp-B{height:32px;margin-top:10px}'
+ '.dp-k{display:flex;flex-wrap:wrap}'
+ '.dp-k>div{flex:1 0 auto;border-left:1px solid;border-color:color-mix(in srgb,currentColor 25%,transparent);padding:9px 12px 0 10px}'
+ '.dp-k b{font-size:15px;font-variant-numeric:tabular-nums}.dp-k span{display:block;font-size:12px;opacity:.65;white-space:nowrap}'
+ '.dp-g{display:inline-block;width:10px;height:10px;vertical-align:-1px;margin-right:8px;border:1px solid currentColor}'
+ '.dp-g.dp-ok{background:var(--dp-ac);border-color:var(--dp-ac)}.dp-g.dp-a{position:static}'
+ '.dp a{color:inherit;text-decoration:none;border-bottom:1px solid currentColor}';

/* The bidi controls are dropped, not escaped: U+202A–U+202E and U+2066–U+2069 reorder what follows
   them, so an owner-chosen name could reverse the line it sits in (Rake's R15). Written as `\u`
   escape text, as Rake's are, so a reader and a grep both see them. */
function esc(s){return String(s).replace(/[\u202A-\u202E\u2066-\u2069]/g,'').replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function short(a){return a.slice(0,6)+'…'+a.slice(-4)}
function cname(id){return CHAINS[id]||'chain '+id}
function group(n){return String(n).replace(/\B(?=(\d{3})+$)/g,',')}
/* `Model.amount`, in small: ETH truncated to four decimals with the dust floor, a token in whole
   units at its decimals. A token whose `decimals()` or `symbol()` did not answer prints the raw
   integer and no symbol, which is true where a guessed scale would not be. Plain text, like
   `Model.amount`'s: the symbol is the token deployer's, so `paint`'s `A` escapes every amount. */
function amount(v,u){
 if(u){if(u.decimals==null||u.symbol==null)return group(v);
  var w=v/10n**BigInt(u.decimals);return v===0n?'0 '+u.symbol:w===0n?'< 1 '+u.symbol:group(w)+' '+u.symbol}
 if(v===0n)return 'Ξ0.0000';if(v<DUST)return '< Ξ0.0001';
 return 'Ξ'+group(v/WEI)+'.'+String(v%WEI/DUST).padStart(4,'0')}
/* `Model.solvency`'s two widths: funded is balance + claimed, allocated is unclaimed + claimed,
   each a share of funded with two decimals, clamped at 100. */
function pctOf(p,w){return w===0n?0:Math.min(100,Number(p*10000n/w)/100)}
function solv(s){var f=s.balance+s.claimed;return{a:pctOf(s.unclaimed+s.claimed,f),c:pctOf(s.claimed,f)}}
/* `Model.verdict`'s cases, in its order, keyed the same so the test compares the two. "Now" is the
   wall clock: the widget reads no block. */
function status(e,s,now){
 var due=e.allocated-e.claimed,past=s.deadline!==0&&now>s.deadline;
 if(due===0n)return e.revokedAt?{k:'revoked',t:'revoked',c:'wn'}:e.claimed>0n?{k:'claimed',t:'claimed',c:'',v:e.claimed}:{k:'none',t:'not listed',c:'dm'};
 if(past&&s.strict)return{k:'expired',t:'closed',c:'no'};
 if(s.balance<due)return{k:'short',t:'claimable · drop short',c:'wn',v:due};
 return{k:'open',t:e.claimed>0n?'claimed in part · claimable':'claimable',c:'ok',v:due}}
function isDark(el){
 var n=el;while(n&&n!==document.documentElement){
  var bg=getComputedStyle(n).backgroundColor,m=bg&&bg.match(/rgba?\(([^)]+)\)/);
  if(m){var p=m[1].split(',').map(parseFloat);if(p.length<4||p[3]>0)return (0.2126*p[0]+0.7152*p[1]+0.0722*p[2])/255<0.45}
  n=n.parentElement}
 return false}

/* ---- the decoder ----------------------------------------------------------------------------- */
/* Every read is bounded by the body: a word past its end, or a length word longer than what is left,
   throws, and `decode`'s `catch` answers `null` — so a hostile `data-rpc` gets the error state, never
   a frozen tab (Rake's R12). The hex check comes first so nothing slices a body that is not hex (R14). */
function reader(hex){
 if(!/^0x([0-9a-fA-F]{2})*$/.test(hex||''))throw 0;
 var H=hex.slice(2).toLowerCase(),L=H.length/2;
 function w(p){if(p<0||p+32>L)throw 0;return H.substr(p*2,64)}
 function big(p){return BigInt('0x'+w(p))}
 function n(p){var v=big(p);if(v>BigInt(L))throw 0;return Number(v)}
 function adr(p){return '0x'+w(p).slice(24)}
 /* A `string` is bytes to the EVM and need not be UTF-8: the latin1 fallback cannot throw, so a bad
    byte prints as mojibake and the mount still renders (Rake's #67). */
 function txt(p){var k=n(p),s='',i=0;if(p+32+k>L)throw 0;for(;i<k;i++)s+='%'+H.substr((p+32+i)*2,2);
  try{return decodeURIComponent(s)}catch(e){return s.replace(/%(..)/g,function(_,c){return String.fromCharCode(parseInt(c,16))})}}
 return{big:big,n:n,adr:adr,txt:txt,L:L}}

/* `snapshot()` is one dynamic struct (`src/Drop.sol`'s `Snapshot`): a head word holding its offset,
   then token, owner, name, deadline, frozen, strict, balance, unclaimed, claimed, count, page. The
   page is not drawn, only bounded: a length word that would overrun the body is not a snapshot. */
function decode(hex){
 try{
  var r=reader(hex),b=r.n(0),pg=b+r.n(b+320),k=r.n(pg);
  if(pg+32+k*128>r.L)throw 0;
  return{token:r.adr(b),owner:r.adr(b+32),name:r.txt(b+r.n(b+64)),deadline:Number(r.big(b+96)),
   frozen:r.big(b+128)>0n,strict:r.big(b+160)>0n,balance:r.big(b+192),unclaimed:r.big(b+224),
   claimed:r.big(b+256),count:Number(r.big(b+288))}
 }catch(e){return null}}
/* `allocationOf()`'s `Entry`: four static words. */
function decodeEntry(hex){
 try{var r=reader(hex);return{to:r.adr(0),allocated:r.big(32),claimed:r.big(64),revokedAt:Number(r.big(96))}}catch(e){return null}}
function word(a){return a.slice(2).toLowerCase().padStart(64,'0')}

/* ---- the provider ---------------------------------------------------------------------------- */
/* Resolves to a `call(to, data)` that answers the return hex or `null`, plus the viewer the wallet
   already exposes; or rejects with the sentence the failure state prints. */
/* `data-rpc` is asked its chain first, as the wallet is (rake 418ba57, the review's R-20): an endpoint
   for another chain would otherwise be painted under `data-chain`'s name. */
function provider(cid,rpc){
 if(rpc){
  var q=function(m,p){return fetch(rpc,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:m,params:p})})
    .then(function(r){return r.json()}).then(function(j){return j&&j.result||null})};
  return q('eth_chainId',[]).then(function(id){
   if(parseInt(id,16)!==parseInt(cid,10))throw 'data-rpc is on '+cname(parseInt(id,16))+', this drop is on '+cname(cid);
   return{call:function(to,data){return q('eth_call',[{to:to,data:data},'latest'])}}})}
 var w=window.ethereum;
 if(!w)return Promise.reject('no wallet and no data-rpc — nothing to read this drop with');
 return w.request({method:'eth_chainId'}).then(function(id){
  var on=parseInt(id,16);
  if(on!==parseInt(cid,10))throw 'wallet is on '+cname(on)+', this drop is on '+cname(cid);
  return w.request({method:'eth_accounts'}).catch(function(){return[]}).then(function(acc){
   return{viewer:acc&&acc[0],call:function(to,data){return w.request({method:'eth_call',params:[{to:to,data:data},'latest']}).catch(function(){return null})}}})})}

/* ---- rendering ------------------------------------------------------------------------------- */
function inject(){
 if(document.getElementById('dp-css'))return;
 var s=document.createElement('style');s.id='dp-css';s.textContent=CSS;document.head.appendChild(s)}
/* A width is the one value that comes from the chain, so it is the one declaration not in the sheet. */
function widths(el){var s=el.querySelectorAll('[data-w]'),i=0;for(;i<s.length;i++)s[i].style.width=s[i].getAttribute('data-w')+'%'}
function fail(el,text){
 el.innerHTML='<div class="dp-b dp-x"></div><div class="dp-err">'+esc(text)+' · <button class="dp-rt" data-retry>retry</button></div>';
 el.querySelector('[data-retry]').addEventListener('click',function(){render(el)})}
function render(el){
 inject();
 /* Each render takes a generation, and only the newest paints (CF-6): a re-mount or refresh while a
    read is pending would otherwise end with whichever endpoint answered last, maybe the old address. */
 var g=el.dpGen=(el.dpGen||0)+1;
 var addr=el.getAttribute('data-drop')||'',cid=el.getAttribute('data-chain')||'1';
 var who=el.getAttribute('data-for'),theme=el.getAttribute('data-theme');
 el.classList.add('dp');el.classList.toggle('dp-dk',theme?theme==='dark':isDark(el));
 /* Shape-checked before anything is written: a host that renders sanitised user HTML keeps
    `data-*`, so the attribute is not always the host's own text, and none of it is echoed back. */
 if(!/^0x[0-9a-fA-F]{40}$/.test(addr)){fail(el,'data-drop is not an address');return}
 if(who&&!/^0x[0-9a-fA-F]{40}$/.test(who)){fail(el,'data-for is not an address');return}
 el.innerHTML='<div class="dp-b dp-ld"></div><div class="dp-msg">reading drop…</div>';
 var where=short(addr)+' on '+cname(cid),P;
 provider(cid,el.getAttribute('data-rpc')).then(function(p){
  P=p;who=who||p.viewer;return p.call(addr,SNAP+word('0x0')+word('0x0'))
 }).then(function(hex){
  /* A codeless address answers `0x`: that is its own sentence, not a decode failure. */
  if(hex==='0x')throw 'nothing is deployed at '+where;
  var s=decode(hex);if(!s)throw 'could not read drop '+where;
  var tok=!/^0x0{40}$/.test(s.token);
  return Promise.all([
   who?P.call(addr,ALLOC+word(who)).then(decodeEntry):null,
   tok?P.call(s.token,DEC).then(function(h){try{var d=Number(reader(h).big(0));return d<=77?d:null}catch(e){return null}}):null,
   tok?P.call(s.token,SYM).then(function(h){try{var r=reader(h);return r.txt(r.n(0))}catch(e){return null}}):null
  ]).then(function(x){if(el.dpGen===g)paint(el,addr,cid,s,x[0],tok?{decimals:x[1],symbol:x[2]}:null)})
 }).catch(function(why){if(el.dpGen===g)fail(el,typeof why==='string'?why:'could not read drop '+where)})}
function paint(el,addr,cid,s,e,u){
 var now=Math.floor(Date.now()/1000),b=solv(s),v=e&&status(e,s,now),full=el.getAttribute('data-variant')!=='compact',href=null;
 /* `http:`/`https:` only: a script scheme in `data-link` would run in the host's origin. */
 try{var l=new URL(el.getAttribute('data-link')||(SRC?new URL('./',SRC).href:location.href),location.href);
  if(l.protocol==='http:'||l.protocol==='https:')href=l.href.split('#')[0]+'#/drops/'+addr}catch(x){}
 var A=function(x){return esc(amount(x,u))},tot=s.unclaimed+s.claimed,sw=function(c){return '<i class="dp-g'+c+'"></i>'};
 var me=v?'<span>'+(v.v!=null?'<b>'+A(v.v)+'</b> ':'')+'<span'+(v.c?' class="dp-'+v.c+'"':'')+'>'+v.t+'</span></span>':'';
 var flags=(s.frozen?' · frozen':'')+(s.strict&&s.deadline&&now>s.deadline?' · closed':'');
 var go=href?' · <a href="'+esc(href)+'"'+(SRC?' target="_blank" rel="noopener noreferrer"':'')+'>view the drop →</a>':'';
 var bar='<div class="dp-b'+(full?' dp-B':'')+'"><span class="dp-a" data-w="'+b.a+'"></span><span class="dp-c" data-w="'+b.c+'"></span></div>';
 var head='<div class="dp-h">'+esc(s.name||'unnamed drop')+'</div><div class="dp-m">'+esc(cname(cid))+' · '+short(addr)+'</div>';
 var n=s.count+' recipient'+(s.count===1?'':'s');
 el.innerHTML=full
  ?head+bar+'<div class="dp-k">'
   +'<div><b class="dp-ok">'+A(s.claimed)+'</b><span>'+sw(' dp-ok')+'claimed</span></div>'
   +'<div><b>'+A(s.unclaimed)+'</b><span>'+sw(' dp-a')+'unclaimed</span></div>'
   +'<div><b>'+A(s.balance>s.unclaimed?s.balance-s.unclaimed:0n)+'</b><span>'+sw('')+'surplus</span></div>'
   +'<div><b>'+A(s.balance+s.claimed)+'</b><span>funded</span></div></div>'
   +'<div class="dp-t"><span>'+n+flags+go+'</span>'+me+'</div>'
  :head+bar+'<div class="dp-t"><span>'+n+' · '+A(s.claimed)+' of '+A(tot)+' claimed'+flags+go+'</span>'+me+'</div>';
 widths(el)}

function mountAll(){for(var els=document.querySelectorAll('[data-drop]'),i=0;i<els.length;i++)render(els[i])}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountAll);else mountAll();
window.DropWidget={mount:render,refresh:mountAll};
})();
