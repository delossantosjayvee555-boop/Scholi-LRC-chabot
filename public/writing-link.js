/* Receives text sent from Document analysis. */
try{const t=sessionStorage.getItem('scholi-draft'),d=document.getElementById('draft');if(t&&d){d.value=t;d.dispatchEvent(new Event('input',{bubbles:true}));sessionStorage.removeItem('scholi-draft')}}catch{}
