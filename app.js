
const $ = s => document.querySelector(s);
const stockBody = $("#stockTable tbody");
const partsBody = $("#partsTable tbody");

function parseInches(value){
  if(typeof value === "number") return value;
  const s = String(value).trim().replace(",", ".");
  if(!s) return NaN;
  if(s.includes(" ")){
    const [whole, frac] = s.split(/\s+/,2);
    return Number(whole) + parseInches(frac);
  }
  if(s.includes("/")){
    const [a,b] = s.split("/");
    return Number(a)/Number(b);
  }
  return Number(s);
}
function fmt(n){
  if(!Number.isFinite(n)) return "—";
  const whole = Math.floor(n + 1e-9);
  const frac = n - whole;
  const den = 16;
  let num = Math.round(frac*den);
  let w = whole;
  if(num === den){ w++; num = 0; }
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  if(num===0) return `${w}"`;
  const g=gcd(num,den);
  return `${w ? w+" " : ""}${num/g}/${den/g}"`;
}
function addStock(data={}){
  const row = $("#stockRowTemplate").content.firstElementChild.cloneNode(true);
  row.querySelector(".stock-type").value=data.type||"panel";
  row.querySelector(".stock-name").value=data.name||"";
  row.querySelector(".stock-length").value=data.length||"96";
  row.querySelector(".stock-width").value=data.width||"48";
  row.querySelector(".stock-qty").value=data.qty||1;
  row.querySelector(".delete-row").onclick=()=>row.remove();
  const sync=()=>{
    const isBoard=row.querySelector(".stock-type").value==="board";
    row.querySelector(".stock-width").disabled=isBoard;
    if(isBoard && !row.querySelector(".stock-width").value) row.querySelector(".stock-width").value="1";
  };
  row.querySelector(".stock-type").onchange=sync; sync();
  stockBody.appendChild(row);
}
function addPart(data={}){
  const row = $("#partRowTemplate").content.firstElementChild.cloneNode(true);
  row.querySelector(".part-type").value=data.type||"panel";
  row.querySelector(".part-name").value=data.name||"";
  row.querySelector(".part-length").value=data.length||"24";
  row.querySelector(".part-width").value=data.width||"12";
  row.querySelector(".part-qty").value=data.qty||1;
  row.querySelector(".part-rotate").checked=data.rotate!==false;
  row.querySelector(".part-grain").checked=!!data.grain;
  row.querySelector(".delete-row").onclick=()=>row.remove();
  const sync=()=>{
    const isBoard=row.querySelector(".part-type").value==="board";
    row.querySelector(".part-width").disabled=isBoard;
    row.querySelector(".part-rotate").disabled=isBoard;
    row.querySelector(".part-grain").disabled=isBoard;
  };
  row.querySelector(".part-type").onchange=sync; sync();
  partsBody.appendChild(row);
}
function readData(){
  const stocks=[...stockBody.rows].map(r=>({
    type:r.querySelector(".stock-type").value,
    name:r.querySelector(".stock-name").value.trim()||"Matériau",
    length:parseInches(r.querySelector(".stock-length").value),
    width:parseInches(r.querySelector(".stock-width").value),
    qty:Math.max(1,parseInt(r.querySelector(".stock-qty").value)||1)
  }));
  const parts=[...partsBody.rows].map(r=>({
    type:r.querySelector(".part-type").value,
    name:r.querySelector(".part-name").value.trim()||"Pièce",
    length:parseInches(r.querySelector(".part-length").value),
    width:parseInches(r.querySelector(".part-width").value),
    qty:Math.max(1,parseInt(r.querySelector(".part-qty").value)||1),
    rotate:r.querySelector(".part-rotate").checked,
    grain:r.querySelector(".part-grain").checked
  }));
  return {projectName:$("#projectName").value.trim()||"Projet",kerf:parseInches($("#kerf").value),stocks,parts};
}
function validate(data){
  const errors=[];
  if(!(data.kerf>=0)) errors.push("L’épaisseur de lame est invalide.");
  data.stocks.forEach((s,i)=>{
    if(!(s.length>0) || (s.type==="panel" && !(s.width>0))) errors.push(`Matériau ${i+1}: dimensions invalides.`);
  });
  data.parts.forEach((p,i)=>{
    if(!(p.length>0) || (p.type==="panel" && !(p.width>0))) errors.push(`Pièce ${i+1}: dimensions invalides.`);
  });
  return errors;
}

