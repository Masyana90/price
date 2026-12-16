(() => {
"use strict";
const reduce=matchMedia("(prefers-reduced-motion: reduce)");
const header=document.querySelector(".header"), hero=document.querySelector(".hero"), story=document.querySelector(".story");
const journey=document.querySelector(".journey");
const steps=[...document.querySelectorAll("[data-step]")];
const controls=document.querySelector(".chapters");
const buttons=[...document.querySelectorAll(".chapters button")];
const spacious=matchMedia("(min-height:600px) and (min-width:320px)");
const clamp=n=>Math.min(1,Math.max(0,n));
let raf=0;
function paint(){
  raf=0;
  header.classList.toggle("scrolled",scrollY>30);
  const max=Math.max(1,document.documentElement.scrollHeight-innerHeight);
  document.documentElement.style.setProperty("--reading",clamp(scrollY/max)*100+"%");
  if(!journey)return;
  const enabled=spacious.matches && !reduce.matches;
  journey.classList.toggle("cinema",enabled);
  const distance=journey.offsetHeight-hero.offsetHeight;
  const phase=enabled?clamp(-journey.getBoundingClientRect().top/Math.max(1,distance))*3.45:0;
  journey.style.setProperty("--phase",phase);
  journey.style.setProperty("--wash",clamp(phase/.85));
  journey.style.setProperty("--cover",phase>.55?0:1);
  const active=enabled && phase>.55;
  journey.classList.toggle("reading",active);
  controls.hidden=!active;
  hero.inert=active;
  story.inert=enabled&&!active;
  steps.forEach((step,i)=>{
    const offset=phase-1-i;
    const selected=i===Math.min(2,Math.max(0,Math.round(phase)-1));
    step.style.setProperty("--fade",active&&selected?1:0);
    step.style.setProperty("--shift",Math.max(-1,Math.min(1,i===2?Math.min(0,offset):offset)));
    step.inert=enabled&&(!active||!selected);
    buttons[i].setAttribute("aria-current",selected?"step":"false");
  });
  hero.dispatchEvent(new Event("phasechange"));
}
function go(i){
  const top=scrollY+journey.getBoundingClientRect().top;
  scrollTo({top:top+(journey.offsetHeight-hero.offsetHeight)*(i+1)/3.45,behavior:"smooth"});
}
buttons.forEach((button,i)=>button.addEventListener("click",()=>go(i)));
document.querySelectorAll('a[href="#visit"]').forEach(link=>link.addEventListener("click",event=>{
  if(!journey.classList.contains("cinema"))return;
  event.preventDefault();go(0);
}));
reduce.addEventListener("change",schedule);
if(journey){
  paint();
  if(location.hash==="#visit"&&journey.classList.contains("cinema"))go(0);
}
function schedule(){if(!raf)raf=requestAnimationFrame(paint);}
addEventListener("scroll",schedule,{passive:true});addEventListener("resize",schedule,{passive:true});addEventListener("pageshow",schedule);schedule();
if("IntersectionObserver" in window&&!reduce.matches){const observer=new IntersectionObserver(entries=>{entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add("in");observer.unobserve(e.target);}});},{threshold:.14});document.querySelectorAll(".reveal").forEach(e=>observer.observe(e));}
// Older mobile browsers still get a short entrance without scroll hijacking.
if (!reduce.matches && "IntersectionObserver" in window && !CSS.supports("animation-timeline:view()")) {
  const enter = new IntersectionObserver(entries=>{
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("flow-in");
      enter.unobserve(entry.target);
    }
  }, {threshold:.08});
  document.querySelectorAll(".care-copy,.portrait,.bio,.faq details,.booking-grid>div,.shore img")
    .forEach(el=>enter.observe(el));
}
const menu=document.querySelector(".mobile-nav");
const menuButton=menu.querySelector("summary");
const mobileWidth=matchMedia("(max-width:950px)");
function syncMenu(){
  const open=menu.open&&mobileWidth.matches;
  menuButton.setAttribute("aria-label",open?"Закрыть меню":"Меню");
  document.querySelectorAll("main,footer").forEach(el=>el.inert=open);
}
menu.addEventListener("toggle",syncMenu);
mobileWidth.addEventListener("change",()=>{menu.open=false;syncMenu()});
addEventListener("pageshow",()=>{menu.open=false;syncMenu()});
addEventListener("keydown",e=>{
  if(e.key==="Escape"&&menu.open){menu.open=false;menuButton.focus()}
});
document.addEventListener("click",event=>{
  const link=event.target.closest("a");
  if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  if(menu.open){
    menu.open=false;
    syncMenu();
  }
  // A direct booking request should bypass the long scroll through the tour.
  if(link.getAttribute("href")!=="#booking")return;
  event.preventDefault();
  const target=document.getElementById("booking");
  if(location.hash!=="#booking")history.pushState(null,"","#booking");
  target.tabIndex=-1;
  target.focus({preventScroll:true});
  target.scrollIntoView({behavior:"instant"});
});
const filters=document.querySelector(".filters"), groups=[...document.querySelectorAll(".price-section")];
if(filters){
  filters.hidden=false;
  filters.addEventListener("click",event=>{
    const button=event.target.closest("button[data-filter]");
    if(!button)return;
    const key=button.dataset.filter;
    const list=document.querySelector(".service-layout");
    const pastStart=list.getBoundingClientRect().top<header.offsetHeight;
    filters.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
    groups.forEach(group=>{group.hidden=key!=="all"&&group.dataset.group!==key;});
    if(pastStart)list.scrollIntoView({block:"start",behavior:"instant"});
    schedule();
  });
}
const chosen=document.querySelector(".chosen");
const sample=document.querySelector(".message-sample");
const defaultSample=sample?.textContent;
const copy=document.querySelector(".copy-message");
const result=document.querySelector(".copy-result");
if(copy && navigator.clipboard?.writeText){
  copy.hidden=false;
  copy.addEventListener("click",async()=>{
    try{
      await navigator.clipboard.writeText(sample.textContent);
      result.textContent="Скопировано. Вставьте текст в мессенджер.";
    }catch{
      result.textContent="Выделите сообщение и скопируйте вручную.";
    }
  });
}
chosen?.querySelector("button").addEventListener("click",()=>{
  chosen.hidden=true;
  sample.textContent=defaultSample;
  result.textContent="";
  document.querySelector(".contact-actions a").focus();
});
document.querySelectorAll(".service").forEach(service=>{
  const link=document.createElement("a");
  link.href="#booking";
  link.textContent="Записаться на приём ↗";
  link.className="service-book";
  link.addEventListener("click",()=>{
    const title=service.querySelector("summary span").textContent;
    const price=service.querySelector("strong").textContent;
    chosen.querySelector("span").textContent=title+" · "+price;
    sample.textContent="Здравствуйте, Мария! Меня интересует услуга «"+title+"». Когда можно прийти?";
    result.textContent="";
    chosen.hidden=false;
  });
  service.append(link);
});
})();
