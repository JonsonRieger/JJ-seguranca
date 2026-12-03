const one=(selector,root=document)=>root.querySelector(selector);
const all=selector=>Array.from(document.querySelectorAll(selector));
const wa=text=>"https://wa.me/5521971432725?text="+encodeURIComponent(text);
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const intro=one("#intro");
let seen=false;
try {seen=sessionStorage.getItem("jj-intro")==="1";} catch {}
function dismissIntro(){
  intro.hidden=true;
  try {sessionStorage.setItem("jj-intro","1");} catch {}
}
if(!reduced.matches&&!seen&&!location.hash&&scrollY<20){intro.hidden=false;setTimeout(dismissIntro,2110);}
one("#skip-intro").addEventListener("click",dismissIntro);
window.addEventListener("wheel",dismissIntro,{once:true,passive:true});
window.addEventListener("touchmove",dismissIntro,{once:true,passive:true});
const nav=one("#nav"),menu=one(".menu-toggle");
function toggleMenu(open){
  nav.classList.toggle("open",open);menu.setAttribute("aria-expanded",String(open));
  menu.setAttribute("aria-label",open?"Fechar menu":"Abrir menu");
}
menu.addEventListener("click",()=>toggleMenu(!nav.classList.contains("open")));
nav.addEventListener("click",()=>toggleMenu(false));
document.addEventListener("click",e=>{if(!one(".header").contains(e.target))toggleMenu(false);});
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape")return;
  if(!intro.hidden)dismissIntro();
  if(nav.classList.contains("open")){toggleMenu(false);menu.focus();}
});
const services={
  cftv:["Câmeras e videomonitoramento","Acompanhe os acessos, as áreas comuns e os pontos de circulação. A equipe avalia o imóvel para definir os equipamentos e seus enquadramentos."],
  alarme:["Alarmes de segurança","Sensores e alarmes ajudam a identificar ocorrências no imóvel. O projeto considera os ambientes e a rotina de uso."],
  perimetro:["Proteção perimetral","A proteção começa nos limites do imóvel. A JJ avalia opções como cerca elétrica, concertina e telas conforme as características de cada perímetro."],
  acesso:["Controle de acesso","Organize a entrada de moradores, visitantes e equipes. Fechaduras digitais e terminais de acesso podem fazer parte de um projeto integrado."],
  portao:["Automatização de portões","O motor e a configuração de abertura precisam acompanhar o peso do portão e a frequência de uso. A JJ orienta a escolha, a instalação e os ajustes."],
  interfone:["Interfones e vídeo-porteiros","Identifique e converse com quem chega antes de liberar a entrada. A solução acompanha as necessidades de comunicação da residência ou do condomínio."]
};
const projects={
  interfone:["Instalação de interfone","Comunicação e controle de acesso na entrada do imóvel.","assets/projeto-interfone.webp"],
  portao:["Portão automático de garagem","Automatização para o acesso à garagem.","assets/projeto-portao.webp"]
};
const dialog=one("#detail-dialog"),content=one("#dialog-content");
function element(tag,text,cls){
  const node=document.createElement(tag);
  if(text)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
function openDetail(title,description,image,label){
  const body=element("div","","dialog-inner"),heading=element("h3",title);
  heading.id="dialog-title";dialog.setAttribute("aria-labelledby",heading.id);
  body.append(element("p",label,"eyebrow"),heading,element("p",description));
  content.replaceChildren();
  if(image){
    const photo=element("img","","dialog-img");photo.src=image;photo.alt=title;content.append(photo);
  }else{
    const action=element("a","Conversar sobre esta solução","button gold");
    action.href=wa("Olá! Gostaria de conversar com a JJ sobre "+title.toLowerCase()+".");
    action.target="_blank";action.rel="noopener";body.append(action);
  }
  content.append(body);dialog.showModal();
}
all("[data-service]").forEach(b=>b.addEventListener("click",()=>openDetail(...services[b.dataset.service],null,"Soluções JJ")));
all("[data-project]").forEach(b=>b.addEventListener("click",()=>openDetail(...projects[b.dataset.project],"Galeria de projetos")));
one(".dialog-close").addEventListener("click",()=>dialog.close());
dialog.addEventListener("click",e=>{
  if(e.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
});
const environments={
  residencia:["assets/acesso.webp","Entrada residencial com leitor de acesso","Veja quem chegou, converse pelo interfone e controle a abertura do portão da sua casa."],
  condominio:["assets/ambiente-condominio.webp","Ambiente condominial","Organize o acesso de moradores e visitantes e acompanhe as áreas de circulação compartilhadas."],
  comercio:["assets/ambiente-comercial.webp","Ambiente comercial","Acompanhe entradas, atendimento e movimentação no estabelecimento durante o expediente e depois do fechamento."],
  industria:["assets/ambiente-industrial.webp","Instalação industrial","Integre o controle de entrada, o monitoramento do galpão e a proteção dos limites do terreno."]
};
let requested=0;
all("[data-env]").forEach(button=>button.addEventListener("click",async()=>{
  const selection=++requested,[src,alt,description]=environments[button.dataset.env];
  all("[data-env]").forEach(b=>b.setAttribute("aria-pressed",String(button===b)));
  one("#env-text").textContent=description;
  const img=one("#environment-img"),next=new Image();next.src=src;
  try{await next.decode();}catch{return;}
  if(selection!==requested)return;
  img.src=src;img.alt=alt+", imagem ilustrativa";
  if(!reduced.matches)img.animate([{opacity:.3,transform:"scale(1.025)"},{opacity:1,transform:"scale(1)"}],{duration:600,easing:"ease-out"});
}));
const zones={
  cftv:["Videomonitoramento","Câmeras acompanham entradas e áreas de circulação."],
  acesso:["Controle de acesso","Um terminal identifica quem solicita a entrada no imóvel."],
  perimetro:["Proteção perimetral","O perímetro delimita a primeira área de proteção do projeto."]
};
all("[data-zone]").forEach(b=>b.addEventListener("click",()=>{
  all("[data-zone]").forEach(pin=>pin.setAttribute("aria-pressed",String(pin===b)));
  const [name,desc]=zones[b.dataset.zone];
  one("#zone-title").textContent=name;one("#zone-text").textContent=desc;
}));
const reviews=[
  ["Thiago Alvarenga","Novembro","A instalação foi limpa e rápida, o portão foi configurado com uma abertura e velocidade segura, sem bater.","Ci9DQUlRQUNvZENodHljRjlvT25GTGRVaEtNR1pyYkdKclFubGxkalJJTkRrdE4zYxAB"],
  ["Brener Bregua","Outubro","E o mais importante: sempre dá suporte a qualquer momento em caso de dúvidas com o equipamento","Ci9DQUlRQUNvZENodHljRjlvT2kxME1rdEJTazUyVkRCUVlYWkhTVEZOTjNoNVJGRRAB"],
  ["robson silva","Outubro","Serviço realizado conforme combinado, com atenção e compromisso. Fui atendido quando precisei e o preço foi justo. Recomendo!","Ci9DQUlRQUNvZENodHljRjlvT21NM1EwTXlZMHRTTjNGelpVMUVOSGRYV2tGRFdXYxAB"],
  ["Kamila Almeida","Setembro","Excelente atendimento e ótima instalação! Equipe atenciosa, serviço bem realizado e instalação das câmeras feita com muito cuidado e organização. Recomendo!","Ci9DQUlRQUNvZENodHljRjlvT2xwdlozY3dZVFZhUVc0M2FFSmlObDg0TFRWblZFRRAB"],
  ["Giselda Mamedes","Setembro","Portoes Eletrônicos e cameras de segurança. Atendimento Vip. Parabéns!","Ci9DQUlRQUNvZENodHljRjlvT2xaZmRWRkVlbkJKV0RGbU1FNW9SWGRZV2xoUk1uYxAB"]
];
let review=0;
function showReview(step){
  review=(review+step+reviews.length)%reviews.length;
  const [name,month,quote,id]=reviews[review];
  one("#quote").textContent=quote;
  const author=one("#review-author");author.textContent=name;
  author.href="https://www.google.com/maps/reviews/data=!4m6!14m5!1m4!2m3!1s"+id+"!2m1!1s0x9985024ee0e071:0x2cda72fd2a9e31c9";
  one("#review-date").textContent=month+" de 2026 · Google";one("#review-count").textContent=(review+1)+" / "+reviews.length;
}
showReview(0);
one("#prev-review").addEventListener("click",()=>showReview(-1));
one("#next-review").addEventListener("click",()=>showReview(1));
one("#contact-form").addEventListener("submit",event=>{
  event.preventDefault();
  const d=new FormData(event.currentTarget);
  const lines=["Olá, JJ! Gostaria de um orçamento.","Nome: "+d.get("nome").trim(),"Imóvel: "+d.get("imovel"),"Cidade: "+d.get("cidade"),"Serviço: "+d.get("servico")];
  if(d.get("telefone").trim())lines.push("WhatsApp: "+d.get("telefone").trim());
  if(d.get("necessidade").trim())lines.push("Necessidade: "+d.get("necessidade").trim());
  window.open(wa(lines.join("\n")),"_blank","noopener,noreferrer");
});
import("./cinema.js").catch(()=>{document.body.classList.remove("motion");});
