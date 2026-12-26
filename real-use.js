/* Real-use layer 26 Dec: autosave inputs, export, share, verify. Design untouched; collapsed panel. */
(function(){
var KEY='realuse:'+location.pathname;
function fields(){return Array.prototype.slice.call(document.querySelectorAll('input,select,textarea')).filter(function(e){return e.type!=='file'&&e.type!=='password'&&!e.closest('#realuse')})}
function id(e,i){return e.id||e.name||('field'+i)}
function collect(){var o={};fields().forEach(function(e,i){o[id(e,i)]=e.type==='checkbox'||e.type==='radio'?e.checked:e.value});return o}
function apply(o){if(!o)return;fields().forEach(function(e,i){var v=o[id(e,i)];if(v===undefined)return;if(e.type==='checkbox'||e.type==='radio')e.checked=!!v;else e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})}
function seal(s){var h=5381;for(var i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;return h.toString(16)}
function snapshot(){var d={app:document.title,url:location.href.split('#')[0],savedAt:new Date().toISOString(),inputs:collect(),output:(document.body.innerText||'').slice(0,4000)};d.seal=seal(JSON.stringify(d.inputs)+d.output);return d}
function save(){try{localStorage.setItem(KEY,JSON.stringify(snapshot()));note('Saved in this browser. Refresh-safe.')}catch(e){note('Save failed: '+e.message)}}
function note(t){var n=document.getElementById('realuse-note');if(n)n.textContent=t}
try{var shared=location.hash.match(/realuse=([A-Za-z0-9%_-]+)/);if(shared){apply(JSON.parse(decodeURIComponent(escape(atob(shared[1].replace(/-/g,'+').replace(/_/g,'/'))))))}else{var old=localStorage.getItem(KEY);if(old)apply(JSON.parse(old).inputs)}}catch(e){}
document.addEventListener('input',function(){clearTimeout(window.__ruT);window.__ruT=setTimeout(function(){try{localStorage.setItem(KEY,JSON.stringify(snapshot()))}catch(e){}},600)});
var box=document.createElement('div');box.id='realuse';box.style.cssText='position:fixed;right:14px;bottom:14px;z-index:99999;font:14px system-ui,sans-serif';
box.innerHTML='<button id="realuse-toggle" style="background:#111;color:#fff;border:1px solid #555;border-radius:999px;padding:9px 14px;cursor:pointer;box-shadow:0 4px 18px rgba(0,0,0,.35)">Save \u00b7 Export \u00b7 Share</button><div id="realuse-panel" hidden style="margin-top:8px;background:#111;color:#fff;border:1px solid #555;border-radius:12px;padding:12px;width:230px;box-shadow:0 8px 30px rgba(0,0,0,.4)"><b>Real use</b><p style="margin:6px 0;color:#ccc;font-size:12px">Inputs autosave in this browser.</p><div style="display:grid;gap:6px"><button data-a="save">Save now</button><button data-a="export">Export JSON + seal</button><button data-a="share">Share link with inputs</button><button data-a="verify">Verify saved seal</button><button data-a="clear">Clear saved inputs</button></div><p id="realuse-note" style="margin:8px 0 0;color:#9be7a8;font-size:12px"></p></div>';
document.body.appendChild(box);
box.querySelectorAll('#realuse-panel button').forEach(function(b){b.style.cssText='background:#222;color:#fff;border:1px solid #555;border-radius:8px;padding:8px;cursor:pointer;text-align:left'});
document.getElementById('realuse-toggle').onclick=function(){var p=document.getElementById('realuse-panel');p.hidden=!p.hidden};
box.addEventListener('click',function(ev){var a=ev.target.getAttribute&&ev.target.getAttribute('data-a');if(!a)return;
if(a==='save')save();
if(a==='clear'){localStorage.removeItem(KEY);note('Saved inputs cleared.')}
if(a==='export'){var d=snapshot();var blob=new Blob([JSON.stringify(d,null,2)],{type:'application/json'});var link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=(document.title||'export').replace(/[^a-z0-9]+/gi,'-').toLowerCase()+'-export.json';link.click();note('Exported. Seal '+d.seal)}
if(a==='share'){var enc=btoa(unescape(encodeURIComponent(JSON.stringify(collect())))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');var url=location.href.split('#')[0]+'#realuse='+enc;if(navigator.share)navigator.share({title:document.title,url:url}).catch(function(){});else if(navigator.clipboard)navigator.clipboard.writeText(url).then(function(){note('Share link copied. It restores these inputs.')});note('Share link ready: '+url.slice(0,60)+'…')}
if(a==='verify'){try{var d=JSON.parse(localStorage.getItem(KEY)||'null');if(!d){note('Nothing saved yet.')}else{var ok=d.seal===seal(JSON.stringify(d.inputs)+d.output);note(ok?'Verified: saved seal matches ('+d.seal+').':'Verify failed: saved data changed.')}}catch(e){note('Verify failed.')}}});
})();
