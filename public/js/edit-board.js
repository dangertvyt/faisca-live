function setupEditBoard(socket, root, preview) {
  let items=[], page=0, rotation;
  function draw(){
    clearInterval(rotation);root.replaceChildren();
    if(!items.length && !preview)return;
    const board=document.createElement('div'); board.className='edit-board';
    const title=document.createElement('h2'); title.textContent='Presentes com edit';board.append(title);
    if(!items.length){
      const help=document.createElement('div');help.textContent='Ative uma regra de presente com vídeo para preencher a lista.';board.append(help);
    } else {
      const cols=Math.min(items.length,innerWidth<500?2:innerWidth<850?3:4);
      const size=cols*(innerHeight<420?1:2), pages=Math.ceil(items.length/size);
      page%=pages;
      if(pages>1){
        const n=document.createElement('small');n.textContent=(page+1)+' / '+pages;title.append(n);
        rotation=setInterval(()=>{page++;draw()},7000);
      }
      const grid=document.createElement('div');grid.className='gifts';grid.style.setProperty('--cols',cols);
      for(const g of items.slice(page*size,(page+1)*size)){
        const tile=document.createElement('div');tile.className='edit-tile';
        const art=document.createElement('div');art.className='art';art.textContent='🎁';
        if(g.image && /^https:\/\//i.test(g.image)){
          const img=new Image();img.alt='';img.referrerPolicy='no-referrer';img.onerror=()=>{art.textContent='🎁'};img.src=g.image;art.replaceChildren(img);
        }
        const name=document.createElement('b');name.textContent=g.name;tile.append(art,name);
        if(g.coins>0||g.min>1){
          const price=document.createElement('small');
          price.textContent=g.min>Math.max(1,g.coins)?'Mín. '+g.min.toLocaleString('pt-BR')+' moedas':g.coins.toLocaleString('pt-BR')+(g.coins===1?' moeda':' moedas');tile.append(price);
        }
        grid.append(tile);
      }
      board.append(grid);
    }
    root.append(board);
    if(board.scrollHeight>innerHeight*.92)board.style.zoom=String(innerHeight*.9/board.scrollHeight);
  }
  socket.on('editGifts',list=>{if(Array.isArray(list)){items=list;page=0;draw();}});
  window.addEventListener('resize',draw);
}
