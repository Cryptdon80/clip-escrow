/* Master audit fix: Escape closes menus, remove injected email pills. */
(function(){
 function clean(){document.querySelectorAll('a,button,div,span').forEach(function(e){var t=(e.textContent||'').trim();if((t==='Send email'||/@gmail\.com/.test(t))&&e.children.length===0){var p=e.closest('a,button')||e;p.remove();}});}
 clean();
 document.addEventListener('keydown',function(ev){
  if(ev.key!=='Escape')return;
  document.querySelectorAll('#menu.open,#siteMenu,.menu.open,.cl-panel.open,.bold-overlay.open,.mobile-menu.open,.menu-panel:not([hidden])').forEach(function(p){
    if(p.id==='siteMenu'&&!document.body.classList.contains('menuOpen')&&!p.classList.contains('open'))return;
    p.classList.remove('open'); if(p.classList.contains('menu-panel'))p.hidden=true;
  });
  document.body.classList.remove('menu-open','menuOpen','cl-open','nav-open');
  document.querySelectorAll('[aria-expanded="true"]').forEach(function(b){if(/menu/i.test(b.getAttribute('aria-label')||'')||/menu/i.test(b.id))b.setAttribute('aria-expanded','false');});
  document.querySelectorAll('.menu-btn.open,.menuBtn.open,#menuBtn.open').forEach(function(b){b.classList.remove('open');});
 });
})();


/* Flaw fix 2026-12-23: menu links close panel and land on target. */
(function(){
 function closeAll(){
  document.querySelectorAll('#menu,#siteMenu,.menu,.cl-panel,.menu-panel,.mobile-menu').forEach(function(p){
   p.classList.remove('open'); if(p.id==='menu'&&p.hasAttribute('hidden')===false&&p.classList.contains('menu')){/* keep node hidden state handled below */}
  });
  var nm=document.getElementById('menu'); if(nm&&nm.hasAttribute('hidden')){}
  document.body.classList.remove('menuOpen','menu-open','cl-open','nav-open');
  document.body.style.overflow='';
  document.querySelectorAll('[aria-expanded="true"]').forEach(function(b){
   if(/menu/i.test(b.getAttribute('aria-label')||'')||/menu|burger/i.test(b.id+' '+b.className)){b.setAttribute('aria-expanded','false');b.classList.remove('open');b.setAttribute('aria-label','Open menu');}
  });
 }
 document.addEventListener('click',function(ev){
  var a=ev.target.closest&&ev.target.closest('#menu a[href^="#"],#siteMenu a[href^="#"],.cl-panel a[href^="#"],.menu-panel a[href^="#"]');
  if(!a)return;
  var id=a.getAttribute('href').slice(1); var t=id&&document.getElementById(id);
  ev.preventDefault(); closeAll();
  var nm=document.getElementById('menu'); if(nm&&a.closest('#menu')&&nm.hasAttribute('hidden')===false&&document.querySelector('header .burger[aria-controls="menu"]')){nm.hidden=true;}
  if(!t){window.scrollTo({top:0,behavior:'instant'});history.replaceState(null,'','#top');return;}
  history.replaceState(null,'','#'+id);
  var jump=function(){var y=t.getBoundingClientRect().top+window.scrollY-72;window.scrollTo({top:Math.max(0,y),behavior:'instant'});};
  jump(); setTimeout(jump,60); setTimeout(jump,220);
 },true);
})();

/* Half page menu links go straight to section 2026-12-23 */
(function(){
 var panels=[].slice.call(document.querySelectorAll('#menu,.cl-panel'));
 if(!panels.length)return;
 var wasHidden=panels.map(function(p){return p.hasAttribute('hidden')});
 function closeAll(){
  panels.forEach(function(p,i){p.classList.remove('open');if(wasHidden[i])p.hidden=true;p.setAttribute('aria-hidden','true')});
  document.body.classList.remove('menu-open','menuOpen','cl-open','nav-open');
  document.body.style.overflow='';document.documentElement.style.overflow='';
  document.querySelectorAll('#burger,#menuBtn,.cl-burger,.burger,.menu-btn').forEach(function(b){b.classList.remove('open');b.setAttribute('aria-expanded','false')});
 }
 panels.forEach(function(p){
  p.querySelectorAll('a[href^="#"]').forEach(function(a){
   a.addEventListener('click',function(ev){
    var id=a.getAttribute('href');if(!id||id.length<2)return;
    var target=document.querySelector(id);if(!target)return;
    ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();closeAll();
    function jump(){var h=document.querySelector('header');var off=h?Math.min(h.getBoundingClientRect().height+8,96):76;var y=target.getBoundingClientRect().top+window.scrollY-off;window.scrollTo({top:Math.max(0,y),behavior:'instant'})}
    jump();try{history.pushState(null,'',id)}catch(e){}
    [140,380,800].forEach(function(ms){setTimeout(jump,ms)});
   },true);
  });
 });
 document.addEventListener('keydown',function(ev){if(ev.key==='Escape')closeAll()});
})();