function expand(arr){
  const out=[];
  for(const x of arr) for(let i=0;i<x.qty;i++) out.push({...x,instance:i+1});
  return out;
}

/* 2D: placement MaxRects simplifié. Il teste les rectangles libres et les deux orientations. */
function optimizePanels(stocks, parts, kerf){
  const sheets=[];
  for(const s of expand(stocks.filter(x=>x.type==="panel"))){
    sheets.push({stock:s, free:[{x:0,y:0,w:s.length,h:s.width}], placed:[]});
  }
  const items=expand(parts.filter(x=>x.type==="panel"))
    .sort((a,b)=>(b.length*b.width)-(a.length*a.width));
  const unplaced=[];
  for(const item of items){
    let best=null;
    sheets.forEach((sheet,si)=>{
      sheet.free.forEach((fr,fi)=>{
        const orientations=[{w:item.length,h:item.width,rot:false}];
        if(item.rotate && !item.grain && Math.abs(item.length-item.width)>1e-9)
          orientations.push({w:item.width,h:item.length,rot:true});
        for(const o of orientations){
          if(o.w<=fr.w+1e-9 && o.h<=fr.h+1e-9){
            const score=(fr.w-o.w)*(fr.h-o.h);
            if(!best || score<best.score) best={si,fi,o,score};
          }
        }
      });
    });
    if(!best){unplaced.push(item);continue;}
    const sheet=sheets[best.si], fr=sheet.free.splice(best.fi,1)[0], o=best.o;
    const placed={...item,x:fr.x,y:fr.y,w:o.w,h:o.h,rot:o.rot};
    sheet.placed.push(placed);
    const rw=fr.w-o.w-kerf, bh=fr.h-o.h-kerf;
    if(rw>0) sheet.free.push({x:fr.x+o.w+kerf,y:fr.y,w:rw,h:o.h});
    if(bh>0) sheet.free.push({x:fr.x,y:fr.y+o.h+kerf,w:fr.w,h:bh});
    pruneFree(sheet.free);
  }
  return {sheets:sheets.filter(s=>s.placed.length),unplaced};
}
function pruneFree(free){
  for(let i=free.length-1;i>=0;i--){
    for(let j=0;j<free.length;j++){
      if(i===j) continue;
      const a=free[i],b=free[j];
      if(a.x>=b.x && a.y>=b.y && a.x+a.w<=b.x+b.w && a.y+a.h<=b.y+b.h){
        free.splice(i,1);break;
      }
    }
  }
}

/* 1D : optimisation exacte par recherche avec élagage.
   Pour chaque planche, l'espace consommé est la somme des pièces plus le trait
   de lame entre deux pièces. Le moteur cherche d'abord le nombre minimal de
   planches, puis la plus petite perte totale. Pour les très grands projets,
   il revient automatiquement à une heuristique rapide. */
function optimizeBoards(stocks, parts, kerf){
  const available=expand(stocks.filter(x=>x.type==="board"))
    .map((s,index)=>({stock:s,index,length:s.length}));
  const items=expand(parts.filter(x=>x.type==="board"))
    .map((p,index)=>({...p,id:index}))
    .sort((a,b)=>b.length-a.length);

  if(!items.length) return {boards:[],unplaced:[]};
  if(!available.length) return {boards:[],unplaced:items};

  const tooLong=items.filter(p=>!available.some(b=>p.length<=b.length+1e-9));
  const placeable=items.filter(p=>!tooLong.includes(p));
  if(!placeable.length) return {boards:[],unplaced:tooLong};

  // Les projets courants sont résolus exactement. Au-delà de 28 pièces,
  // l'heuristique évite de bloquer un téléphone pendant trop longtemps.
  const result=placeable.length<=28
    ? exactBoardPacking(available,placeable,kerf)
    : heuristicBoardPacking(available,placeable,kerf);

  return {boards:result.boards,unplaced:[...tooLong,...result.unplaced]};
}

