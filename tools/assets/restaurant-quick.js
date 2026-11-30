'use strict';
(()=>{const panel=document.getElementById('restaurantQuick');if(!panel)return;
for(const b of panel.querySelectorAll('button[data-restaurant-target]')){
 const target=document.getElementById(b.dataset.restaurantTarget);
 if(!target||typeof target.click!=='function')continue;
 b.disabled=target.disabled;b.hidden=false;
 b.addEventListener('click',()=>{if(!target.disabled)target.click();});
 new MutationObserver(()=>{b.disabled=target.disabled;}).observe(target,{attributes:true,attributeFilter:['disabled']});
}})();
