/* InSe art adapted from the supplied Opus design template. */
// Dot-matrix art + motion layer.
// Every illustration is ONE canvas; dot geometry lives in typed arrays (never in the DOM).
// Per-dot motion is drawn on that canvas only while something moves, then the loop sleeps.
(function(){
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const mq=q=>window.matchMedia?matchMedia(q):{matches:false};
  const motionQuery=mq('(prefers-reduced-motion: reduce)');
  const calm=()=>!!motionQuery.matches;
  const fine=()=>mq('(hover:hover) and (pointer:fine)').matches;
  const hash=i=>{const x=Math.sin(i*12.9898+78.233)*43758.5453;return x-Math.floor(x);};
  const outBack=p=>{const c=1.15,q=p-1;return 1+(c+1)*q*q*q+c*q*q;};
  const inQuad=p=>p*p;
  const hasIO=typeof IntersectionObserver==='function';

  // ---------- geometry (cached per size + dataset) ----------
  const dataCache=new Map();
  function compute(el,fn){
    // geometry in CSS pixels; the canvas backing store is scaled to the screen's pixel ratio
    const W=Math.max(1,Math.round(el.clientWidth)),H=Math.max(1,Math.round(el.clientHeight));
    const s=2*Math.round(Math.max(6,Math.min(20,+(el.dataset.step||8)*Math.max(1,Math.max(W,H)/900)))/2); // even step → dot centres on whole pixels
    const ghost=el.dataset.ghost;
    const key=JSON.stringify([W,H,s,el.dataset]);
    const hit=dataCache.get(key);
    if(hit){dataCache.delete(key);dataCache.set(key,hit);return hit;}
    const xs=[],ys=[],rs=[],cs=[],rowStart=[0];
    for(let y=s/2;y<H;y+=s){for(let x=s/2;x<W;x+=s){
      const result=fn(x/W,y/H,x,y,W,H);let v=result,color=0;
      if(typeof result==='object'&&result){v=result.v;color=result.red?1:0;}
      let radius=0;if(v>.05)radius=s*.46*clamp(v);else if(ghost){radius=Math.max(.9,s*.09);color=2;}
      if(radius){xs.push(x);ys.push(y);rs.push(radius);cs.push(color);}
    }rowStart.push(xs.length);}
    const n=xs.length,jit=new Float32Array(n);for(let i=0;i<n;i++)jit[i]=hash(i);
    const d={W,H,s,n,xs:Float32Array.from(xs),ys:Float32Array.from(ys),rs:Float32Array.from(rs),cs:Uint8Array.from(cs),rowStart:Int32Array.from(rowStart),jit};
    dataCache.set(key,d);
    if(dataCache.size>14)dataCache.delete(dataCache.keys().next().value);
    return d;
  }
  // normal palette + its black/white inversion (red accent is kept)
  function palettes(el){
    const fg=el.dataset.fg||'#0B0B0B',red=el.dataset.red||'#D71921',ghost=el.dataset.ghost||'';
    const light=/^#f/i.test(fg);
    return [[fg,red,ghost],light?['#0B0B0B',red,ghost?'#cfcfcb':'']:['#FFFFFF',red,ghost?'#26262a':'']];
  }

  // ---------- drawing ----------
  const arts=new Set();
  const art=new WeakMap();
  // boost from hero effects (scan beam + cursor lens); 0 when idle
  function boost(S,i){
    const f=S.fx;if(!f)return 0;const d=S.d;let g=0;
    if(f.bx!==null){const a=1-Math.abs(d.xs[i]-f.bx)/f.band;if(a>0)g+=a*a*(3-2*a)*.4;}
    if(f.px!==null){const dx=d.xs[i]-f.px,dy=d.ys[i]-f.py,q=1-(dx*dx+dy*dy)/(f.lr*f.lr);if(q>0)g+=q*q*1.05;}
    return g;
  }
  // Draw dots in rows [r0,r1) with x in [x0,x1). Returns true while any dot is still animating.
  function paint(S,t,x0,x1,r0,r1){
    const {d,ctx,anim}=S,max=d.s*.48,P=[null,null,null,null,null,null,null];
    const path=k=>P[k]||(P[k]=new Path2D());
    let busy=false;
    for(let r=r0;r<r1;r++){for(let i=d.rowStart[r],e=d.rowStart[r+1];i<e;i++){
      const x=d.xs[i];if(x<x0||x>=x1)continue;
      let k=1,pal=S.inv;
      if(anim){
        const p=(t-anim.delay[i])/anim.dur;
        if(anim.type==='reveal'){if(p<=0){busy=true;continue;}if(p<1){busy=true;k=outBack(p);}}
        else if(p<1){busy=true;if(p<=0)pal=anim.from;else if(p<.5){pal=anim.from;k=1-inQuad(p*2);}else{pal=anim.to;k=outBack(p*2-1);}}
      }
      const c=d.cs[i],y=d.ys[i];let rad;
      const g=S.fx?boost(S,i):0;
      if(c===2&&g>.03){rad=d.s*(.08+.17*Math.min(1,g))*k;if(rad>.25){const q=path(6);q.moveTo(x+rad,y);q.arc(x,y,rad,0,6.2832);}continue;}
      rad=Math.min(max,d.rs[i]*k*(1+g));if(rad<.25)continue;
      const q=path(pal*3+c);q.moveTo(x+rad,y);q.arc(x,y,rad,0,6.2832);
    }}
    for(let k=0;k<6;k++){const col=S.pals[k/3|0][k%3];if(P[k]&&col){ctx.fillStyle=col;ctx.fill(P[k]);}}
    if(P[6]){ctx.save();ctx.globalAlpha=.32;ctx.fillStyle=S.pals[S.inv][0];ctx.fill(P[6]);ctx.restore();}
    return busy;
  }
  function paintAll(S,t){S.ctx.clearRect(0,0,S.d.W,S.d.H);return paint(S,t,-1,1e9,0,S.d.rowStart.length-1);}
  function paintRect(S,x0,x1,y0,y1){
    const d=S.d,s=d.s;x0=Math.max(0,Math.floor(x0/s)*s);x1=Math.min(d.W,Math.ceil(x1/s)*s);
    const r0=Math.max(0,Math.floor(y0/s)),r1=Math.min(d.rowStart.length-1,Math.ceil(y1/s));
    if(x1<=x0||r1<=r0)return;
    S.ctx.clearRect(x0,r0*s,x1-x0,(r1-r0)*s);paint(S,0,x0,x1,r0,r1);
  }

  // ---------- one shared animation loop ----------
  let raf=0,lastFx=0;
  const loop=()=>{if(!raf)raf=requestAnimationFrame(frame);};
  function frame(now){
    raf=0;let again=false;const fxTick=now-lastFx>=31;if(fxTick)lastFx=now;
    for(const S of arts){
      if(!S.canvas.isConnected){drop(S);continue;}
      if(S.anim){
        if(paintAll(S,now-S.anim.t0))again=true;
        else S.anim=null;
        if(S.fx)again=true;
        continue;
      }
      if(S.fx&&S.fx.visible&&!document.hidden){again=true;if(fxTick)stepFx(S,now);}
    }
    if(again)loop();
  }
  function drop(S){arts.delete(S);fxObserver?.unobserve(S.canvas);}
  function start(S,type,opts={}){
    if(calm()){if(type==='flip')S.inv=opts.to;S.anim=null;paintAll(S,0);return;}
    const d=S.d,delay=new Float32Array(d.n);
    if(type==='reveal'){
      // dots pop one by one: a soft diagonal sweep broken up by per-dot jitter
      const span=Math.min(620,220+d.n*.06);
      for(let i=0;i<d.n;i++)delay[i]=((d.xs[i]/d.W)*.45+(d.ys[i]/d.H)*.55)*span+d.jit[i]*260;
      S.anim={type,t0:performance.now()+(opts.wait||0),dur:420,delay};
    }else{
      // black/white flip spreading from the pointer
      const ox=opts.x??d.W/2,oy=opts.y??d.H/2,far=Math.hypot(Math.max(ox,d.W-ox),Math.max(oy,d.H-oy))||1;
      for(let i=0;i<d.n;i++)delay[i]=Math.hypot(d.xs[i]-ox,d.ys[i]-oy)/far*330+d.jit[i]*70;
      const from=S.anim&&S.anim.type==='flip'?S.anim.to:S.inv;
      S.inv=opts.to;S.anim={type,t0:performance.now(),dur:300,delay,from,to:opts.to};
    }
    loop();
  }

  // ---------- hero effects: slow scan beam + cursor lens (repaint only the cells they touch) ----------
  const SWEEP=4600,REST=6200;
  function stepFx(S,now){
    const f=S.fx,d=S.d,cyc=SWEEP+REST,t=(now-f.t0)%cyc;
    const bx=t<SWEEP?-f.band+(d.W+f.band*2)*(t/SWEEP):null;
    const px=f.tx,py=f.ty;
    const ob=f.bx,ox=f.px,oy=f.py;
    if(bx===ob&&px===ox&&py===oy)return;
    f.bx=bx;f.px=px;f.py=py;
    const lr=f.lr*1.05;
    if(ob!==null||bx!==null){
      const a=[ob,bx].filter(v=>v!==null);paintRect(S,Math.min(...a)-f.band,Math.max(...a)+f.band,0,d.H);
    }
    if(ox!==null||px!==null){
      const xs=[ox,px].filter(v=>v!==null),ys=[oy,py].filter(v=>v!==null);
      paintRect(S,Math.min(...xs)-lr,Math.max(...xs)+lr,Math.min(...ys)-lr,Math.max(...ys)+lr);
    }
  }
  const fxObserver=hasIO?new IntersectionObserver(es=>{for(const e of es){const S=art.get(e.target);if(S&&S.fx){S.fx.visible=e.isIntersecting;if(S.fx.visible)loop();}}}):null;
  function attachFx(S,host){
    if(!fxObserver||calm())return;
    const d=S.d;S.fx={visible:true,t0:performance.now()-SWEEP*.1,band:Math.max(d.s*4,d.W*.08),lr:d.s*11,bx:null,px:null,py:null,tx:null,ty:null};
    fxObserver.observe(S.canvas);
    if(host&&fine()&&!host.__lens){
      host.__lens=true;
      const cur=()=>art.get(host.querySelector('[data-art] canvas'));
      host.addEventListener('pointermove',e=>{const T=cur();if(!T||!T.fx)return;const r=T.canvas.getBoundingClientRect();if(!r.width)return;T.fx.tx=(e.clientX-r.left)*T.d.W/r.width;T.fx.ty=(e.clientY-r.top)*T.d.H/r.height;loop();},{passive:true});
      host.addEventListener('pointerleave',()=>{const T=cur();if(T&&T.fx){T.fx.tx=T.fx.ty=null;loop();}});
    }
  }

  // ---------- card hover / selection: black-white inversion ----------
  // large reading features (.ft/.fx-g) keep their colours; only compact cards flip
  const CARD_SEL='.paper-card,.tp,.fav';
  let hovered=null;
  const wantInverted=card=>card===hovered||card.classList.contains('selected');

  // ---------- build one illustration ----------
  function field(el,fn){
    const d=compute(el,fn);
    const k=Math.min(2,Math.max(1,window.devicePixelRatio||1),2400/Math.max(d.W,d.H));
    const canvas=document.createElement('canvas');canvas.width=Math.round(d.W*k);canvas.height=Math.round(d.H*k);
    canvas.setAttribute('aria-hidden','true');canvas.dataset.inseArt='true';
    const ctx=canvas.getContext('2d');if(!ctx)return;
    ctx.setTransform(canvas.width/d.W,0,0,canvas.height/d.H,0,0);
    el.replaceChildren(canvas);
    const card=el.closest(CARD_SEL);
    const S={el,canvas,ctx,d,pals:palettes(el),inv:0,anim:null,fx:null,card,tile:el.closest('.tile')};
    if(card&&wantInverted(card)){S.inv=1;S.tile?.classList.add('is-inv');}
    art.set(canvas,S);arts.add(S);
    const host=el.closest('.hero-art,.ah');
    if(host)attachFx(S,host);
    const rising=el.closest('.rv');
    start(S,'reveal',{wait:rising?140+(parseFloat(rising.style.getPropertyValue('--rv-d'))||0):0});
  }

  function sync(card,x,y){
    const want=wantInverted(card)?1:0;
    card.classList.toggle('is-hot',want===1);
    for(const S of arts){
      if(S.card!==card)continue;
      S.tile?.classList.toggle('is-inv',!!want);
      const target=S.anim&&S.anim.type==='flip'?S.anim.to:S.inv;
      if(target===want)continue;
      if(S.anim&&S.anim.type==='reveal'){S.inv=want;continue;}
      let ox,oy;if(x!=null){const r=S.canvas.getBoundingClientRect();if(r.width){ox=(x-r.left)*S.d.W/r.width;oy=(y-r.top)*S.d.H/r.height;}}
      start(S,'flip',{to:want,x:ox,y:oy});
    }
  }
  document.addEventListener('pointerover',e=>{
    if(e.pointerType!=='mouse')return;const card=e.target.closest?.(CARD_SEL)||null;
    if(card===hovered)return;const prev=hovered;hovered=card;
    if(prev)sync(prev,e.clientX,e.clientY);if(card)sync(card,e.clientX,e.clientY);
  },{passive:true});
  document.addEventListener('pointerout',e=>{
    if(e.pointerType!=='mouse'||!hovered)return;if(e.relatedTarget&&hovered.contains(e.relatedTarget))return;
    const prev=hovered;hovered=null;sync(prev,e.clientX,e.clientY);
  },{passive:true});
  document.addEventListener('focusin',e=>{const card=e.target.closest?.(CARD_SEL);if(card&&e.target.matches(':focus-visible')){const prev=hovered;hovered=card;if(prev&&prev!==card)sync(prev);sync(card);}});
  document.addEventListener('focusout',e=>{if(hovered&&!hovered.contains(e.relatedTarget)&&e.target.closest?.(CARD_SEL)===hovered){const p=hovered;hovered=null;sync(p);}});
  // compare selection is toggled by the app; resync after any interaction
  const resyncAll=()=>requestAnimationFrame(()=>{const seen=new Set();for(const S of arts)if(S.card&&!seen.has(S.card)){seen.add(S.card);sync(S.card);}});
  document.addEventListener('click',resyncAll);document.addEventListener('change',resyncAll);
  // ---------- stacked iso slabs ----------
  function slabs(u,v,x,y,W,H,el){
    const n=+(el.dataset.n||4), cx=W*.5, a=W*(+(el.dataset.a||.40)), b=a*.5, gap=+(el.dataset.gap||.13)*H, t=H*.035;
    const top0=H*.5-(n-1)*gap/2;
    for(let i=0;i<n;i++){
      const cy=top0+i*gap - (el.dataset.lift&&i===0? H*.05:0);
      const dx=x-cx, dy=y-cy;
      const d=Math.abs(dx)/a+Math.abs(dy)/b;
      if(d<=1){
        // local lattice coords
        const p=(dx/a+dy/b), q=(-dx/a+dy/b);
        const N=+(el.dataset.lat||7);
        const atom=Math.pow(Math.max(0,Math.cos(Math.PI*2*p*N)*Math.cos(Math.PI*2*q*N)),3);
        const grad=.35+.35*(1-(dy/b+1)/2)+.15*(dx/a);
        return {v:clamp(.16+grad*.35+atom*.55)*(i===0?1:.82)};
      }
      // side faces (below lower edges)
      const yl=cy+b*(1-Math.abs(dx)/a);
      if(Math.abs(dx)<=a && y>yl && y<=yl+t){
        const front=dx<0?.92:.7;
        if(i===0 && dx>a*.45 && dx<a*.82 && el.dataset.accent!=='0') return {v:1,red:true};
        return {v:front};
      }
    }
    return 0;
  }

  // ---------- halftone sphere with orbit ----------
  function sphere(u,v,x,y,W,H,el){
    const cx=W/2,cy=H/2,R=Math.min(W,H)*(+(el.dataset.r||.24));
    const dx=x-cx,dy=y-cy,d=Math.hypot(dx,dy);
    // orbits
    const orb=(ang,rx,ry)=>{const c=Math.cos(ang),s=Math.sin(ang);const X=(dx*c+dy*s)/rx,Y=(-dx*s+dy*c)/ry;return Math.abs(Math.hypot(X,Y)-1)}
    const o1=orb(-.45,R*1.9,R*.62), o2=orb(.9,R*1.75,R*.5);
    const rx=cx+R*1.55, ry=cy-R*.95;
    if(Math.hypot(x-rx,y-ry)<R*.13) return {v:1,red:true};
    if(d<R){
      const nz=Math.sqrt(1-(d/R)**2), lx=-.5,ly=-.6,lz=.62;
      const L=clamp((dx/R*lx+dy/R*ly+nz*lz));
      // equatorial flake (InSe layer) inside sphere
      const fl=Math.abs(dx)/(R*.62)+Math.abs(dy-R*.05)/(R*.3);
      if(fl<1) return {v:.95};
      if(fl<1.18) return 0;
      return {v:.12+L*.75};
    }
    if(o1<.025||o2<.025) return {v:.42};
    return 0;
  }

  // ---------- hexagonal flake growth ----------
  function hexflake(u,v,x,y,W,H,el){
    const cx=W/2,cy=H/2,R=Math.min(W,H)*(+(el.dataset.r||.34));
    const hex=(dx,dy,r)=>{dx=Math.abs(dx);dy=Math.abs(dy);return Math.max(dx*0.866+dy*0.5,dy)/r};
    const h=hex(x-cx,y-cy,R);
    if(h<1){
      const rings=.5+.5*Math.cos(h*Math.PI*7);
      return {v:clamp(.95-h*.65+rings*.12)};
    }
    // satellite nuclei
    const sats=[[.18,.22,.07],[.83,.74,.05],[.8,.2,.035],[.2,.8,.04]];
    for(const [sx,sy,sr] of sats){const hh=hex(x-sx*W,y-sy*H,sr*W);if(hh<1)return {v:.85-hh*.4,red:sr===.035}}
    // precursor flow lines
    const flow=.5+.5*Math.sin(u*40+Math.sin(v*6)*2);
    if(flow>.96 && v<.12) return {v:.25};
    return 0;
  }

  // ---------- side-view layered structure (Se-In-In-Se) ----------
  function layers(u,v,x,y,W,H,el){
    const s=+(el.dataset.step||9);
    const row=Math.round((y-s/2)/s), col=Math.round((x-s/2)/s);
    const ql=6; // rows per period: 4 atom rows + 2 gap
    const k=row%ql, layer=Math.floor(row/ql);
    const mx=Math.min(u,1-u)*7; const edge=clamp(mx);
    if(k>=4) return 0;
    const isSe=(k===0||k===3);
    const shift=(layer%3)*1; // ABC stacking offset
    const on=((col+shift+(k===1||k===2?1:0))%2===0);
    if(!on) return isSe?0:0;
    let val=isSe?.95:.5;
    if(layer===2 && k===1 && col===Math.floor(W/s*.62)) return {v:1,red:true};
    return {v:val*edge};
  }

  // ---------- lattice with defects ----------
  function lattice(u,v,x,y,W,H,el){
    const s=+(el.dataset.step||9), g=+(el.dataset.cell||4);
    const col=Math.round((x-s/2)/s), row=Math.round((y-s/2)/s);
    const cols=Math.floor(W/s), rows=Math.floor(H/s);
    const cc=Math.floor(cols/2), rc=Math.floor(rows/2);
    const R=Math.min(cols,rows)*.42;
    const dd=Math.hypot(col-cc,row-rc);
    if(dd>R) return 0;
    const onNode=(col%g===0&&row%g===0);
    const onBond=(col%g===0||row%g===0);
    const vx=cc-cc%g+g, vy=rc-rc%g;
    if(col===vx&&row===vy) return 0; // vacancy
    if(Math.hypot(col-vx,row-vy)<1.5 && !onNode) return 0;
    if(col===vx-g+2&&row===vy+2) return {v:1,red:true}; // interstitial
    if(onNode) return {v:.95};
    if(onBond) return {v:.22};
    return 0;
  }

  // ---------- noise / spectrum strip (for archive & misc) ----------
  function spectrum(u,v,x,y,W,H,el){
    const peaks=[[.18,.55],[.42,.9],[.53,.6],[.71,.75]];
    let h=.05;for(const [p,a] of peaks)h+=a*Math.exp(-((u-p)**2)/.0009);
    h=clamp(h);
    const yy=1-v;
    if(yy<h) return {v:.35+.6*(yy/h), red:Math.abs(u-.42)<.012};
    return 0;
  }

  const MAP={slabs,sphere,hexflake,layers,lattice,spectrum};
  const waiting=new Set(),jobs=new Set();let scheduled=false;
  function draw(el){
    if(!el.isConnected||el.clientWidth<1||el.clientHeight<1||el.firstElementChild)return;
    const fn=MAP[el.dataset.art];if(!fn)return;
    field(el,(u,v,x,y,W,H)=>fn(u,v,x,y,W,H,el));
  }
  function runJobs(){
    scheduled=false;const el=jobs.values().next().value;
    if(!el)return;jobs.delete(el);draw(el);if(jobs.size)schedule();
  }
  function schedule(){
    if(scheduled)return;scheduled=true;
    if(window.requestIdleCallback)requestIdleCallback(runJobs,{timeout:300});
    else setTimeout(runJobs,32);
  }
  const visibleObserver=hasIO?new IntersectionObserver(entries=>{
    for(const entry of entries){if(entry.isIntersecting){visibleObserver.unobserve(entry.target);waiting.delete(entry.target);jobs.add(entry.target);schedule();}}
  },{rootMargin:'0px 0px -8% 0px',threshold:.12}):null;
  function render(root=document){
    for(const el of waiting){if(!el.isConnected){visibleObserver?.unobserve(el);waiting.delete(el);}}
    for(const el of jobs){if(!el.isConnected)jobs.delete(el);}
    const nodes=[];if(root.matches?.('[data-art]'))nodes.push(root);nodes.push(...root.querySelectorAll('[data-art]'));
    for(const el of nodes){
      if(!MAP[el.dataset.art]||el.firstElementChild)continue;
      const rect=el.getBoundingClientRect();
      if(rect.width<1||rect.height<1)continue;
      if(!visibleObserver||(rect.bottom>=0&&rect.top<=innerHeight))draw(el);
      else if(!waiting.has(el)){waiting.add(el);visibleObserver.observe(el);}
    }
    decorate(root);
  }

  // ---------- Doto numbers: dot-matrix "ticker" settle, once, when they scroll into view ----------
  const tickObserver=hasIO?new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){tickObserver.unobserve(e.target);ticker(e.target);}},{threshold:.4}):null;
  function ticker(el){
    if(calm()||!el.isConnected)return;
    const nodes=[];const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;
    while((n=w.nextNode()))if(/\d/.test(n.nodeValue))nodes.push({n,final:n.nodeValue});
    if(!nodes.length)return;const t0=performance.now();let last=0;
    const tick=now=>{
      if(now-last<45){requestAnimationFrame(tick);return;}last=now;let live=false;
      nodes.forEach((it,k)=>{if(!it.n.isConnected)return;let out='';
        for(let j=0;j<it.final.length;j++){const ch=it.final[j];
          if(/\d/.test(ch)&&now-t0<140+(k*3+j)*55){out+=String(Math.floor(Math.random()*10));live=true;}else out+=ch;}
        it.n.nodeValue=out;});
      if(live)requestAnimationFrame(tick);else for(const it of nodes)if(it.n.isConnected)it.n.nodeValue=it.final;
    };
    requestAnimationFrame(tick);
  }
  // ---------- blocks rise in as they enter (opacity/transform only, once) ----------
  const REVEAL_SEL='.sechead,.issue-brief .brief,.feat>.ft,.reading-preview .feat>*,.view-reading .fx,.paper-card,.fav,.topics>.tp,.rows>.row,.timeline>.tl,.sblk';
  const riseObserver=hasIO?new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){const el=e.target;riseObserver.unobserve(el);el.classList.add('in');setTimeout(()=>el.classList.remove('rv','in'),1100);}},{rootMargin:'0px 0px -6% 0px'}):null;
  function decorate(root){
    if(!root.querySelectorAll||calm())return;
    if(tickObserver)for(const el of root.querySelectorAll('.dot:not([data-tk])')){
      if(el.id||el.closest('.hdr,.menu-overlay,#compareTray,svg,.dock'))continue;
      const t=el.textContent.trim();if(!/\d/.test(t)||t.length>14)continue;
      el.dataset.tk='';tickObserver.observe(el);
    }
    if(riseObserver){
      for(const el of root.querySelectorAll(REVEAL_SEL)){
        if(el.classList.contains('rv')||el.closest('dialog,.dark'))continue;
        if(el.parentElement?.closest('.rv'))continue;
        const r=el.getBoundingClientRect();if(!r.height||r.top<innerHeight*.94)continue;
        // stagger by position within its row of siblings
        const idx=[...el.parentElement.children].indexOf(el);
        el.classList.add('rv');el.style.setProperty('--rv-d',(idx%4)*80+'ms');riseObserver.observe(el);
      }}
  }

  // ---------- page-wide sparse dot grid (one fixed canvas, ~200 dots, cursor halo) ----------
  function grid(){
    if(document.querySelector('canvas.bg-grid'))return;
    const c=document.createElement('canvas');c.className='bg-grid';c.setAttribute('aria-hidden','true');
    const ctx=c.getContext('2d');if(!ctx)return;document.body.prepend(c);
    let W=0,H=0,dpr=1,gap=112,pts=null,t0=performance.now(),px=-1e4,py=-1e4,raf2=0,born=calm();
    function layout(){dpr=Math.min(2,devicePixelRatio||1);W=document.documentElement.clientWidth||innerWidth;H=innerHeight;gap=W<640?72:112;c.width=Math.round(W*dpr);c.height=Math.round(H*dpr);
      const a=[];for(let y=gap*.28;y<H+gap;y+=gap)for(let x=gap*.28;x<W+gap;x+=gap)a.push(x,y);pts=Float32Array.from(a);}
    function draw(now){
      raf2=0;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
      const base=new Path2D(),hot=new Path2D();let busy=false;const t=now-t0;
      for(let i=0;i<pts.length;i+=2){const x=pts[i],y=pts[i+1];
        let k=1;if(!born){const p=(t-((x+y)/(W+H))*700-hash(i)*240)/380;if(p<=0){busy=true;continue;}if(p<1){busy=true;k=outBack(p);}}
        const dx=x-px,dy=y-py,q=1-(dx*dx+dy*dy)/(170*170);
        if(q>0){const r=(1.1+2.1*q*q)*k;hot.moveTo(x+r,y);hot.arc(x,y,r,0,6.2832);}
        else{const r=1.1*k;base.moveTo(x+r,y);base.arc(x,y,r,0,6.2832);}}
      ctx.fillStyle='#c4c4c4';ctx.fill(base);ctx.fillStyle='#7d7d7d';ctx.fill(hot);
      if(busy)raf2=requestAnimationFrame(draw);else born=true;
    }
    const kick=()=>{if(!raf2)raf2=requestAnimationFrame(draw);};
    layout();kick();
    let rt=0;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{layout();kick();},150);},{passive:true});
    if(fine()&&!calm())addEventListener('pointermove',e=>{px=e.clientX;py=e.clientY;kick();},{passive:true});
  }
  // ---------- header wordmark as real dots (per-dot pop-in + hover ripple) ----------
  function wordmark(){
    const host=document.querySelector('.hdr .logo');if(!host||host.querySelector('.dm'))return;
    const G={I:['11111','00100','00100','00100','00100','00100','11111'],N:['10001','11001','11001','10101','10011','10011','10001'],S:['01111','10000','10000','01110','00001','00001','11110'],E:['11111','10000','10000','11110','10000','10000','11111']};
    let dots='';[...'INSE'].forEach((ch,i)=>G[ch].forEach((row,y)=>[...row].forEach((on,x)=>{if(on==='1')dots+=`<circle cx="${i*6+x+.5}" cy="${y+.5}" r=".36" style="--c:${i*6+x};--r:${y}"/>`;})));
    host.insertAdjacentHTML('afterbegin',`<svg class="dm" viewBox="0 0 23 7" fill="currentColor" aria-hidden="true">${dots}</svg>`);
    host.classList.add('has-dm');
    const svg=host.querySelector('.dm');
    host.addEventListener('pointerenter',()=>{svg.classList.remove('ripple');void svg.getBoundingClientRect();svg.classList.add('ripple');});
  }
  function boot(){render();grid();wordmark();}
  window.InSeArt=Object.freeze({render,types:Object.freeze(Object.keys(MAP))});window.renderArt=render;
  if(document.readyState!=='loading')boot();else document.addEventListener('DOMContentLoaded',boot,{once:true});
})();

