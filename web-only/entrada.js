(function(){try{if(localStorage.getItem("aquipay.web.entrou")==="1"){location.replace("/entrar");}}catch(e){}})();
(function(){
var T={
pt:{titulo:"Compre, venda, contrate e trabalhe em minutos",sub:"Descarregue a nossa app",play:"Disponível no",web:"Continue na web"},
en:{titulo:"Buy, sell, hire and work in minutes",sub:"Download our app",play:"Get it on",web:"Continue on the web"},
fr:{titulo:"Achetez, vendez, recrutez et travaillez en quelques minutes",sub:"Téléchargez notre application",play:"Disponible sur",web:"Continuer sur le web"},
zh:{titulo:"几分钟内买卖、招聘、找工作",sub:"下载我们的应用",play:"在以下平台获取",web:"在网页上继续"}};
var l=null;
try{l=localStorage.getItem("aquipay.lang");}catch(e){}
if(!l)l=((navigator.languages&&navigator.languages[0])||navigator.language||"pt").slice(0,2).toLowerCase();
if(!T[l])l="pt";
function aplicar(c){
 document.documentElement.lang=c;
 document.querySelectorAll("[data-t]").forEach(function(e){e.textContent=T[c][e.getAttribute("data-t")];});
}
aplicar(l);

var KEY="aquipay.web.entrou";
var b=document.getElementById("continuar-web");
if(b)b.addEventListener("click",function(){try{localStorage.setItem(KEY,"1");}catch(e){}});
})();
