(() => {
  globalThis.__ctTargets = [];
  if (!globalThis.__ctInstalled) {
    globalThis.__ctInstalled = true;
    let effect;
    function clear() { effect?.cancel(); effect = null; }
    chrome.runtime.onConnect.addListener(port=>{
      if (port.name !== 'cleantable') return;
      port.onDisconnect.addListener(clear);
      port.onMessage.addListener(({id})=>{
        clear();
        const target = globalThis.__ctTargets[id];
        if (!target?.isConnected) return;
        target.scrollIntoView({block:'center',behavior:'smooth'});
        effect = target.animate([{outline:'3px solid #29c5e7aa',outlineOffset:'3px'}],
          {duration:250,fill:'forwards'});
      });
    });
  }
  const pre = document.querySelector('pre');
  if (pre && !pre.closest('[aria-hidden="true"]') && pre.getClientRects().length && getComputedStyle(pre).visibility === 'visible' &&
      (document.contentType.includes('json') || document.body.innerText.trim() === pre.innerText.trim())) {
    globalThis.__ctTargets.json = pre;
    return pre.textContent;
  }
  return null;
})();