'use strict';
(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icons = {
    grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    book:'<path d="M12 5.5C9 3.5 5.5 3.5 3 4.5v15c2.5-1 6-1 9 1 3-2 6.5-2 9-1v-15c-2.5-1-6-1-9 1Z"/><path d="M12 5.5v15"/>',
    spark:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/><path d="m20 2 .7 1.3L22 4l-1.3.7L20 6l-.7-1.3L18 4l1.3-.7L20 2Z"/>',
    bookmark:'<path d="M6 3h12v18l-6-4-6 4V3Z"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.1"/>',
    arrow:'<path d="M4 12h15M14 7l5 5-5 5"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    close:'<path d="m5 5 14 14M5 19 19 5"/>',
    external:'<path d="M14 3h7v7m0-7L10 14"/><path d="M10 3H3v18h18v-7"/>',
    orbit:'<circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-35 12 12)"/><ellipse cx="12" cy="12" rx="4" ry="10" transform="rotate(-35 12 12)"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    layers:'<path d="m12 3 10 5-10 5L2 8l10-5Z"/><path d="m2 12 10 5 10-5M2 16l10 5 10-5"/>',
    compare:'<path d="M5 3v18M19 3v18M3 7h4m10 10h4M10 8h4M10 12h4M10 16h4"/>'
  };
  const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.info}</svg>`;
  const hydrateIcons = (root = document) => $$('[data-icon]',root).forEach(el => {el.innerHTML = icon(el.dataset.icon);});
  const safeUrl = raw => {try{const u = new URL(raw);return ['https:','http:'].includes(u.protocol) ? u.href : '#';}catch{return '#';}};
  const link = (url, label, cls = '') => `<a class="${cls}" href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('external')}</a>`;
  const asArray = value => Array.isArray(value) ? value : value ? [value] : [];
  const textValue = value => typeof value === 'string' ? value : Array.isArray(value) ? value.map(textValue).join('；') : value == null ? '未核实' : typeof value === 'object' ? Object.values(value).map(textValue).join(' · ') : String(value);
  const unique = values => [...new Set(values.filter(Boolean))];
  const dateText = date => date ? String(date).slice(0,10).replace(/-/g,'.') : '日期待核实';
  const dateISO = date => String(date || '').slice(0,10);
  const views = {overview:['动态总览','InSe 薄片生长研究动态','从生长条件到物理机制，为下一次实验积累证据。'],library:['论文库','论文库','按问题找论文，沿着证据读懂 InSe。'],reading:['值得精读','值得精读','每期 1—2 篇，把有限的阅读时间留给关键问题。'],favorites:['我的收藏','我的收藏','把有启发的论文，放进自己的研究阅读清单。'],archive:['更新档案','更新档案','每一次核查都有记录，没有新进展也如实保留。'],about:['追踪说明','追踪说明','知道一条结论从哪里来，也知道它能走多远。']};
  const params = new URLSearchParams(location.search);
  const state = {view:views[params.get('view')] ? params.get('view') : 'overview',data:null,favorites:new Set(),compare:new Set(),cloud:false,authRequired:false,filters:{q:params.get('q')||'',topic:params.get('topic')||'',method:params.get('method')||'',material:params.get('material')||'',type:params.get('type')||'',period:params.get('period')||'',from:params.get('from')||'',to:params.get('to')||'',sort:params.get('sort')||'newest'}};
  let toastTimer, searchTimer, preferencesLoading=true, pendingOps={};
  try{const saved=JSON.parse(localStorage.getItem('inse-favorites-ops')||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved))pendingOps=saved;}catch{}
  hydrateIcons();
  const toast = message => {$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3500);};
  const storeLocal = () => {try{localStorage.setItem('inse-favorites',JSON.stringify([...state.favorites]));}catch{}};
  const readLocal = () => {try{return JSON.parse(localStorage.getItem('inse-favorites')||'[]');}catch{return [];}};
  const getIssue = () => state.data?.issues?.[0];
  const paperById = id => state.data?.papers?.find(p=>p.id===id);
  const displayTitle = p => p.titleZh || p.title || '未命名论文';
  const sourceType = p => p.publicationType === 'preprint' ? '预印本' : '同行评议';
  const isSpace = p => asArray(p.topics).some(topic =>
    topic === '空间微重力' || topic === '空间与地面对照');
  const paperBadge = p => `<span class="badge ${p.publicationType==='preprint'?'preprint':''}">${p.publicationType==='preprint'?'预印本 · 未经同行评议':'同行评议论文'}</span>${isSpace(p)?'<span class="badge space">空间 / 地面对照</span>':''}`;
  const sourceLinks = p => {const sources=asArray(p.sources).map(s=>typeof s==='string'?{label:'原始来源',url:s}:s).filter(s=>s?.url);if(p.preprintUrl&&!sources.some(s=>s.url===p.preprintUrl))sources.push({label:'早期预印本（同一研究，未重复计数）',url:p.preprintUrl});return sources;};
  const metricItems = p => asArray(p.metrics).map(m=>typeof m==='string'?{label:'论文报告',value:m,conditions:'测试条件见原文'}:m);
  const refreshURL = () => {const p=new URLSearchParams();if(state.view!=='overview')p.set('view',state.view);for(const [k,v]of Object.entries(state.filters))if(v&&!(k==='sort'&&v==='newest'))p.set(k,v);history.replaceState(null,'',location.pathname+(p.size?'?'+p:''));};
  const closeMobile = () => {$('#sidebar').classList.remove('open');$('#sidebar').setAttribute('aria-hidden','true');$('#mobileShade').classList.remove('active');$('#menuToggle').setAttribute('aria-expanded','false');document.body.classList.remove('menu-open');};
  const navigate = view => {if(!views[view])return;state.view=view;closeMobile();render();refreshURL();window.scrollTo({top:0,behavior:'instant'});};
  function updateCounts(){if(!state.data)return;$('#navCount').textContent=num(state.data.papers.length);$('#favoriteCount').textContent=state.favorites.size;$('#favoriteCount').hidden=!state.favorites.size;$$('[data-count="favorites"]').forEach(el=>el.textContent=num(state.favorites.size));$('#syncStatus').textContent='收藏保存在本设备';$('#updatedAt').textContent='资料截至 '+dateText(state.data.meta.updatedAt);}
  function updateNavigation(){document.body.dataset.view=state.view;$('#siteHeader').classList.toggle('dark',['overview','reading','about'].includes(state.view));$$('.nav-button').forEach(b=>{const on=b.dataset.view===state.view;b.classList.toggle('on',on);b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});const issue=getIssue();$('#menuIssue').innerHTML=`<span class="mono">LATEST ISSUE / ${issueOrdinal()}</span><div class="box"><span class="chip dkc">${issue?.status==='no-major-progress'?'本期无重大进展':'本期研究动态'}</span><h3 class="display h3">${esc(issue?.title||'研究核查记录')}</h3><p class="small">${dateText(issue?.start)} — ${dateText(issue?.end)}</p><button class="btn inv sm" data-view="archive">查看本期核查 ${icon('arrow')}</button></div><p class="small">自动更新尚未连接 · 每次核查保留来源与局限</p>`;}
  function latestRecommended(){const issue=getIssue();const ids=asArray(issue?.recommended);return ids.map(paperById).filter(Boolean).slice(0,2);}
  function dotWordmark(text){const glyphs={I:['11111','00100','00100','00100','00100','00100','11111'],N:['10001','11001','11001','10101','10011','10011','10001'],S:['01111','10000','10000','01110','00001','00001','11110'],E:['11111','10000','10000','11110','10000','10000','11111'],R:['11110','10001','10001','11110','10100','10010','10001'],A:['01110','10001','10001','11111','10001','10001','10001'],C:['01111','10000','10000','10000','10000','10000','01111'],H:['10001','10001','10001','11111','10001','10001','10001'],'(':['00010','00100','01000','01000','01000','00100','00010'],')':['01000','00100','00010','00010','00010','00100','01000']};let dots='';[...text.toUpperCase()].forEach((c,i)=>(glyphs[c]||[]).forEach((row,y)=>[...row].forEach((on,x)=>{if(on==='1')dots+=`<circle cx="${i*6+x+.5}" cy="${y+.5}" r=".31"/>`;})));return `<svg class="dot-wordmark" viewBox="0 0 ${text.length*6-1} 7" fill="currentColor" aria-hidden="true">${dots}</svg>`;}
  function topicArt(kind){const common='viewBox="0 0 260 230" fill="none" aria-hidden="true"';if(kind==='growth')return `<svg ${common}><rect x="26" y="69" width="208" height="82" rx="40" fill="#dedede"/><rect x="40" y="82" width="180" height="56" rx="28" stroke="#aaa"/><path d="M15 110h57m116 0h57M76 69v82m109-82v82" stroke="#999"/><path d="m102 122 27-40 29 40Z" fill="#bbb" stroke="#777"/><path d="m108 122 21-30 21 30" stroke="#eee"/><circle cx="129" cy="83" r="3" fill="#d71920"/><path d="M60 48h140M60 172h140" stroke="#ccc" stroke-dasharray="2 6"/></svg>`;if(kind==='structure')return `<svg ${common}><g stroke="#aaa"><path d="m42 147 85-43 90 43-85 44Z" fill="#ddd"/><path d="m42 124 85-43 90 43-85 44Z" fill="#e7e7e7"/><path d="m42 101 85-43 90 43-85 44Z" fill="#eee"/></g><g fill="#999"><circle cx="85" cy="80" r="4"/><circle cx="128" cy="102" r="4"/><circle cx="173" cy="122" r="4"/><circle cx="85" cy="124" r="4"/><circle cx="174" cy="79" r="4"/></g><path d="M235 71v95m-5-90 5-5 5 5m-10 85 5 5 5-5" stroke="#bbb"/><circle cx="128" cy="58" r="3" fill="#d71920"/></svg>`;if(kind==='defects'){let grid='';for(let y=0;y<5;y++)for(let x=0;x<5;x++){if(x===2&&y===2)continue;grid+=`<circle cx="${54+x*38}" cy="${42+y*37}" r="${(x+y)%2?7:10}" fill="${(x+y)%2?'#bbb':'#d5d5d5'}"/>`;if(x<4&&!(x===1&&y===2)&&!(x===2&&y===2))grid+=`<path d="M${64+x*38} ${42+y*37}h18" stroke="#aaa"/>`;if(y<4&&!(x===2&&y===1))grid+=`<path d="M${54+x*38} ${52+y*37}v17" stroke="#aaa"/>`;}return `<svg ${common}>${grid}<circle cx="130" cy="116" r="11" stroke="#d71920" stroke-dasharray="2 3"/><path d="m152 101 30-22" stroke="#d71920"/></svg>`;}return `<svg ${common}><ellipse cx="130" cy="115" rx="107" ry="48" transform="rotate(-30 130 115)" stroke="#bbb"/><ellipse cx="130" cy="115" rx="48" ry="92" transform="rotate(-30 130 115)" stroke="#ccc"/><circle cx="130" cy="115" r="56" fill="#ddd"/><path d="M77 111h106M84 88h92M86 142h88M130 59c-30 29-30 81 0 112m0-112c30 29 30 81 0 112" stroke="#bbb"/><circle cx="214" cy="66" r="5" fill="#d71920"/><path d="m99 112 30-17 32 17-32 18Z" fill="#aaa"/><path d="m99 120 30 18 32-18" stroke="#888"/></svg>`;}
  function topicCollection(){const groups=[['hexflake','气相生长','气相生长','温度、前驱体与相选择','GROWTH'],['layers','晶体结构','晶体结构','层间堆垛与物性','STRUCTURE'],['lattice','缺陷与表征','缺陷','光谱与原子像中的证据','DEFECTS'],['sphere','空间与地面','空间微重力','辨别微重力的作用','SPACE']];return `<section class="sec topic-collection"><div class="sechead"><div><p class="mono g">( FOUR WAYS TO DISCOVER )</p><h2 class="display h2">${titleDot('从问题出发')}</h2></div><p class="small">四条研究线索，连接生长过程与物理机制。</p></div><div class="topics">${groups.map(([art,title,topic,copy,en],i)=>`<button class="tp tile" data-category="${topic}" data-invert-art aria-label="查看${title}论文"><span class="top"><span class="mono">0${i+1} / ${en}</span>${icon('arrow')}</span>${artBox(art)}<span class="foot"><span><h3 class="h4">${title}</h3><span class="small">${copy}</span></span><span class="dot">${num(state.data.papers.filter(p=>asArray(p.topics).includes(topic)).length)}</span></span></button>`).join('')}</div></section>`;}
  function lattice(){return `<svg class="lattice" viewBox="0 0 240 240" fill="none" aria-hidden="true"><g stroke="#88a788" stroke-width="1"><path d="m32 105 78-45 78 45-78 45-78-45Zm0 34 78-45 78 45-78 45-78-45Zm0 34 78-45 78 45-78 45-78-45Z"/><path d="M32 105v68m78-113v68m78-23v68M110 150v68"/><path d="m71 82 78 45m-78-11 78 45m-78-11 78 45M71 127l78-45m-78 79 78-45m-78 79 78-45"/></g><g fill="#f4f8ef" stroke="#7d9b77"><circle cx="32" cy="105" r="8"/><circle cx="110" cy="60" r="8"/><circle cx="188" cy="105" r="8"/><circle cx="110" cy="150" r="8"/><circle cx="71" cy="82" r="6"/><circle cx="149" cy="82" r="6"/><circle cx="71" cy="127" r="6"/><circle cx="149" cy="127" r="6"/><circle cx="32" cy="173" r="8"/><circle cx="188" cy="173" r="8"/><circle cx="110" cy="218" r="8"/></g><g fill="#9ab99a" stroke="#7e9d7e"><circle cx="32" cy="139" r="7"/><circle cx="110" cy="94" r="7"/><circle cx="188" cy="139" r="7"/><circle cx="110" cy="184" r="7"/><circle cx="71" cy="116" r="5"/><circle cx="149" cy="116" r="5"/><circle cx="71" cy="161" r="5"/><circle cx="149" cy="161" r="5"/></g><g stroke="#9caf99" stroke-dasharray="3 5"><path d="M215 79v117M208 84l7-5 7 5M208 190l7 6 7-6"/></g><text x="211" y="64" fill="#8d9f85" font-size="10" font-family="Georgia">c</text></svg>`;}
  function overview(){const issue=getIssue()||{},years=state.data.papers.map(p=>Number(String(p.date).slice(0,4))).filter(Boolean);return `<div class="view-overview"><section class="hero dark"><div class="hero-in"><div class="hero-l"><div class="mono hero-kicker"><span>RESEARCH LOG</span><span>INSE GROWTH OBSERVATORY</span><span>ISSUE ${issueOrdinal()}</span></div><h1 class="display">从一层晶体，<br>${titleDot('读懂生长的物理')}</h1><p class="lead">追踪 InSe 薄片的气相生长、结构与缺陷，以及空间微重力与地面制造的证据。从原始文献出发，保留证据边界。</p><div class="button-row"><button class="btn inv" data-view="library">进入论文库 ${icon('arrow')}</button><button class="btn out dk" data-view="reading">本期精读</button></div></div></div><div class="hero-art">${artBox('slabs',true)}</div><div class="callout callout-one">γ-InSe · R3m <b>结构示意</b></div><div class="callout callout-two">VAN DER WAALS <b>未按比例绘制</b></div><div class="callout callout-three">Se–In–In–Se <b>QUADRUPLE LAYER</b></div><div class="stats"><div class="stat"><p class="mono">已核查论文</p><div class="dot">${num(state.data.papers.length)}</div></div><div class="stat"><p class="mono">本期精读</p><div class="dot">${num(latestRecommended().length)}</div></div><div class="stat"><p class="mono">覆盖年份</p><div class="dot">${Math.min(...years)}<sub>→ ${Math.max(...years)}</sub></div></div><div class="stat"><p class="mono">资料截至</p><div class="dot">${dateText(state.data.meta.updatedAt).slice(5)}</div></div></div><span class="hero-art-note mono">艺术示意 · 非实验图像</span></section><section class="sec issue-brief"><div class="brief"><div class="issue-no"><p class="mono g">RESEARCH BRIEF / 本期</p><div class="dot">${issueOrdinal()}</div><p class="mono g">${dateText(issue.start)} — ${dateText(issue.end)}</p></div><div class="brief-r"><div class="status"><span class="chip">${evidenceBadge('editor',issue.status==='no-major-progress'?'本期无重大进展':'本期研究动态')}</span><span class="mono g3">最近核查 ${dateText(issue.checkedAt)}</span></div><h2 class="display h2" id="issueBriefTitle">${esc(issue.title||'研究核查记录')}</h2><p class="lead">${esc(issue.summary||'详情见核查记录。')}</p><div class="kv"><div><p class="mono g">本周新增</p><p class="dot">${num(asArray(issue.newPaperIds).length)}</p></div><div><p class="mono g">资料库收录</p><p class="dot">${num(state.data.papers.length)}</p></div><div><p class="mono g">推荐精读</p><p class="dot">${num(latestRecommended().length)}</p></div></div><div class="button-row"><button class="btn pri" data-view="archive">查看本期核查 ${icon('arrow')}</button><button class="btn out" data-view="archive">检索范围与局限</button></div></div></div></section>${topicCollection()}${readingPreview()}<section class="sec research-feed"><div class="sechead"><div><p class="mono g">( THE RESEARCH FEED )</p><h2 class="display h2">${titleDot('研究文献')}</h2></div><div class="tags">${['','气相生长','缺陷','空间微重力'].map(t=>`<button class="chip${state.filters.topic===t?' on':''}" data-topic="${t}">${t||'全部'}</button>`).join('')}</div></div><div class="rows" id="overviewFeed">${rowList(filteredPapers().slice(0,5))}</div><div class="feed-more"><button class="btn out" data-view="library">查看全部 ${state.data.papers.length} 篇论文 ${icon('arrow')}</button></div></section>${researchBand()}</div>`;}
  function readingCard(p,i,full=false){
    const dark = isSpace(p);
    const metric = metricItems(p)[0];
    const topicLabel = dark ? 'SPACE' : asArray(p.topics).includes('气相生长') ? 'GROWTH' : 'CHARACTERIZATION';
    if(full)return `<section class="fx${i%2?' mirrored':''}"><div class="fx-g"><div class="tile fx-art${dark?' blk':''}">${artBox(artType(p),dark)}<div class="lab"><span class="mono">${num(i+1)} / ${topicLabel}</span><span class="chip m${dark?' dkc':''}">${esc(p.journal)} · ${dateText(p.date)}</span></div><span class="num dot">${num(i+1)}</span><span class="art-caption">艺术示意 · 非实验图像</span></div><div class="fx-body"><div class="tags">${chipList(p.topics)}</div><h2>${esc(displayTitle(p))}</h2><p class="en" lang="en">${esc(p.title)}</p><div class="why">${evidenceBadge('editor','为什么读')}<p>${esc(p.readingReason||'结合实验设计与证据边界阅读。')}</p></div><div class="route"><p class="mono g">阅读路线</p>${asArray(p.readingGuide).map((step,j)=>`<div class="step"><span class="n dot">${j+1}</span><p class="small">${esc(textValue(step))}</p></div>`).join('')}</div><div class="mrow">${metricItems(p).slice(0,3).map(m=>metricMarkup(p,m,'reading-metric')).join('')}</div><div class="button-row"><button class="btn pri" data-paper="${esc(p.id)}">打开阅读卡片 ${icon('arrow')}</button>${link(p.url||'https://doi.org/'+p.doi,'原文','btn out')}</div></div></div></section>`;return `<article class="ft tile${dark?' blk':''}">${artBox(artType(p),dark)}<div class="content"><div class="feature-top"><span class="mono">${num(i+1)} / ${topicLabel} · ${esc(p.journal)}</span><span class="chip m${dark?' dkc':''}">${dateText(p.date)}</span></div></div><div class="content"><span class="chip m${dark?' dkc':''}">${esc(shortMethod(p))}</span><h3><button class="paper-title-button" data-paper="${esc(p.id)}">${esc(displayTitle(p))}</button></h3><p class="small">${esc(p.readingReason||'沿着实验问题阅读原始证据。')}</p>${metric?metricMarkup(p,metric,'feature-metric'):''}<button class="btn ${dark?'inv':'pri'} sm" data-paper="${esc(p.id)}">阅读研究卡片 ${icon('arrow')}</button></div></article>`;}
  function readingPreview(){const papers=latestRecommended().sort((a,b)=>Number(isSpace(b))-Number(isSpace(a)));return papers.length?`<section class="sec reading-preview"><div class="sechead"><div><p class="mono g">( SELECTED RESEARCH )</p><h2 class="display h2">${titleDot('值得精读')}</h2></div><button class="link" data-view="reading">本期 ${papers.length} 篇 · ${getIssue()?.status==='no-major-progress'?'回溯精读':'推荐精读'} ${icon('arrow')}</button></div><div class="feat">${papers.map((p,i)=>readingCard(p,i)).join('')}</div></section>`:'';}
  function options(values,current,allLabel){return `<option value="">${esc(allLabel)}</option>${values.map(v=>`<option value="${esc(v)}"${v===current?' selected':''}>${esc(v)}</option>`).join('')}`;}
  function filteredPapers(){const f=state.filters;const papers=state.data.papers.filter(p=>{const text=[p.title,p.titleZh,p.question,p.mechanism,p.method,p.journal,...asArray(p.materials),...asArray(p.topics),...asArray(p.tags)].join(' ').toLowerCase();if(f.q&&!f.q.toLowerCase().trim().split(/\s+/).every(t=>text.includes(t)))return false;if(filterValues('topic').length&&!filterValues('topic').some(t=>asArray(p.topics).includes(t)))return false;if(filterValues('method').length&&!filterValues('method').includes(p.method))return false;if(f.material&&!asArray(p.materials).includes(f.material))return false;if(f.type&&p.publicationType!==f.type)return false;const date=dateISO(p.date);if(f.from&&date<f.from)return false;if(f.to&&date>f.to)return false;if(f.period==='current'&&(date<dateISO(getIssue()?.start)||date>dateISO(getIssue()?.end)))return false;if(/^\d{4}$/.test(f.period)&&!date.startsWith(f.period))return false;if(f.period==='recent'){const threshold=new Date(dateISO(state.data.meta.updatedAt)+'T00:00:00Z');threshold.setUTCFullYear(threshold.getUTCFullYear()-2);if(date<threshold.toISOString().slice(0,10))return false;}return true;});return papers.sort(f.sort==='oldest'?(a,b)=>String(a.date).localeCompare(String(b.date)):f.sort==='title'?(a,b)=>displayTitle(a).localeCompare(displayTitle(b),'zh'):(a,b)=>String(b.date).localeCompare(String(a.date)));}
  function library(){const papers=state.data.papers,f=state.filters;const topics=unique(papers.flatMap(p=>asArray(p.topics))),mainTopics=['气相生长','相选择','缺陷','晶体结构','空间微重力'];const years=unique(papers.map(p=>String(p.date).slice(0,4))).sort();const methods=unique(papers.map(p=>p.method));return `<div class="view-library">${pageHead('library',papers.length,'RECORDS')}<div class="library-search-wrap"><form class="search library-search" id="librarySearchForm"><span>${icon('search')}</span><input id="keywordSearch" type="search" aria-label="检索论文关键词" placeholder="检索标题、关键词、物理机制或研究问题…" value="${esc(f.q)}"><kbd>/</kbd><button class="btn pri" type="submit">搜索</button></form></div><div class="lay"><aside class="rail" id="filterPanel" aria-label="论文筛选"><div class="mobile-filter-heading"><h2>筛选论文</h2><button class="ibtn" data-action="close-filters" aria-label="关闭筛选">${icon('close')}</button></div><section class="grp"><h3>发表年份 <span class="mono g3">${years[0]}—${years.at(-1)}</span></h3><div class="hist" aria-label="按发表年份筛选">${years.map(y=>`<button data-year="${y}" aria-label="筛选${y}年论文" class="year-bar${f.period===y?' active':''}"><span>${papers.filter(p=>String(p.date).startsWith(y)).map(()=>'<i></i>').join('')}</span><small class="mono">${y}</small></button>`).join('')}</div><label class="sr-only" for="periodFilter">发表日期</label><select id="periodFilter" data-filter="period"><option value="">全部日期</option><option value="current"${f.period==='current'?' selected':''}>本期发表</option>${years.toReversed().map(y=>`<option value="${y}"${f.period===y?' selected':''}>${y} 年</option>`).join('')}<option value="recent"${f.period==='recent'?' selected':''}>近两年</option><option value="custom"${f.period==='custom'?' selected':''}>自定义范围</option></select><div id="customDates" class="custom-dates"${f.period!=='custom'?' hidden':''}><label>起始日期<input id="dateFrom" type="date" data-filter="from" value="${esc(f.from)}"></label><label>结束日期<input id="dateTo" type="date" data-filter="to" value="${esc(f.to)}"></label></div></section><section class="grp"><h3>研究主题</h3>${mainTopics.filter(t=>topics.includes(t)).map(t=>filterOption('topic',t,t,papers.filter(p=>asArray(p.topics).includes(t)).length)).join('')}<details><summary class="small">显示更多主题</summary>${topics.filter(t=>!mainTopics.includes(t)).map(t=>filterOption('topic',t,t,papers.filter(p=>asArray(p.topics).includes(t)).length)).join('')}</details></section><section class="grp"><h3>制备方法</h3>${methods.map(m=>filterOption('method',m,shortMethod({method:m}),papers.filter(p=>p.method===m).length)).join('')}</section><section class="grp"><h3>材料体系</h3><div class="tags">${unique(papers.flatMap(p=>asArray(p.materials))).map(m=>`<button class="chip${f.material===m?' on':''}" data-material="${esc(m)}" aria-pressed="${f.material===m}">${esc(m)}</button>`).join('')}</div></section><section class="grp"><h3>论文类型</h3><label class="opt"><input type="radio" name="publicationType" data-filter="type" value=""${!f.type?' checked':''}>全部类型<em class="mono">${num(papers.length)}</em></label>${[['peer-reviewed','同行评议论文'],['preprint','预印本（未同行评议）']].map(([v,t])=>`<label class="opt"><input type="radio" name="publicationType" data-filter="type" value="${v}"${f.type===v?' checked':''}>${t}<em class="mono">${num(papers.filter(p=>p.publicationType===v).length)}</em></label>`).join('')}</section><section class="grp"><h3>证据符号</h3>${legendMarkup()}</section><button class="btn pri mobile-filter-done" data-action="close-filters">完成筛选</button></aside><button class="filter-scrim" data-action="close-filters" aria-label="关闭筛选遮罩" tabindex="-1"></button><div class="results"><div class="bar result-bar"><div class="result-summary"><span class="mono g" id="resultCount"></span><div class="tags" id="activeFilters"></div><button class="link small" id="resetFilters">全部清除</button></div><div class="result-controls"><button class="btn out sm mobile-filter-toggle" id="filterToggle" aria-expanded="false">筛选</button><select id="sortSelect" aria-label="论文排序"><option value="newest"${f.sort==='newest'?' selected':''}>最新发表</option><option value="oldest"${f.sort==='oldest'?' selected':''}>最早发表</option><option value="title"${f.sort==='title'?' selected':''}>标题排序</option></select><div class="seg"><button data-layout="grid" class="${layoutMode==='grid'?'on':''}" aria-label="网格视图" aria-pressed="${layoutMode==='grid'}">${icon('grid')}</button><button data-layout="list" class="${layoutMode==='list'?'on':''}" aria-label="列表视图" aria-pressed="${layoutMode==='list'}">${icon('menu')}</button></div></div></div><div class="cards${layoutMode==='list'?' list-mode':''}" id="paperResults"></div><p class="note">${evidenceBadge('editor','阅读提示')} 数值须连同测试条件阅读；不同厚度、温度、器件结构的数据不能直接排名。预印本未经同行评议，已发表论文的早期版本在详情中列出。</p></div></div></div>`;}
  function metricPreview(p){const m=metricItems(p)[0];if(!m)return '<span class="metric-value">未提取可直接比较的数值</span>';return `<span class="metric-label">${esc(m.label||'关键结果')}</span><div class="metric-value">${esc(textValue(m.value))}${m.conditions?`<small>${esc(textValue(m.conditions))}</small>`:''}</div>`;}
  function paperCard(p){const selected=state.compare.has(p.id),fav=state.favorites.has(p.id),dark=isSpace(p);return `<article class="pc paper-card${selected?' selected':''}" data-card-id="${esc(p.id)}"><div class="thumb tile${dark?' blk':''}">${artBox(artType(p),dark)}<div class="tl"><span class="chip m${dark?' dkc':''}">${p.publicationType==='preprint'?'预印本 · 未同行评议':isSpace(p)?'空间 / 地面对照':'同行评议论文'}</span><button class="bm favorite-button${fav?' active':''}" data-favorite="${esc(p.id)}" aria-pressed="${fav}" aria-label="${fav?'取消收藏':'收藏'}：${esc(displayTitle(p))}">${icon('bookmark')}</button></div></div><div class="bd"><p class="mono g">${esc(p.journal)} · <time datetime="${dateISO(p.date)}">${dateText(p.date)}</time></p><h3><button class="paper-title-button" data-paper="${esc(p.id)}">${esc(displayTitle(p))}</button></h3><p class="en" lang="en">${esc(p.title)}</p><div class="q"><span class="mono g3">研究问题</span><p>${esc(textValue(p.question))}</p></div>${metricItems(p)[0]?metricMarkup(p,metricItems(p)[0]):'<p class="small">未核实可量化数据。</p>'}<div class="tags">${chipList([shortMethod(p),...asArray(p.materials),...asArray(p.topics)],4)}</div></div><div class="ft"><label class="cmp"><input type="checkbox" data-compare="${esc(p.id)}"${selected?' checked':''} aria-label="加入对比：${esc(displayTitle(p))}"><span>${selected?'已加入对比':'加入对比'}</span></label><button class="link" data-paper="${esc(p.id)}">研究卡片 ${icon('arrow')}</button></div></article>`;}
  function empty(copy,title='没有找到论文',view='library'){return `<div class="empty"><div><span class="dot">00</span><h2 class="display h3">${titleDot(title)}</h2><p class="lead">${esc(copy)}</p><div class="button-row"><button class="btn pri" data-view="${view}">浏览论文库 ${icon('arrow')}</button><button class="btn out" data-action="reset">清除筛选</button></div></div><div class="tile empty-art">${artBox('hexflake')}</div></div>`;}
  function renderResults(){if(state.view==='overview'){$('#overviewFeed').innerHTML=rowList(filteredPapers().slice(0,5));$$('[data-topic]').forEach(b=>b.classList.toggle('on',b.dataset.topic===state.filters.topic));refreshURL();return;}const target=$('#paperResults');if(!target)return;const papers=filteredPapers();target.className='cards'+(layoutMode==='list'?' list-mode':'');target.innerHTML=papers.length?papers.map(paperCard).join(''):empty('试试减少筛选条件，或重新检索关键词。','没有匹配的研究');$('#resultCount').textContent=`找到 ${num(papers.length)} 篇 / 收录 ${state.data.papers.length} 篇`;const filters=[];for(const key of ['topic','method'])for(const value of filterValues(key))filters.push([key,value,value]);for(const key of ['q','material','type','period','from','to'])if(state.filters[key])filters.push([key,state.filters[key],key==='type'?(state.filters[key]==='preprint'?'预印本':'同行评议'):key==='period'?state.filters[key]==='current'?'本期发表':state.filters[key]==='recent'?'近两年':state.filters[key]==='custom'?'自定义日期':state.filters[key]+' 年':state.filters[key]]);$('#activeFilters').innerHTML=filters.map(([key,value,label])=>`<button class="chip fill" data-remove-filter="${key}" data-remove-value="${esc(value)}" aria-label="移除筛选：${esc(label)}">${esc(label)} ${icon('close')}</button>`).join('');const custom=$('#customDates');if(custom)custom.hidden=state.filters.period!=='custom';renderTray();hydrateIcons(target);window.InSeArt?.render(target);refreshURL();}
  function reading(){const issue=getIssue()||{},papers=latestRecommended();return `<div class="view-reading"><section class="rh dark"><div class="rh-in"><div><p class="crumb mono">研究追踪 / 值得精读</p><h1 class="display">${titleDot('值得精读')}</h1><p class="lead">每期 1—2 篇，把有限的阅读时间留给关键问题。</p></div><div class="issue"><span class="mono">ISSUE</span><span class="dot">${issueOrdinal()}</span></div></div><div class="rh-strip"><div><span class="mono">本期</span><p>${esc(issue.title)}</p></div><div><span class="mono">核查区间</span><p>${dateText(issue.start)} — ${dateText(issue.end)}</p></div><div><span class="mono">推荐方式</span><p>${issue.status==='no-major-progress'?'回溯精读 · 非本周新发表':'本期推荐 · 详见核查记录'}</p></div><div><span class="mono">推荐篇数</span><p class="dot">${num(papers.length)}</p></div></div></section><div class="notice"><span class="chip">${issue.status==='no-major-progress'?'本期无重大进展':'本期研究动态'}</span><p class="small">${esc(issue.summary)}</p></div>${papers.length?papers.map((p,i)=>readingCard(p,i,true)).join(''):empty('本期尚无经核实的精读推荐。','推荐待核查')}<section class="crit"><div class="grid12"><div style="grid-column:1/7"><p class="mono g">( SELECTION CRITERIA )</p><h2 class="display h2">${titleDot('我们怎么挑选')}</h2></div><p class="lead" style="grid-column:8/13;align-self:end">每期最多推荐 2 篇。没有足够新证据时，回溯基础论文，并明确其历史日期。</p></div><div class="crit-g">${[['01','问题直接相关','与 InSe 生长或结构问题直接相关。'],['02','实验可追溯','实验设计与关键参数可以回溯核对。'],['03','训练判断力','区分实测、作者解释与未验证假设。'],['≤2','每期上限','把有限的阅读时间留给关键问题。']].map(([n,t,c],i)=>`<div class="card${i===3?' blk':''}"><span class="dot">${n}</span><div><h3 class="h4">${t}</h3><p class="small">${c}</p></div></div>`).join('')}</div><div class="sechead past-heading"><h3 class="display h3">精读记录</h3><button class="link" data-view="archive">全部更新档案 ${icon('arrow')}</button></div><div class="past">${state.data.issues.flatMap(issue=>asArray(issue.recommended).map(id=>({issue,p:paperById(id)}))).filter(x=>x.p).map(({issue,p})=>`<button class="card" data-paper="${esc(p.id)}"><span class="tile">${artBox(artType(p))}</span><span><span class="mono g3">ISSUE ${issueOrdinal(issue)} · ${dateText(issue.end)}</span><span class="small">${esc(displayTitle(p))}</span></span></button>`).join('')}</div></section></div>`;}
  function favorites(){const papers=state.data.papers.filter(p=>state.favorites.has(p.id));return `<div class="view-favorites">${pageHead('favorites',papers.length,'SAVED PAPERS')}${!papers.length?empty('点击论文卡片上的书签，把有启发的研究留在自己的阅读清单。收藏保存在当前浏览器中。','还没有收藏论文'):`<div class="lay favorites-layout"><div class="fav-list">${papers.map(p=>`<article class="fav"><div class="tile">${artBox(artType(p))}</div><div><p class="mono g">${esc(p.journal)} · ${dateText(p.date)}</p><h2 class="h4"><button class="paper-title-button" data-paper="${esc(p.id)}">${esc(displayTitle(p))}</button></h2><p class="en">${esc(p.title)}</p><p class="small">${esc(textValue(p.question))}</p><div class="tags">${chipList([shortMethod(p),...asArray(p.topics)])}</div></div><div class="r"><button class="bm active" data-favorite="${esc(p.id)}" aria-pressed="true" aria-label="取消收藏：${esc(displayTitle(p))}">${icon('bookmark')}</button><span class="mono g3">${favoriteDates[p.id]?'收藏于 '+dateText(favoriteDates[p.id]):'保存在本设备'}</span><button class="link" data-paper="${esc(p.id)}">研究卡片 ${icon('arrow')}</button></div></article>`).join('')}</div><aside class="side"><div class="panel dark"><span class="mono">YOUR READING COLLECTION</span><span class="dot">${num(papers.length)}</span><h3 class="h4">篇论文，等待深入阅读。</h3><p class="small">收藏只保存在当前浏览器。导出一份文件，可为自己的阅读清单留存备份。</p><div class="exp"><button class="btn inv" data-export="json">导出 JSON ${icon('download')}</button><button class="btn out dk" data-export="bibtex">导出 BibTeX ${icon('download')}</button><button class="btn out dk" data-action="copy-favorite-dois">复制 DOI 列表</button><button class="btn out dk" data-action="compare-favorites">对比收藏论文 ${icon('arrow')}</button></div></div><p class="small">清理浏览器数据可能清除收藏。导出引用时，未核实的作者等信息不会补造。</p></aside></div>`}</div>`;}
  function archive(){const issues=state.data.issues;return `<div class="view-archive">${pageHead('archive',issues.length,'ISSUES')}<div class="archive-body"><div class="legend"><span class="chip">本期无重大进展</span><span class="chip">有实质进展</span><span class="small">每次核查都有记录，检索受阻也如实注明。</span></div><div class="timeline"><div class="tl pending-issue"><div class="rail"><span class="no dot">${num(issues.length+1)}</span></div><div class="issue planned"><p class="mono g">NEXT ISSUE / 待核查</p><h2 class="display h3">下一期研究动态</h2><p class="small">完成新的实际核查后，此处才会新增一期。GitHub 自动更新尚未连接。</p></div></div>${issues.map(issue=>`<article class="tl"><div class="rail"><span class="node"></span><span class="no dot">${issueOrdinal(issue)}</span><span class="mono g3">${dateText(issue.end)}</span><span class="line"></span></div><div class="issue"><div class="issue-top"><span class="chip">${issue.status==='no-major-progress'?'本期无重大进展':'本期研究动态'}</span><span class="mono g3">最近核查 ${dateText(issue.checkedAt)}</span></div><h2 class="display">${esc(issue.title)}</h2><p class="lead">${esc(issue.summary)}</p><div class="meta4"><div><span class="mono g3">核查区间</span><p>${dateText(issue.start)} — ${dateText(issue.end)}</p></div><div><span class="mono g3">本期新增</span><p class="dot">${num(asArray(issue.newPaperIds).length)}</p></div><div><span class="mono g3">推荐精读</span><p class="dot">${num(asArray(issue.recommended).length)}</p></div><div><span class="mono g3">检索记录</span><p class="dot">${num(asArray(issue.searchLog).length)}</p></div></div><div class="rec">${asArray(issue.recommended).map(paperById).filter(Boolean).map(p=>`<button data-paper="${esc(p.id)}"><span class="mono g3">RECOMMENDED</span><span>${esc(displayTitle(p))}</span>${icon('arrow')}</button>`).join('')}</div><details class="acc"><summary>检索范围、来源与局限 ${icon('arrow')}</summary><div><h3 class="mono g">检索范围</h3><p class="body">${esc(textValue(issue.searchScope))}</p><div class="search-log-table"><table><thead><tr><th>检索式 / 来源</th><th>核查结果</th></tr></thead><tbody>${asArray(issue.searchLog).map(log=>`<tr><td>${link(log.url,log.query||'检索来源')}</td><td>${esc(textValue(log.result))}</td></tr>`).join('')}</tbody></table></div><div class="limit"><h3 class="mono">核查局限</h3><p>${esc(textValue(issue.limitations))}</p></div></div></details></div></article>`).join('')}</div></div></div>`;}
  function about(){return `<div class="view-about"><section class="ah dark"><div class="in"><p class="crumb mono">研究追踪 / 追踪说明</p><h1 class="display">沿着证据，<br>${titleDot('理解每一层晶体')}</h1><p class="lead">面向应用物理本科生，把论文中的生长条件、结构证据与物理机制连接起来。</p></div><div class="art">${artBox('layers',true)}</div><span class="art-caption">结构艺术示意 · 未按比例绘制</span></section><div class="doc"><aside class="toc" aria-label="说明章节">${[['scope','本站定位'],['evidence','证据符号'],['versions','同行评议与预印本'],['reading-notes','如何阅读数据'],['selection','入选流程'],['storage','收藏与导出']].map(([id,t],i)=>`<a href="#about-${id}"><span class="mono">0${i+1}</span>${t}</a>`).join('')}</aside><div class="about-copy"><section class="sblk" id="about-scope"><p class="mono g">01 / SCOPE</p><h2 class="display h3">${titleDot('本站追踪什么')}</h2><p class="lead">这是研究阅读与核查记录，不是实验结论的替代品，也不是对整个领域的穷尽检索。</p><div class="scope">${[['slabs','气相生长','CVD、MOCVD、相选择与薄片并合。'],['lattice','结构与缺陷','原子结构、堆垛、Raman、PL 与氧化。'],['sphere','空间与地面','明确区分微重力证据与地面模拟、块体与薄膜。']].map(([kind,t,c])=>`<div class="tile">${artBox(kind)}<h3 class="h4">${t}</h3><p class="small">${c}</p></div>`).join('')}</div></section><section class="sblk" id="about-evidence"><p class="mono g">02 / EVIDENCE</p><h2 class="display h3">${titleDot('每一种判断，都有来源')}</h2><div class="evtab">${[['measured','实测结果','原论文报告的实验观察或测量值，连同条件阅读。'],['author','作者解释／模型提取','模型拟合、计算与机制解释；不能当作直接器件测量。'],['editor','编辑归纳','本站对研究问题、差异与阅读顺序的整理。'],['unverified','未核实','尚未给出或没有完整读到的信息；保留缺失。']].map(([kind,t,c])=>`<div class="card">${evidenceBadge(kind,t)}<p class="body">${c}</p></div>`).join('')}</div></section><section class="sblk" id="about-versions"><p class="mono g">03 / VERSIONS</p><h2 class="display h3">${titleDot('论文与预印本，分开标记')}</h2><div class="two"><div class="card"><span class="chip">同行评议论文</span><h3 class="h4">核查正式发表记录</h3><p class="body">同行评议状态并不等于本站取得并逐项核查了最终全文。每张卡片注明实际阅读深度。</p></div><div class="card"><span class="chip preprint">预印本 · 未同行评议</span><h3 class="h4">保留版本与不确定性</h3><p class="body">同一工作正式发表后合并为一张卡片，保留早期预印本链接，不重复计为新成果。</p></div></div></section><section class="sblk" id="about-reading-notes"><p class="mono g">04 / READING NOTES</p><h2 class="display h3">${titleDot('数字之外，先看条件')}</h2><div class="note6">${['区分 InSe 与 In₂Se₃，确认材料相与样品形态。','块体后剥离与衬底上直接生长，不能视为同一种制备。','光学 THz 模型、Hall 与 FET 场效应迁移率不能直接排名。','厚度、温度、气氛、栅介质与提取公式必须连同数据阅读。','区分实验观察、作者解释、编辑归纳与待验证假设。','未读全方法或补充材料时，复现配方与参数明确标注缺口。'].map((t,i)=>`<div class="card"><span class="dot">${num(i+1)}</span><p>${t}</p></div>`).join('')}</div><div class="limit">${asArray(state.data.meta.evidenceNotes).map(t=>`<p class="small">${esc(t)}</p>`).join('')}</div></section><section class="sblk" id="about-selection"><p class="mono g">05 / SELECTION</p><h2 class="display h3">${titleDot('从原始文献，到可追溯卡片')}</h2><div class="flow">${['定位原始来源','核查日期与版本','提取实验与条件','记录来源和局限','回读与发布'].map((t,i)=>`<div><span class="dot">${num(i+1)}</span><p>${t}</p></div>`).join('')}</div><p class="body">每期只推荐 1—2 篇。未核实到实质进展时，显示“本期无重大进展（在本次已核查来源范围内）”。检索失败另行说明，不等同于整个领域没有进展。</p></section><section class="sblk" id="about-storage"><p class="mono g">06 / STORAGE</p><h2 class="display h3">${titleDot('让阅读记录，留在自己手中')}</h2><p class="body">收藏保存在本设备，不提供跨设备账号同步。清理浏览器数据可能清除收藏；请使用 JSON 或 BibTeX 导出备份。文献导出只包含已核实的题名、来源、日期与 DOI，不补造缺失作者。</p><div class="limit"><strong>当前更新方式</strong><p class="body">${esc(state.data.meta.scheduleStatus||'本部署自动更新尚未连接')}。网站读取已保存的研究资料，访客浏览、筛选和收藏不会调用模型。</p></div><div class="button-row"><button class="btn pri" data-view="library">进入论文库 ${icon('arrow')}</button><button class="btn out" data-view="archive">查看更新档案</button></div></section></div></div></div>`;}
  function render(){if(!state.data)return;updateNavigation();const handlers={overview,library,reading,favorites,archive,about};$('#mainContent').innerHTML=handlers[state.view]();updateCounts();if(['overview','library'].includes(state.view))renderResults();renderTray();hydrateIcons();window.InSeArt?.render(document);}
  function setFilter(key,value){state.filters[key]=value;if(key==='period'&&value!=='custom'){state.filters.from='';state.filters.to='';}if(state.view==='library'){const custom=$('#customDates');if(custom)custom.hidden=state.filters.period!=='custom';renderResults();}else renderResults();}
  function resetFilters(){state.filters={q:'',topic:'',method:'',material:'',type:'',period:'',from:'',to:'',sort:'newest'};render();refreshURL();}
  function persistPending(){try{localStorage.setItem('inse-favorites-ops',JSON.stringify(pendingOps));}catch{}}
  function withOps(base,operations){const result=new Set(asArray(base).filter(id=>paperById(id)));for(const [id,on]of Object.entries(operations)){if(!paperById(id))continue;on?result.add(id):result.delete(id);}return result;}
  function refreshFavoriteUI(){updateCounts();$$('[data-favorite]').forEach(b=>{const id=b.dataset.favorite,active=state.favorites.has(id);b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-label',(active?'取消收藏':'收藏')+'：'+displayTitle(paperById(id)||{}));});if(state.view==='favorites')render();}
  function toggleFavorite(id){if(!paperById(id))return;const desired=!state.favorites.has(id);desired?state.favorites.add(id):state.favorites.delete(id);if(desired)favoriteDates[id]=new Date().toISOString();else delete favoriteDates[id];try{localStorage.setItem('inse-favorite-dates',JSON.stringify(favoriteDates));}catch{}pendingOps[id]=desired;persistPending();storeLocal();refreshFavoriteUI();queueSync();}
  function queueSync(notify=false){state.cloud=false;state.authRequired=false;storeLocal();persistPending();updateCounts();if(notify)toast('收藏保存在本设备，可通过导出收藏备份。');return Promise.resolve();}
  function toggleCompare(id,checkbox){if(!paperById(id))return;if(state.compare.has(id))state.compare.delete(id);else if(state.compare.size<3)state.compare.add(id);else{if(checkbox)checkbox.checked=false;syncCompareUI();toast('最多同时对比 3 篇论文。');return;}renderTray();}
  function renderTray(){syncCompareUI();const papers=[...state.compare].map(paperById).filter(Boolean);$('#compareTray').hidden=!papers.length;$('#compareTray').innerHTML=`<span class="mono">对比 <b>${papers.length}</b> / 3</span><div class="slot">${papers.map(p=>`<button data-remove-compare="${esc(p.id)}" aria-label="移除对比：${esc(displayTitle(p))}"><span>${esc(displayTitle(p))}</span>${icon('close')}</button>`).join('')}${papers.length<3?'<span class="e">+ 再选 '+(3-papers.length)+' 篇</span>':''}</div><button class="tray-clear" id="clearCompare">清空</button><button class="btn red sm" id="openCompare"${papers.length<2?' disabled':''}>开始对比 ${icon('arrow')}</button>`;document.body.classList.toggle('has-compare',!!papers.length);}
  function showDialog(dialog){if(!$$('dialog[open]').length)dialogReturnFocus=document.activeElement;if(!dialog.open)dialog.showModal();document.body.classList.add('dialog-open');}
  function closeDialog(dialog){if(!dialog)return;if(dialog.open)dialog.close();if(!$$('dialog[open]').length){document.body.classList.remove('dialog-open');if(dialogReturnFocus?.isConnected)dialogReturnFocus.focus({preventScroll:true});}}
  function detailSection(num,title,content,warning=false){return `<section class="detail-section${warning?' warning':''}"><h3><b>${String(num).padStart(2,'0')}</b>${esc(title)}</h3><div>${content}</div></section>`;}
  function showPaper(id){const p=paperById(id);if(!p)return;activePaperId=id;const index=state.data.papers.findIndex(p=>p.id===id),fav=state.favorites.has(id),selected=state.compare.has(id),dark=isSpace(p);const section=(label,kind,content)=>`<section class="sec"><div class="lab"><h3 class="mono g">${label}</h3>${kind?evidenceBadge(kind):''}</div><div class="field-content">${content}</div></section>`;$('#paperDialogContent').innerHTML=`<div class="sheet"><div class="bar"><span class="mono g">研究卡片 · ${num(index+1)} / ${num(state.data.papers.length)}</span><div class="button-row"><button class="ibtn" data-action="copy-paper" aria-label="复制论文 DOI">${icon('external')}</button><button class="ibtn favorite-button${fav?' active':''}" data-favorite="${esc(id)}" aria-pressed="${fav}" aria-label="${fav?'取消收藏':'收藏'}：${esc(displayTitle(p))}">${icon('bookmark')}</button><button class="ibtn close-paper" data-close="paperDialog" aria-label="关闭研究卡片">${icon('close')}</button></div></div><div class="cover tile${dark?' blk':''}">${artBox(artType(p),dark)}<div class="ov"><span class="mono">${esc(asArray(p.topics).slice(0,2).join(' / '))}</span><span class="mono">DOI ${esc(p.doi||'尚无')}</span></div><div class="bt">${paperChips(p)}${latestRecommended().some(r=>r.id===p.id)?'<span class="chip m featured-label">本期精读</span>':''}</div><span class="art-caption">艺术示意 · 非实验图像</span></div><div class="in"><p class="mono g">${esc(p.journal)}</p><h2 id="paperDialogTitle">${titleDot(displayTitle(p))}</h2><p class="en" lang="en">${esc(p.title)}</p>${p.publicationType==='preprint'?'<div class="limit preprint-warning">预印本未经同行评议，请核查最新版本与是否已有正式发表版本。</div>':''}<div class="spec"><div><span class="mono g3">发表</span><p>${dateText(p.date)}</p></div><div><span class="mono g3">方法</span><p>${esc(p.method)}</p></div><div><span class="mono g3">材料</span><p>${esc(asArray(p.materials).join(' · '))}</p></div><div><span class="mono g3">主题</span><p>${esc(asArray(p.topics).join(' · '))}</p></div></div>${p.dateNote?`<p class="small date-note">发表日期说明：${esc(p.dateNote)}</p>`:''}${section('研究问题','editor',`<p class="t">${esc(textValue(p.question))}</p>`)}${section('实验设计','',`<p class="t">${esc(textValue(p.design))}</p>`)}${section('关键物理机制','author',`<p class="t">${esc(textValue(p.mechanism))}</p>`)}<section class="sec full-section"><div class="section-label"><h3 class="mono g">性能 / 结构数据 · 必须连同条件阅读</h3></div><div class="metrics">${metricItems(p).map(m=>metricMarkup(p,m,'mt')).join('')}</div></section><section class="sec full-section"><div class="section-label"><h3 class="mono g">可复现实验方法</h3><span class="small">只保留已核实的路线和参数；缺口见原始说明。</span></div>${parameterMarkup(p)}</section>${section('局限性','',`<div class="limit"><p>${esc(textValue(p.limitations))}</p></div>`)}${section('与既有研究的差异','editor',`<p class="t">${esc(textValue(p.difference))}</p>`)}${p.readingReason?section('为什么值得读','editor',`<p class="t">${esc(p.readingReason)}</p><div class="steps">${asArray(p.readingGuide).map((t,i)=>`<div><b class="dot">${i+1}</b><p>${esc(textValue(t))}</p></div>`).join('')}</div>`):''}${section('来源与核查状态','',`<p class="body">${esc(textValue(p.sourceAccess||'来源访问深度待核查。'))}</p><div class="src">${sourceLinks(p).map(s=>link(s.url,s.label||'原始来源')).join('')}${p.doi?link('https://doi.org/'+p.doi,'DOI: '+p.doi):''}</div>`)}</div><div class="dock"><label class="cmp"><input type="checkbox" data-compare="${esc(id)}" aria-label="加入对比：${esc(displayTitle(p))}"${selected?' checked':''}><span>${selected?'已加入对比':'加入对比'}</span></label><div class="button-row"><button class="btn out sm" data-paper-step="-1">${icon('arrow')} 上一篇</button><button class="btn pri sm" data-paper-step="1">下一篇 ${icon('arrow')}</button></div></div></div>`;showDialog($('#paperDialog'));$('#paperDialog').scrollTop=0;window.InSeArt?.render($('#paperDialog'));}
  function showComparison(){const papers=[...state.compare].map(paperById).filter(Boolean);if(papers.length<2){toast('至少选择两篇论文后开始对比。');return;}$('#compareDialogContent').innerHTML=`<div class="compare-sheet"><div class="compare-top"><div><p class="mono g">EVIDENCE SIDE BY SIDE</p><h2 class="display h2" id="compareDialogTitle">${titleDot('论文对比')}</h2><p class="lead">并排读条件，而不是并排排名数字。</p></div><button class="ibtn" data-close="compareDialog" aria-label="关闭论文对比">${icon('close')}</button></div><div class="compare-controls"><label class="diff"><input id="differencesOnly" type="checkbox"${compareDifferences?' checked':''}>仅显示差异项</label><button class="btn out sm" data-action="export-comparison">导出对比表 ${icon('download')}</button></div><div class="compare-scroll" tabindex="0" aria-label="横向滚动论文对比表"><div class="compare-head"><div><span class="dot">${papers.length}<span class="g3">/3</span></span><p class="small">最多同时对比 3 篇</p></div>${papers.map(p=>`<div class="hc"><div class="tile${isSpace(p)?' blk':''}">${artBox(artType(p),isSpace(p))}<button class="ibtn" data-remove-compare="${esc(p.id)}" aria-label="移除对比：${esc(displayTitle(p))}">${icon('close')}</button></div><h3>${esc(displayTitle(p))}</h3><p class="mono g">${esc(p.journal)} · ${dateText(p.date)}</p></div>`).join('')}${papers.length<3?'<button class="add compare-add" data-action="add-comparison"><span class="dot">+</span><span>添加第三篇</span><span class="small">从论文库或收藏中选择</span></button>':''}</div>${comparisonGroups().map(([group,rows],index)=>`<section class="compare-group"><h3 class="mono">${num(index+1)} / ${group}</h3><table class="comparison-table"><tbody>${rows.filter(([,fn])=>!compareDifferences||new Set(papers.map(fn)).size>1).map(([label,fn])=>`<tr><th scope="row">${label}${label==='性能数据与测试条件'?'<small>测量方法与条件不同<br>不可直接排名</small>':''}</th>${papers.map(p=>`<td>${label==='性能数据与测试条件'?metricItems(p).map(m=>`<div class="comparison-metric">${evidenceBadge(metricEvidence(p,m))}<strong>${esc(m.label)}：${esc(textValue(m.value))}</strong><small>${esc(m.conditions||'条件未完整核实')}</small></div>`).join(''):`<p>${esc(fn(p))}</p>`}</td>`).join('')}${papers.length<3?'<td class="na">—</td>':''}</tr>`).join('')}</tbody></table></section>`).join('')}</div><div class="limit"><p>不同材料、厚度、制备路径与测试条件的数据，不能直接进行性能排名。THz 模型拟合、Hall 与 FET 场效应迁移率分别保留提取条件。</p></div></div>`;showDialog($('#compareDialog'));window.InSeArt?.render($('#compareDialog'));}
  function getExportPapers(favs=false){if(!state.data){toast('文献尚未载入，请稍后再导出。');return [];}if(favs||state.view==='favorites')return state.data.papers.filter(p=>state.favorites.has(p.id));if(state.view==='reading')return latestRecommended();return filteredPapers();}
  function download(format='json',favs=false){const papers=getExportPapers(favs);if(!papers.length){toast('当前没有可以导出的论文。');return;}let content,mime,ext;if(format==='bibtex'){const clean=v=>String(v||'').replace(/[{}\\]/g,' ').replace(/\s+/g,' ');content='% 仅导出已核实的题名、来源、日期与 DOI；缺失作者等字段不补写。\n\n'+papers.map(p=>`@${p.publicationType==='preprint'?'misc':'article'}{${p.id},\n  title = {${clean(p.title)}},\n  ${p.publicationType==='preprint'?'howpublished':'journal'} = {${clean(p.journal)}},\n  year = {${String(p.date||'').slice(0,4)}},\n${p.doi?'  doi = {'+clean(p.doi)+'},\n':''}  url = {${clean(p.url)}},\n  note = {Curated record. Author metadata not yet verified.}\n}`).join('\n\n');mime='application/x-bibtex';ext='bib';}else{content=JSON.stringify({exportedAt:new Date().toISOString(),scope:'InSe 薄片生长研究动态 · 当前筛选结果',note:'原始论文为准；缺失内容未补造。',papers},null,2);mime='application/json';ext='json';}const blob=new Blob([content],{type:mime+';charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`InSe-${favs?'favorites':'papers'}-${new Date().toISOString().slice(0,10)}.${ext}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast(`已导出 ${papers.length} 篇${format==='bibtex'?'，未核实作者字段留空':''}。`);}
  function exportMenu(){const button=$('#exportButton');let menu=$('#exportMenu');if(menu){menu.remove();return;}let wrap=button.parentElement;if(!wrap.classList.contains('export-wrap')){wrap=document.createElement('div');wrap.className='export-wrap';button.replaceWith(wrap);wrap.append(button);}wrap.insertAdjacentHTML('beforeend','<div class="export-menu" id="exportMenu"><button data-export="json">JSON · 完整研究卡片</button><button data-export="bibtex">BibTeX · 引用基本信息</button></div>');}
  document.addEventListener('click',event=>{const target=event.target.closest('button,a');if(!target)return;if(target.dataset.view){event.preventDefault();navigate(target.dataset.view);return;}if(target.dataset.action==='menu-close'){closeMobile();$('#menuToggle').focus();return;}if(target.dataset.category){state.filters.topic=target.dataset.category;navigate('library');return;}if(target.dataset.paper){showPaper(target.dataset.paper);return;}if(target.dataset.favorite){toggleFavorite(target.dataset.favorite);return;}if(target.dataset.topic!==undefined){setFilter('topic',target.dataset.topic);return;}if(target.dataset.close){closeDialog($('#'+target.dataset.close));return;}if(target.dataset.export){download(target.dataset.export);$('#exportMenu')?.remove();return;}if(target.id==='exportButton'){exportMenu();return;}if(target.id==='resetFilters'||target.dataset.action==='reset'){resetFilters();return;}if(target.id==='openCompare'){showComparison();return;}if(target.id==='clearCompare'){state.compare.clear();$$('[data-compare]').forEach(c=>c.checked=false);$$('.paper-card.selected').forEach(c=>c.classList.remove('selected'));renderTray();return;}if(target.id==='menuToggle'){const active=$('#sidebar').classList.toggle('open');$('#mobileShade').classList.toggle('active',active);target.setAttribute('aria-expanded',String(active));return;}if(target.dataset.action==='space-focus'){state.filters.topic='空间微重力';state.view='library';render();refreshURL();return;}if(target.dataset.action==='export-favorites'){download('json',true);return;}if(target.dataset.action==='retry-sync'){retrySync();return;}if(target.dataset.action==='retry'){load();return;}if(!target.closest('.export-wrap'))$('#exportMenu')?.remove();});
  document.addEventListener('change',event=>{const target=event.target;if(target.dataset.filter){setFilter(target.dataset.filter,target.value);return;}if(target.dataset.compare){toggleCompare(target.dataset.compare,target);return;}if(target.id==='sortSelect'){state.filters.sort=target.value;renderResults();}});
  document.addEventListener('input',event=>{if(event.target.id==='keywordSearch'){clearTimeout(searchTimer);const value=event.target.value;searchTimer=setTimeout(()=>{state.filters.q=value;renderResults();},130);}});
  document.addEventListener('keydown',event=>{if(event.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&!$$('dialog[open]').length){const search=$('#keywordSearch');if(search){event.preventDefault();search.focus();}}if(event.key==='Escape'){closeMobile();$('#exportMenu')?.remove();}});
  $('#mobileShade').addEventListener('click',closeMobile);
  $$('dialog').forEach(dialog=>{dialog.addEventListener('click',e=>{if(e.target===dialog){const box=dialog.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)closeDialog(dialog);}});dialog.addEventListener('close',()=>{if(!$$('dialog[open]').length)document.body.classList.remove('dialog-open');});});
  async function retrySync(){return queueSync(true);}
  async function load(){try{const response=await fetch('./data.json',{cache:'no-store'});if(!response.ok)throw Error('data');const data=await response.json();if(!Array.isArray(data.papers)||!Array.isArray(data.issues))throw Error('schema');state.data={...data,meta:data.meta||{}};state.cloud=false;state.authRequired=false;state.favorites=withOps(readLocal(),pendingOps);storeLocal();pendingOps={};persistPending();preferencesLoading=false;$('#updatedAt').textContent='资料截至 '+dateText(state.data.meta.updatedAt);render();const paper=params.get('paper');if(paper&&paperById(paper))showPaper(paper);}catch{preferencesLoading=false;$('#updatedAt').textContent='数据暂时不可用';$('#mainContent').innerHTML='<div class="error-state">'+icon('info')+'<h3>文献暂时没有加载成功</h3><p>请通过网站服务器访问本页面，并确认 data.json 已随网页上传。页面不会用演示数据替代真实文献。</p><button class="button secondary" data-action="retry">重新加载</button></div>';}}

  let activePaperId=null, dialogReturnFocus=null;
  let layoutMode='grid', compareDifferences=false, globalSearchTimer;
  let favoriteDates={};
  try{layoutMode=localStorage.getItem('inse-layout')==='list'?'list':'grid';favoriteDates=JSON.parse(localStorage.getItem('inse-favorite-dates')||'{}')||{};}catch{}
  function artBox(kind,dark=false,extra=''){return `<div class="art ${extra}" data-art="${kind}" data-fg="${dark?'#ffffff':'#0B0B0B'}" data-step="8" data-ghost="${dark?'#151517':'#deded9'}" role="img" aria-label="${kind==='sphere'?'空间轨道':kind==='layers'?'层状结构':kind==='lattice'?'晶格缺陷':kind==='spectrum'?'光谱':'层状薄片'}艺术示意，非实验图像，未按比例"></div>`;}

  function artType(p){const text=[p.method,...asArray(p.topics)].join(' ');if(isSpace(p))return 'sphere';if(/缺陷|STEM|氧化/.test(text))return 'lattice';if(/Raman|光谱|表征/.test(text))return 'spectrum';if(/晶体结构/.test(text)&&!/CVD/.test(text))return 'layers';return /限域|单层/.test(text)?'hexflake':'slabs';}

  function chipList(values,limit=3){return asArray(values).slice(0,limit).map(t=>`<span class="chip">${esc(t)}</span>`).join('');}

  function evidenceBadge(kind,label=''){const labels={measured:'实测结果',author:'作者解释／模型提取',editor:'编辑归纳',unverified:'未核实'};return `<span class="evl"><span class="ev ${kind}" aria-hidden="true"></span><span>${esc(label||labels[kind])}</span></span>`;}

  function filterOption(key,value,label,count){return `<label class="opt"><input type="checkbox" data-multi-filter="${key}" value="${esc(value)}"${filterValues(key).includes(value)?' checked':''}><span>${esc(label||value)}</span><em class="mono">${num(count)}</em></label>`;}

  function filterValues(key){return String(state.filters[key]||'').split('|').filter(Boolean);}

  function issueOrdinal(issue=getIssue()){return num(Math.max(1,state.data.issues.length-state.data.issues.findIndex(i=>i.id===issue?.id)));}

  function legendMarkup(){return `<div class="evidence-legend">${evidenceBadge('measured')}${evidenceBadge('author')}${evidenceBadge('editor')}${evidenceBadge('unverified')}</div>`;}

  function metricEvidence(p,m,index=0){const explicit=m.evidenceType||m.evidence;if(['measured','author','editor','unverified'].includes(explicit))return explicit;if(/THz|模型|Drude|拟合|本征|DFT|第一性原理|计算/i.test(m.label||''))return 'author';if(/^未|^暂无|^不提供/.test(m.value||''))return 'unverified';if(/摘要报告/.test(m.value||'')&&/未核实/.test(m.value||''))return 'unverified';return 'measured';}

  function metricMarkup(p,m,cls='met'){const kind=metricEvidence(p,m);const value=textValue(m.value);const split=value.match(/^([约≈<>≤≥\d.\s,×→–—:+/⁰¹²³⁴⁵⁶⁷⁸⁹-]+)(.*)$/u);const short=split&&split[1].trim().length<24&&split[2].length<35;return `<div class="${cls}"><div class="lbl">${evidenceBadge(kind)}<span class="mono g">${esc(m.label)}</span></div>${short?`<div class="metric-line"><strong class="dot metric-value">${esc(split[1].trim())}</strong><span class="unit">${esc(split[2].trim())}</span></div>`:`<p class="metric-value value-copy long">${esc(value)}</p>`}<p class="cond">${esc(m.conditions||'测试条件未完整核实，请核查原文。')}</p></div>`;}

  function num(value){return String(value).padStart(2,'0');}

  function pageHead(view,count,label='RECORDS'){return `<section class="phead"><div class="crumb mono g">研究追踪 <span>/</span> <b>${views[view][0]}</b></div><div class="ph"><div><h1 class="display h1">${titleDot(views[view][1])}</h1><p class="lead">${views[view][2]}</p></div><div class="count"><span class="dot">${num(count)}</span><span class="mono g">${label}</span></div></div></section>`;}

  function paperChips(p){return `<span class="chip m${p.publicationType==='preprint'?' preprint':''}">${p.publicationType==='preprint'?'预印本 · 未同行评议':'同行评议论文'}</span>${isSpace(p)?'<span class="chip m">空间 / 地面对照</span>':''}`;}

  function researchBand(){return `<section class="band dark dotbg"><div class="grid12"><div style="grid-column:1/7"><p class="mono g">( EVIDENCE SYSTEM )</p><h2 class="display h2">每一条结论，<br>${titleDot('都标明它从哪里来')}</h2></div><p class="lead" style="grid-column:8/13;align-self:end">沿着来源层级阅读卡片、对比与精读路线。实验观察、模型提取和编辑判断分别标明。</p></div><div class="evgrid">${[['measured','实测结果','原论文报告的实验读数、图谱与器件结果，保留单位与条件。'],['author','作者解释／模型提取','物理机制解释、模型拟合与计算结果，仍需核对假设。'],['editor','编辑归纳','跨论文比较与阅读提示，帮助理解，不替代原始结论。'],['unverified','未核实','来源未给出或尚未读全的内容，明确保留缺口。']].map(([kind,t,copy])=>`<div><span class="ev ${kind}"></span><h5>${t}</h5><p class="small">${copy}</p></div>`).join('')}</div></section>`;}

  function rowList(papers){return papers.map(p=>`<button class="row" data-paper="${esc(p.id)}"><time class="mono g" datetime="${dateISO(p.date)}">${dateText(p.date)}</time><span class="t">${esc(displayTitle(p))}<span class="en" lang="en">${esc(p.title)}</span></span><span class="journal small">${esc(p.journal)}</span><span class="chip method">${esc(shortMethod(p))}</span>${icon('arrow')}</button>`).join('');}

  function shortMethod(p) {
    const method = String(p.method || '').trim();
    if (method.includes('AFM 纳米划刻')) return 'AFM 振动划刻';
    if (method.includes('AFM 摩擦处理')) return '剥离＋AFM 摩擦';
    if (method.startsWith('局域紫外氧化')) return '局域 UV 氧化';
    if (method.includes('剥离') && method.includes('瞬态反射')) return '剥离＋瞬态反射';
    if (method.startsWith('分子束外延')) return 'MBE';
    if (method === 'Bridgman 块体生长＋机械剥离') return 'Bridgman＋剥离';
    if (method.includes('限域') && method.includes('CVD')) return '限域 CVD';
    if (method.includes('ADF-STEM')) return '剥离＋ADF-STEM';
    if (method.includes('剥离') && method.includes('激光处理')) return '剥离＋激光处理';
    if (method.startsWith('温度梯度块体生长')) return '温度梯度块体生长';
    return method || '方法未核实';
  }

  function titleDot(title){return esc(title)+'<span class="reddot" aria-hidden="true"></span>';}

  function comparisonGroups(){return [['基本信息',[['发表与版本',p=>p.journal+' / '+dateText(p.date)+' / '+sourceType(p)],['材料与制备',p=>asArray(p.materials).join(' / ')+' / '+p.method],['研究问题',p=>textValue(p.question)]]],['生长与实验',[['实验设计',p=>textValue(p.design)],['可复现实验方法',p=>textValue(p.reproducibility)]]],['性能与物理机制',[['性能数据与测试条件',p=>metricItems(p).map(m=>m.label+'：'+textValue(m.value)+'；'+m.conditions).join('\n')],['关键物理机制',p=>textValue(p.mechanism)]]],['证据与局限',[['局限性',p=>textValue(p.limitations)],['与既有研究差异',p=>textValue(p.difference)],['来源核查深度',p=>textValue(p.sourceAccess)]]]];}

  async function copyText(text,message='已复制。'){try{await navigator.clipboard.writeText(text);toast(message);}catch{toast('复制未完成，请使用原始来源链接手动复制。');}}

  function exportComparison(){const papers=[...state.compare].map(paperById).filter(Boolean),rows=[['比较维度',...papers.map(displayTitle)]];comparisonGroups().forEach(([group,items])=>items.forEach(([label,fn])=>rows.push([group+' / '+label,...papers.map(fn)])));const csv='\uFEFF'+rows.map(row=>row.map(cell=>'"'+String(cell??'').replaceAll('"','""')+'"').join(',')).join('\r\n');saveDownload(csv,'text/csv','InSe-comparison.csv');toast('已导出对比表，保留研究条件与局限。');}

  function filterOpen(open){$('#filterPanel')?.classList.toggle('mobile-open',open);$('#filterToggle')?.setAttribute('aria-expanded',String(open));document.body.classList.toggle('filters-open',open);}

  function highlight(raw,q){const terms=String(q||'').trim().split(/\s+/).filter(Boolean);if(!terms.length)return esc(raw);const pattern=terms.map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');const re=new RegExp('('+pattern+')','gi');return String(raw||'').split(re).map((t,i)=>i%2?'<mark>'+esc(t)+'</mark>':esc(t)).join('');}

  function initializeRedesign(){document.addEventListener('click',event=>{const target=event.target.closest('button,a');if(!target)return;const action=target.dataset.action;let handled=true;if(target.dataset.view){filterOpen(false);if($('#searchDialog').open)closeDialog($('#searchDialog'));handled=false;}else if(target.id==='menuToggle'){const open=!$('#sidebar').classList.contains('open');$('#sidebar').classList.toggle('open',open);$('#sidebar').setAttribute('aria-hidden',String(!open));$('#mobileShade').classList.toggle('active',open);target.setAttribute('aria-expanded',String(open));document.body.classList.toggle('menu-open',open);}else if(target.id==='searchToggle')showSearch();else if(target.id==='filterToggle')filterOpen(true);else if(action==='close-filters')filterOpen(false);else if(target.dataset.layout){layoutMode=target.dataset.layout;try{localStorage.setItem('inse-layout',layoutMode);}catch{}renderResults();$$('[data-layout]').forEach(b=>{b.classList.toggle('on',b.dataset.layout===layoutMode);b.setAttribute('aria-pressed',String(b.dataset.layout===layoutMode));});}else if(target.dataset.material!==undefined){state.filters.material=state.filters.material===target.dataset.material?'':target.dataset.material;renderPreservingFilters();refreshURL();}else if(target.dataset.year){state.filters.period=target.dataset.year;state.filters.from='';state.filters.to='';renderPreservingFilters();refreshURL();}else if(target.dataset.removeFilter){const key=target.dataset.removeFilter,value=target.dataset.removeValue;if(value!==undefined)state.filters[key]=filterValues(key).filter(v=>v!==value).join('|');else state.filters[key]='';renderPreservingFilters();refreshURL();}else if(target.dataset.removeCompare){state.compare.delete(target.dataset.removeCompare);$$('[data-compare]').forEach(el=>el.checked=state.compare.has(el.dataset.compare));$$('[data-card-id]').forEach(el=>el.classList.toggle('selected',state.compare.has(el.dataset.cardId)));renderTray();if($('#compareDialog').open){if(state.compare.size<2)closeDialog($('#compareDialog'));else showComparison();}}else if(target.dataset.paperStep){const index=state.data.papers.findIndex(p=>p.id===activePaperId);showPaper(state.data.papers[(index+Number(target.dataset.paperStep)+state.data.papers.length)%state.data.papers.length].id);}else if(target.dataset.searchPaper){closeDialog($('#searchDialog'));showPaper(target.dataset.searchPaper);}else if(target.dataset.searchTopic){state.filters.topic=target.dataset.searchTopic;closeDialog($('#searchDialog'));navigate('library');}else if(action==='search-library'){state.filters.q=$('#globalSearch').value;closeDialog($('#searchDialog'));navigate('library');}else if(action==='copy-paper'){const p=paperById(activePaperId);copyText(p?.doi?'https://doi.org/'+p.doi:p?.url||'','已复制论文来源。');}else if(action==='copy-favorite-dois'){copyText(state.data.papers.filter(p=>state.favorites.has(p.id)&&p.doi).map(p=>'https://doi.org/'+p.doi).join('\n'),'已复制收藏论文 DOI。');}else if(action==='compare-favorites'){const ids=[...state.favorites].slice(0,3);if(ids.length<2)toast('至少收藏两篇论文后再对比。');else{state.compare=new Set(ids);renderTray();showComparison();}}else if(action==='export-comparison')exportComparison();else if(action==='add-comparison'){closeDialog($('#compareDialog'));navigate('library');}else handled=false;if(handled){event.preventDefault();event.stopImmediatePropagation();}},true);document.addEventListener('change',event=>{const el=event.target;if(el.dataset.multiFilter){const key=el.dataset.multiFilter;const selected=new Set(filterValues(key));el.checked?selected.add(el.value):selected.delete(el.value);state.filters[key]=[...selected].join('|');renderResults();}if(el.id==='differencesOnly'){compareDifferences=el.checked;showComparison();}},true);document.addEventListener('submit',event=>{if(event.target.id==='librarySearchForm'){event.preventDefault();state.filters.q=$('#keywordSearch').value;renderResults();}});document.addEventListener('input',event=>{if(event.target.id==='globalSearch'){clearTimeout(globalSearchTimer);globalSearchTimer=setTimeout(renderGlobalSearch,100);}});document.addEventListener('keydown',event=>{if(event.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&!$$('dialog[open]').length){event.preventDefault();event.stopImmediatePropagation();showSearch();}if(event.key==='Escape'&&document.body.classList.contains('filters-open')){event.preventDefault();filterOpen(false);}if(event.key==='Escape')closeMobile();},true);$('#sidebar').setAttribute('aria-hidden','true');$('#mobileShade').addEventListener('click',closeMobile);}

  function parameterMarkup(p){return `<div class="params">${String(p.reproducibility||'复现参数未完整核实').split(/[；;]/).filter(Boolean).map((text,i)=>`<div><span class="mono">${num(i+1)} / METHOD & PARAMETERS</span><p>${esc(text)}</p></div>`).join('')}</div>`;}

  function renderGlobalSearch(){const q=$('#globalSearch').value.trim();const terms=q.toLowerCase().split(/\s+/).filter(Boolean);const papers=state.data.papers.filter(p=>terms.every(t=>[p.title,p.titleZh,p.question,p.mechanism,p.method,p.journal,...asArray(p.topics),...asArray(p.materials)].join(' ').toLowerCase().includes(t)));$('#globalSearchResults').innerHTML=`<div class="col"><p class="mono g">${q?'SEARCH RESULTS':'RESEARCH RECORDS'} / ${num(papers.length)}</p>${papers.length?papers.map(p=>`<button class="it" data-search-paper="${esc(p.id)}"><span><span class="mono g3">${dateText(p.date)} · ${esc(p.journal)}</span><strong>${highlight(displayTitle(p),q)}</strong><span class="en">${highlight(p.title,q)}</span></span>${icon('arrow')}</button>`).join(''):'<p class="body">没有匹配论文。试试材料、制备方法或物理机制。</p>'}<button class="btn pri" data-action="search-library">在论文库查看结果 ${icon('arrow')}</button></div><div class="col search-topics"><p class="mono g">EXPLORE BY TOPIC</p><div class="tags">${['气相生长','晶体结构','缺陷','空间微重力','相选择','Raman'].map(t=>`<button class="chip" data-search-topic="${t}">${t}</button>`).join('')}</div><p class="small">检索已收录的论文与阅读线索，不代表全网实时论文搜索。</p></div>`;}

  function renderPreservingFilters(){const open=document.body.classList.contains('filters-open'),scrollTop=$('#filterPanel')?.scrollTop||0;render();if(open&&state.view==='library'){filterOpen(true);$('#filterPanel').scrollTop=scrollTop;}}

  function saveDownload(content,mime,name){const url=URL.createObjectURL(new Blob([content],{type:mime+';charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}

  function showSearch(){if(!state.data)return;$('#globalSearch').value=state.filters.q;renderGlobalSearch();showDialog($('#searchDialog'));$('#globalSearch').focus();}

  function syncCompareUI(){$$('[data-compare]').forEach(input=>{const id=input.dataset.compare,selected=state.compare.has(id),label=input.closest('.cmp');input.checked=selected;input.setAttribute('aria-label',(selected?'移出对比：':'加入对比：')+displayTitle(paperById(id)||{}));label?.classList.toggle('on',selected);const copy=label?.querySelector('span');if(copy)copy.textContent=selected?'已加入对比':'加入对比';});$$('[data-card-id]').forEach(card=>card.classList.toggle('selected',state.compare.has(card.dataset.cardId)));}
  initializeRedesign();
  $('#brandWordmark').textContent='INSE';
  load();
})();