function exactBoardPacking(available,items,kerf){
  const totalLength=items.reduce((s,p)=>s+p.length,0);
  const sortedBoards=[...available].sort((a,b)=>a.length-b.length);
  let best=null;

  // On teste le nombre de planches de la borne minimale jusqu'au maximum.
  const maxLen=Math.max(...sortedBoards.map(b=>b.length));
  const lower=Math.max(1,Math.ceil((totalLength+Math.max(0,items.length-1)*kerf)/(maxLen+kerf)));

  for(let count=lower;count<=sortedBoards.length;count++){
    const combos=boardCombinations(sortedBoards,count);
    for(const chosen of combos){
      const capacity=chosen.reduce((s,b)=>s+b.length,0);
      if(capacity+1e-9 < totalLength + Math.max(0,items.length-count)*kerf) continue;
      const bins=chosen.map(b=>({stock:b.stock,used:0,pieces:[]}));
      const seen=new Set();
      const solution=packItemsDFS(items,0,bins,kerf,seen);
      if(solution){
        const waste=solution.reduce((s,b)=>s+(b.stock.length-b.used),0);
        if(!best || waste<best.waste-1e-9) best={boards:cloneBins(solution),waste};
      }
    }
    if(best) return {boards:best.boards,unplaced:[]};
  }
  return heuristicBoardPacking(available,items,kerf);
}

function boardCombinations(arr,k){
  // Limite raisonnable pour les téléphones : garde d'abord les combinaisons
  // aux capacités totales les plus faibles, car elles minimisent les pertes.
  const out=[];
  function rec(start,pick){
    if(pick.length===k){out.push([...pick]);return;}
    for(let i=start;i<=arr.length-(k-pick.length);i++){
      pick.push(arr[i]);rec(i+1,pick);pick.pop();
      if(out.length>4000) return;
    }
  }
  rec(0,[]);
  return out.sort((a,b)=>a.reduce((s,x)=>s+x.length,0)-b.reduce((s,x)=>s+x.length,0));
}

function packItemsDFS(items,index,bins,kerf,seen){
  if(index===items.length) return bins;
  const key=index+"|"+bins.map(b=>(b.stock.length-b.used).toFixed(3)).sort().join(",");
  if(seen.has(key)) return null;
  seen.add(key);

  const item=items[index];
  const candidates=[];
  const duplicateRemainders=new Set();
  bins.forEach((b,bi)=>{
    const extra=item.length+(b.pieces.length?kerf:0);
    const remain=b.stock.length-b.used-extra;
    if(remain>=-1e-9){
      const signature=remain.toFixed(6);
      if(!duplicateRemainders.has(signature)){
        duplicateRemainders.add(signature);
        candidates.push({bi,extra,remain});
      }
    }
  });
  candidates.sort((a,b)=>a.remain-b.remain);

  for(const c of candidates){
    const bin=bins[c.bi];
    const oldUsed=bin.used;
    const start=bin.used+(bin.pieces.length?kerf:0);
    bin.pieces.push({...item,start});
    bin.used=start+item.length;
    const solved=packItemsDFS(items,index+1,bins,kerf,seen);
    if(solved) return solved;
    bin.pieces.pop();bin.used=oldUsed;
  }
  return null;
}

function heuristicBoardPacking(available,items,kerf){
  const boards=available.map(b=>({stock:b.stock,used:0,pieces:[]}));
  const unplaced=[];
  for(const item of items){
    let best=null;
    boards.forEach((b,bi)=>{
      const extra=item.length+(b.pieces.length?kerf:0);
      const remain=b.stock.length-b.used-extra;
      if(remain>=-1e-9 && (!best || remain<best.remain)) best={bi,remain};
    });
    if(!best){unplaced.push(item);continue;}
    const b=boards[best.bi];
    const start=b.used+(b.pieces.length?kerf:0);
    b.pieces.push({...item,start});b.used=start+item.length;
  }
  return {boards:boards.filter(b=>b.pieces.length),unplaced};
}

function cloneBins(bins){
  return bins.filter(b=>b.pieces.length).map(b=>({
    stock:b.stock,used:b.used,pieces:b.pieces.map(p=>({...p}))
  }));
}

