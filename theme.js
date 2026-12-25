(function(){
  var KEY='clipescrow-theme';
  function current(){return document.documentElement.getAttribute('data-theme')==='light'?'light':'dark';}
  function apply(theme){
    document.documentElement.setAttribute('data-theme',theme);
    try{localStorage.setItem(KEY,theme);}catch(e){}
    var btn=document.getElementById('themeBtn');
    if(btn){
      var light=theme==='light';
      btn.setAttribute('aria-pressed',light?'true':'false');
      btn.setAttribute('aria-label',light?'Switch to dark mode':'Switch to light mode');
      btn.title=light?'Dark mode':'Light mode';
    }
    var meta=document.querySelector('meta[name="theme-color"]');
    if(meta)meta.setAttribute('content',theme==='light'?'#f3f6fd':'#060b1d');
  }
  function init(){
    apply(current());
    var btn=document.getElementById('themeBtn');
    if(btn)btn.addEventListener('click',function(){apply(current()==='light'?'dark':'light');});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
  if(typeof module!=='undefined'&&module.exports)module.exports={key:KEY};
})();
