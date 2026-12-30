const css=document.createElement('link');
css.rel='stylesheet';css.href=new URL('./catalog-cards.css',import.meta.url).href;
document.head.append(css);
function tag(name,cls,text){
 const node=document.createElement(name);node.className=cls;
 if(text!==undefined)node.textContent=text;
 return node;
}
export function displayBooks(parent,books,{page=0,more=false,fetchPage,all}={}){
 const box=tag('section','bookResults'),grid=tag('div','bookShelf');
 box.setAttribute('aria-label','Catalog results');
 parent.append(box);box.append(grid);
 function button(label,fn){
  const b=tag('button','bookPage',label);b.type='button';b.onclick=async()=>{
   const buttons=box.querySelectorAll('button');buttons.forEach(x=>x.disabled=true);
   try{await fn()}catch(e){status.textContent=e.message}
   finally{buttons.forEach(x=>x.disabled=false)}
  };return b;
 }
 const status=tag('p','bookCount');status.setAttribute('role','status');
 function draw(items,n,hasNext){
  grid.replaceChildren();
  for(const [i,b] of items.entries()){
   const card=tag('article','bookCard'),art=tag('div','bookArt');
   art.dataset.tint=String((i+n)%4);
   const initial=tag('span','bookInitial',Array.from(b.title.trim())[0]?.toUpperCase()||'§');
   initial.setAttribute('aria-hidden','true');art.append(initial);
   if(typeof b.cover_webp==='string'&&b.cover_webp.length<=32000&&/^UklGR[A-Za-z0-9+/]+=*$/.test(b.cover_webp)){
    const img=tag('img','bookImage');img.loading='lazy';img.decoding='async';
    img.alt='Cover for '+b.title;img.onerror=()=>img.remove();
    img.src='data:image/webp;base64,'+b.cover_webp;art.append(img);
   }
   const info=tag('div','bookInfo');
   if(b.subject)info.append(tag('span','bookSubject',b.subject));
   info.append(tag('h3','bookName',b.title));
   if(b.author)info.append(tag('p','bookAuthor',b.author));
   for(const [label,value] of [['Call number',b.call_number],['ISBN',b.isbn]]){
    if(value)info.append(tag('div','bookDetail',label+' '+value));
   }
   if(b.source)info.append(tag('div','bookDetail',[b.source,b.asof].filter(Boolean).join(' · ')));
   const badge=tag('strong','bookStock',b.available==null?'Check availability with your library':b.available+' of '+b.copies+' available');
   badge.dataset.state=b.available==null?'unknown':b.available?'available':'out';
   info.append(badge);card.append(art,info);grid.append(card);
  }
  const pager=tag('div','bookPager');
  async function move(next){
   status.textContent='Loading titles…';
   const result=await fetchPage(next);
   if(!box.isConnected)return;
   draw(result.books,next,result.more);box.tabIndex=-1;box.focus({preventScroll:true});box.scrollIntoView({block:'start'});
  }
  status.textContent=items.length?'Showing '+(n*24+1)+'–'+(n*24+items.length)+' · Confirm availability with your library.':'No matching catalog records.';
  if(n&&fetchPage)pager.append(button('Previous',()=>move(n-1)));
  if(hasNext&&fetchPage)pager.append(button('Next page',()=>move(n+1)));
  if(all)pager.append(button('Browse all matches',all));
  box.replaceChildren(status,grid,pager);
 }
 draw(books,page,more);
}