function render(data,panelRes,boardRes){
  $("#summaryCard").classList.remove("hidden");
  $("#resultsCard").classList.remove("hidden");
  const usedPanelArea=panelRes.sheets.reduce((a,s)=>a+s.placed.reduce((x,p)=>x+p.w*p.h,0),0);
  const totalPanelArea=panelRes.sheets.reduce((a,s)=>a+s.stock.length*s.stock.width,0);
  const usedBoard=boardRes.boards.reduce((a,b)=>a+b.pieces.reduce((x,p)=>x+p.length,0),0);
  const totalBoard=boardRes.boards.reduce((a,b)=>a+b.stock.length,0);
  const totalPieces=panelRes.sheets.reduce((a,s)=>a+s.placed.length,0)+boardRes.boards.reduce((a,b)=>a+b.pieces.length,0);
  const totalUnplaced=panelRes.unplaced.length+boardRes.unplaced.length;
  const panelWaste=totalPanelArea?100*(1-usedPanelArea/totalPanelArea):0;
  const boardWaste=totalBoard?100*(1-usedBoard/totalBoard):0;
  $("#summary").innerHTML=`
    <div class="stat"><strong>${totalPieces}</strong><span>pièces placées</span></div>
    <div class="stat"><strong>${panelRes.sheets.length}</strong><span>panneaux utilisés</span></div>
    <div class="stat"><strong>${boardRes.boards.length}</strong><span>planches utilisées</span></div>
    <div class="stat"><strong>${totalUnplaced}</strong><span>pièces non placées</span></div>
    <div class="stat"><strong>${panelWaste.toFixed(1)} %</strong><span>perte estimée — panneaux</span></div>
    <div class="stat"><strong>${boardWaste.toFixed(1)} %</strong><span>perte estimée — planches</span></div>`;
  const warnings=$("#warnings"); warnings.innerHTML="";
  [...panelRes.unplaced,...boardRes.unplaced].forEach(p=>{
    const d=document.createElement("div");d.className="warning";
    d.textContent=`Impossible de placer : ${p.name} — ${fmt(p.length)}${p.type==="panel"?" × "+fmt(p.width):""}`;
    warnings.appendChild(d);
  });
  const out=$("#results");out.innerHTML="";
  panelRes.sheets.forEach((sheet,i)=>out.appendChild(renderSheet(sheet,i)));
  boardRes.boards.forEach((board,i)=>out.appendChild(renderBoard(board,i)));
}
function renderSheet(sheet,index){
  const box=document.createElement("section");box.className="material-plan";
  box.innerHTML=`<h3>Panneau ${index+1} — ${sheet.stock.name} (${fmt(sheet.stock.length)} × ${fmt(sheet.stock.width)})</h3>`;
  const wrap=document.createElement("div");wrap.className="canvas-wrap";
  const scale=Math.min(8,900/sheet.stock.length);
  const ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg");
  svg.setAttribute("width",sheet.stock.length*scale+2);
  svg.setAttribute("height",sheet.stock.width*scale+2);
  const bg=document.createElementNS(ns,"rect");
  bg.setAttribute("x",1);bg.setAttribute("y",1);
  bg.setAttribute("width",sheet.stock.length*scale);bg.setAttribute("height",sheet.stock.width*scale);
  bg.setAttribute("fill","#f3f4f6");bg.setAttribute("stroke","#111827");bg.setAttribute("stroke-width","2");
  svg.appendChild(bg);
  sheet.placed.forEach((p,idx)=>{
    const r=document.createElementNS(ns,"rect");
    r.setAttribute("x",1+p.x*scale);r.setAttribute("y",1+p.y*scale);
    r.setAttribute("width",p.w*scale);r.setAttribute("height",p.h*scale);
    r.setAttribute("fill",`hsl(${(idx*67)%360} 70% 85%)`);
    r.setAttribute("stroke","#111827");r.setAttribute("stroke-width","1");
    svg.appendChild(r);
    const t=document.createElementNS(ns,"text");
    t.setAttribute("x",1+(p.x+p.w/2)*scale);t.setAttribute("y",1+(p.y+p.h/2)*scale);
    t.setAttribute("text-anchor","middle");t.setAttribute("dominant-baseline","middle");
    t.setAttribute("font-size",Math.max(9,Math.min(14,p.w*scale/8)));
    t.textContent=p.name;
    svg.appendChild(t);
  });
  wrap.appendChild(svg);box.appendChild(wrap);
  const list=document.createElement("div");list.className="cut-list";
  list.innerHTML="<table><thead><tr><th>Pièce</th><th>Dimension placée</th><th>Position</th></tr></thead><tbody>"+
  sheet.placed.map(p=>`<tr><td>${escapeHtml(p.name)}</td><td>${fmt(p.w)} × ${fmt(p.h)}${p.rot?" (tournée)":""}</td><td>X ${fmt(p.x)}, Y ${fmt(p.y)}</td></tr>`).join("")+
  "</tbody></table><div class='legend'>Les coordonnées sont mesurées depuis le coin supérieur gauche du panneau.</div>";
  box.appendChild(list);return box;
}
function renderBoard(board,index){
  const box=document.createElement("section");box.className="material-plan";
  box.innerHTML=`<h3>Planche ${index+1} — ${board.stock.name} (${fmt(board.stock.length)})</h3>`;
  const line=document.createElement("div");line.className="board-line";
  board.pieces.forEach((p,idx)=>{
    const el=document.createElement("div");el.className="board-piece";
    el.style.left=(p.start/board.stock.length*100)+"%";
    el.style.width=(p.length/board.stock.length*100)+"%";
    el.style.background=`hsl(${(idx*67)%360} 70% 85%)`;
    el.textContent=`${p.name} ${fmt(p.length)}`;
    line.appendChild(el);
  });
  const unused=document.createElement("div");unused.className="board-unused";
  unused.style.left=(board.used/board.stock.length*100)+"%";
  unused.style.width=((board.stock.length-board.used)/board.stock.length*100)+"%";
  line.appendChild(unused);box.appendChild(line);
  const info=document.createElement("div");info.className="legend";
  info.textContent=`Utilisé : ${fmt(board.used)} — restant : ${fmt(board.stock.length-board.used)}`;
  box.appendChild(info);return box;
}
function escapeHtml(s){return s.replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));}

