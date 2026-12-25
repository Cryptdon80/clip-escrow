
(function(){
 var icons=['<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>','<path d="M4 19V5"/><path d="M4 15c4-3 8 3 16 0V5c-8 3-12-3-16 0"/>','<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="m9 12 2 2 4-4"/>','<path d="M5 12h14M13 6l6 6-6 6"/>','<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12h8M12 8v8"/>','<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'];
 document.querySelectorAll('.menu nav a, nav.menu a, .menu > a').forEach(function(a,i){
   if(!a.querySelector('.nf-ic')&&!a.querySelector('svg')){a.insertAdjacentHTML('afterbegin','<svg class="nf-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[i%icons.length]+'</svg>');}
   a.addEventListener('click',function(){document.querySelectorAll('.menu a').forEach(function(x){x.classList.remove('nf-active');x.removeAttribute('aria-current')});a.classList.add('nf-active');a.setAttribute('aria-current','true');});
 });
 var links=[].slice.call(document.querySelectorAll('.menu a[href^="#"]'));
 if('IntersectionObserver' in window&&links.length){var map={};links.forEach(function(a){map[a.getAttribute('href').slice(1)]=a});
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting&&map[e.target.id]){links.forEach(function(x){x.classList.remove('nf-active')});map[e.target.id].classList.add('nf-active')}})},{rootMargin:'-30% 0px -60% 0px'});
  Object.keys(map).forEach(function(id){var el=document.getElementById(id);if(el)io.observe(el)});}
})();
