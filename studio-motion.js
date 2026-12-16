(() => {
"use strict";
const reduce=matchMedia("(prefers-reduced-motion: reduce)");
const header=document.querySelector(".header"), hero=document.querySelector(".hero"), story=document.querySelector(".story");
const steps=[...document.querySelectorAll("[data-step]")], scenes=[...document.querySelectorAll(".story-image")];
let raf=0, active=-1;
function paint(){
 header.classList.toggle("scrolled",scrollY>30);
 raf=0; const max=Math.max(1,document.documentElement.scrollHeight-innerHeight);
 document.documentElement.style.setProperty("--reading",Math.min(100,Math.max(0,scrollY/max*100))+"%");
 if(hero&&!reduce.matches){const progress=Math.max(0,Math.min(1,-hero.getBoundingClientRect().top/Math.max(1,hero.offsetHeight)));hero.style.setProperty("--travel",progress);}
 if(story&&steps.length){const mobile=matchMedia("(max-width:700px)").matches, top=header.offsetHeight+(mobile?story.querySelector(".story-visual").offsetHeight:0);
 const line=top+Math.max(40,(innerHeight-top)*.45);
 let next=0;steps.forEach((el,i)=>{if(el.getBoundingClientRect().top<=line)next=i;});
 if(next!==active){active=next;scenes.forEach((el,i)=>el.classList.toggle("active",i===next));document.getElementById("scene-number").textContent="0"+(next+1)+" / 03";story.style.setProperty("--story-progress",((next+1)/steps.length*100)+"%");}}
}
function schedule(){if(!raf)raf=requestAnimationFrame(paint);}
addEventListener("scroll",schedule,{passive:true});addEventListener("resize",schedule,{passive:true});addEventListener("pageshow",schedule);schedule();
if("IntersectionObserver" in window&&!reduce.matches){const observer=new IntersectionObserver(entries=>{entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add("in");observer.unobserve(e.target);}});},{threshold:.14});document.querySelectorAll(".reveal").forEach(e=>observer.observe(e));}
const menu=document.querySelector(".mobile-nav");menu?.addEventListener("click",e=>{if(e.target.closest("a"))menu.open=false;});addEventListener("keydown",e=>{if(e.key==="Escape"&&menu?.open){menu.open=false;menu.querySelector("summary").focus();}});
const filters=document.querySelector(".filters"), groups=[...document.querySelectorAll(".price-section")];
if(filters){filters.hidden=false;filters.addEventListener("click",e=>{const button=e.target.closest("button[data-filter]");if(!button)return;const key=button.dataset.filter;filters.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));groups.forEach(g=>{g.hidden=key!=="all"&&g.dataset.group!==key;});schedule();});}
const iframe=document.getElementById("foot-view"), load=document.getElementById("model-load"), status=document.getElementById("model-status");
if(!iframe||!load||!status)return;
const zoneNames={whole:"Вся стопа",sole:"Кожа стоп",heel:"Пятка и кожа",nails:"Ногтевые пластины",bigtoe:"Большой палец",outertoes:"Маленький палец"};
const overview={yaw:55,pitch:.43,distance:1.02,side:0,front:0,up:0};
const zones={whole:overview,sole:{...overview,yaw:14,pitch:.12,distance:.80,side:.10},heel:{...overview,yaw:47,pitch:-.04,distance:.72,side:.17,front:-.06,up:-.085},nails:{...overview,yaw:150,pitch:.74,distance:.83,side:.15,front:.09,up:.13},bigtoe:{...overview,yaw:136,pitch:.78,distance:.72,side:.20,front:.12,up:.15},outertoes:{...overview,yaw:166,pitch:.69,distance:.72,side:.24,front:.12,up:.145}};
let api=null,basis=null,zone="whole",loading=false,ready=false,attempt=0,timeout=0;
function focusZone(){if(!api||!basis)return;const pose=zones[zone]||overview,{center,front,right,length}=basis;const aim=center.map((v,i)=>v+length*(pose.side*right[i]+pose.front*front[i]+(i===2?pose.up:0)));const yaw=pose.yaw*Math.PI/180,cp=Math.cos(pose.pitch),distance=length*pose.distance*Math.max(1,.98/(iframe.clientWidth/Math.max(1,iframe.clientHeight)));const eye=aim.map((v,i)=>v+distance*(i===2?Math.sin(pose.pitch):cp*(Math.cos(yaw)*front[i]+Math.sin(yaw)*right[i])));api.setCameraLookAt(eye,aim,reduce.matches?0:.75);}
function fail(id){if(id!==attempt||ready)return;clearTimeout(timeout);loading=false;iframe.hidden=true;load.disabled=false;load.textContent="Повторить загрузку 3D ↗";status.textContent="3D-модель недоступна. Цены и описание услуг доступны без неё.";}
function connect(id){if(id!==attempt)return;try{const client=new window.Sketchfab(iframe);client.init("050df1b193cb491baf1b0d186e184b2f",{autostart:1,camera:0,preload:0,transparent:0,ui_controls:1,ui_infos:0,ui_hint:0,ui_stop:0,scrollwheel:0,autospin:0,dnt:1,success(viewer){if(id!==attempt)return;api=viewer;viewer.addEventListener("viewerready",()=>{if(id!==attempt||!loading)return;viewer.setUserInteraction(true);let tries=0,prev=null,stable=0;function sample(){if(id!==attempt||!loading)return;viewer.getCameraLookAt((err,camera)=>{if(id!==attempt||!loading)return;if(err||!camera){fail(id);return;}const delta=camera.position.map((v,i)=>v-camera.target[i]),h=Math.hypot(delta[0],delta[1]),length=Math.hypot(...delta);if(!h||!length){fail(id);return;}const coords=[...camera.position,...camera.target];stable=prev&&Math.hypot(...coords.map((v,i)=>v-prev[i]))<length*.0005?stable+1:0;prev=coords;if(stable<2&&tries++<12){setTimeout(sample,160);return;}const front=[delta[0]/h,delta[1]/h,0];basis={center:camera.target,length,front,right:[-front[1],front[0],0]};ready=true;loading=false;clearTimeout(timeout);load.disabled=false;load.textContent="Вернуть ракурс ↗";status.textContent="Зона: "+zoneNames[zone]+". Модель можно вращать рукой.";focusZone();});}setTimeout(sample,700);});viewer.start();},error(){fail(id);}});}catch(e){fail(id);}}
load.addEventListener("click",()=>{if(ready){focusZone();return;}if(loading)return;loading=true;const id=++attempt;load.disabled=true;load.textContent="Загрузка модели…";status.textContent="Подключаем интерактивную модель.";iframe.hidden=false;timeout=setTimeout(()=>fail(id),18000);if(window.Sketchfab){connect(id);return;}const sdk=document.createElement("script");sdk.src="https://static.sketchfab.com/api/sketchfab-viewer-1.12.1.js";sdk.onload=()=>connect(id);sdk.onerror=()=>fail(id);document.head.append(sdk);});
document.querySelector(".prices")?.addEventListener("click",e=>{const summary=e.target.closest(".service summary");if(!summary)return;const item=summary.parentElement;requestAnimationFrame(()=>{if(!item.open)return;document.querySelectorAll(".service[open]").forEach(el=>{if(el!==item)el.open=false;});zone=item.dataset.zone||"whole";status.textContent="Выбрана зона: "+zoneNames[zone]+(ready?". Модель можно вращать рукой.":". Откройте 3D-модель для просмотра.");focusZone();schedule();});});
})();
const cover = document.querySelector(".hero");
if (cover && matchMedia("(pointer:fine)").matches) {
  cover.addEventListener("pointermove", event => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    cover.style.setProperty("--x", (event.clientX / innerWidth - .5) * 36 + "px");
    cover.style.setProperty("--y", (event.clientY / innerHeight - .5) * 20 + "px");
  });
}