$("#addStockBtn").onclick=()=>addStock();
$("#addPartBtn").onclick=()=>addPart();
$("#printBtn").onclick=()=>window.print();
$("#optimizeBtn").onclick=()=>{
  const data=readData(),errors=validate(data);
  if(errors.length){alert(errors.join("\n"));return;}
  render(data,optimizePanels(data.stocks,data.parts,data.kerf),optimizeBoards(data.stocks,data.parts,data.kerf));
  document.title=`${data.projectName} — PlanDeCoupe`;
};
$("#saveBtn").onclick=()=>{
  localStorage.setItem("plandecoupe-data",JSON.stringify(readData()));
  alert("Projet sauvegardé sur cet appareil.");
};
$("#loadBtn").onclick=()=>{
  const raw=localStorage.getItem("plandecoupe-data");
  if(!raw){alert("Aucun projet sauvegardé.");return;}
  loadData(JSON.parse(raw));
};
$("#resetBtn").onclick=()=>{
  if(!confirm("Réinitialiser le projet?")) return;
  stockBody.innerHTML="";partsBody.innerHTML="";
  addStock({type:"panel",name:"Contreplaqué",length:"96",width:"48",qty:1});
  addPart({type:"panel",name:"Pièce A",length:"24",width:"12",qty:1});
  $("#summaryCard").classList.add("hidden");$("#resultsCard").classList.add("hidden");
};
function loadData(d){
  $("#projectName").value=d.projectName||"Projet";
  $("#kerf").value=d.kerf ?? "1/8";
  stockBody.innerHTML="";partsBody.innerHTML="";
  (d.stocks||[]).forEach(addStock);(d.parts||[]).forEach(addPart);
}
addStock({type:"panel",name:"Contreplaqué 3/4",length:"96",width:"48",qty:1});
addPart({type:"panel",name:"Côté",length:"24",width:"12",qty:2});
if("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(()=>{});
