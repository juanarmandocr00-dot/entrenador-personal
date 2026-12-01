/* Mi Entrenador. Núcleo de la app (vistas y lógica). No contiene llaves ni secretos. */

(function(){
'use strict';
var DIAS=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
var pad=function(n){return String(n).padStart(2,'0')};
var iso=function(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
var parse=function(s){var p=s.split('-').map(Number);return new Date(p[0],p[1]-1,p[2])};
var addDays=function(d,n){var x=new Date(d);x.setDate(x.getDate()+n);return x};
var dayName=function(d){return DIAS[(d.getDay()+6)%7]};
var startIdx=function(){var i=DIAS.indexOf((S.perfil||{}).inicioSemana);return i<0?0:i};
var monday=function(d){var x=new Date(d);x.setDate(x.getDate()-((((x.getDay()+6)%7)-startIdx()+7)%7));x.setHours(0,0,0,0);return x};
var MESES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
var fmt=function(s){var d=parse(s);return d.getDate()+' '+MESES[d.getMonth()]};

var S={perfil:{},semanas:{},pesos:{},molestias:{},archivo:{}};
var db=null, sample=null, tab='hoy', busy=false, msg='', reintento=null, chat=[], draftMood=null, razon=false, lastTriage=null, drafts={}, descargas=null, acct=null, gymSearch=null, nuevaMeta={tipo:'calle',dist:null}, revisar=null, msgMeta='', bloqueo='', quitarMeta=null, marcaUi=null, discAbierta=null, ed=null, borrarPeso=null, semAbiertas={}, ED_TIT={};
var ICON={
  hoy:'<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  check:'<path d="M5 12l4 4 10-10"/><rect x="3" y="3" width="18" height="18" rx="4"/>',
  coach:'<path d="M4 5h16v11H9l-5 4z"/>',
  prog:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  perfil:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'
};
var TABS=[['hoy','Hoy'],['check','Check-in'],['coach','Coach'],['prog','Plan'],['perfil','Perfil']];

function h(tag,attrs){
  var e=document.createElement(tag);
  if(attrs){for(var k in attrs){var v=attrs[k];
    if(k==='class')e.className=v; else if(k==='text')e.textContent=v; else if(k==='style')e.style.cssText=v;
    else if(k.slice(0,2)==='on')e.addEventListener(k.slice(2),v);
    else if(v===true)e.setAttribute(k,''); else if(v!==false&&v!=null)e.setAttribute(k,v);}}
  for(var i=2;i<arguments.length;i++){var c=arguments[i];if(c==null||c===false)continue;
    if(Array.isArray(c))c.forEach(function(x){if(x)e.appendChild(x)}); else e.appendChild(typeof c==='string'?document.createTextNode(c):c);}
  return e;
}

/* ---------- datos ---------- */
function perfil(){var p=S.perfil||{};return Object.assign({libres:[],no:[],descanso:'',carga:'Normal',inicioSemana:'Lun',minutos:{},porque:'',metas:[],gym:{}},p)}
function guardar(coleccion,id,data){
  S[coleccion][id]=data; render();
  if(db){return db.doc(coleccion+'/'+id).set(data).catch(function(){msg='No se pudo guardar. Revisa tu conexión.';render()})}
  return Promise.resolve();
}
function guardarPerfil(patch){var antes=S.perfil,p=Object.assign({},perfil(),patch);S.perfil=p;if(db)db.doc('perfil/yo').set(p).catch(function(){S.perfil=antes;msg='No se pudo guardar el cambio. Revisa tu conexión e inténtalo otra vez.';render()});}
function semanaActual(){var s=S.semanas[iso(monday(new Date()))];return s&&s.dias?s:undefined}
/* ---------- configuración semanal (semanas/AAAA-MM-DD, campo config) ---------- */
var ED=window.Edicion, SW=window.Semanas, RC=window.Recuperacion;
function semIni(d){return iso(monday(d||new Date()))}
function cfgSemana(inicio){return SW.config(S.semanas,inicio||semIni(),perfil()).config}
/* perfil con las preferencias de esa semana: es lo que usa el coach */
function perfilSemana(inicio){return Object.assign({},perfil(),cfgSemana(inicio))}
function guardarCfg(inicio,c){return guardar('semanas',inicio,SW.conConfig(S.semanas[inicio],inicio,c))}
function conDias(){return Object.keys(S.semanas).filter(function(k){return S.semanas[k]&&S.semanas[k].dias})}
/* ---------- recuperación después de una carrera (recuperacion.js) ---------- */
function recSemana(inicio){return RC.semana(perfil(),inicio,startIdx(),expP())}
/* base de minutos: lo planeado en las últimas semanas antes de esta; si no hay, los minutos de la configuración */
function maxRec(inicio,rec){
  if(!rec||!rec.red)return null;
  var ws=conDias().filter(function(k){return k<inicio}).sort().slice(-3).map(function(k){return S.semanas[k].dias.reduce(function(t,d){return t+(d.tipo==='descanso'?0:(+d.min||0))},0)}).filter(function(x){return x>0});
  var base=ws.length?ws.reduce(function(a,b){return a+b},0)/ws.length:0;
  if(!base){var c=cfgSemana(inicio);base=DIAS.filter(function(d){return c.no.indexOf(d)<0}).reduce(function(t,d){return t+(c.minutos[d]||0)},0)}
  return RC.maxMin(base,rec.red);
}
function lineaRec(inicio){var r=recSemana(inicio);return r?RC.linea(r,inicio,maxRec(inicio,r)):''}
function proximaMeta(){
  var hoy=iso(new Date());
  return MT.ordenar(perfil().metas).filter(function(x){return MT.activa(x,hoy)})[0]||null;
}
function pesosOrdenados(){return Object.keys(S.pesos).sort().map(function(k){return S.pesos[k]})}

/* ---------- metas: las reglas viven en metas.js (probadas con node --test) ---------- */
var MT=window.Metas, MR=window.Marcas, FASES=MT.FASES;
function hoyS(){return iso(new Date())}
/* la experiencia escrita a mano, completada con tus marcas de correr (nunca la baja) */
function expP(){var p=perfil();return MR.expConMarcas(p.exp,p.marcas,hoyS())}
function metasP(){return perfil().metas||[]}
function metaPrincipal(){return MT.principal(metasP(),hoyS())}
function revisarMetas(metas){return MT.revisar(metas,expP(),hoyS())}
function planDe(meta){return MT.plan(meta,expP(),startIdx())}
function semanaPlan(pl,f){return RC.semanaAjustada(pl,f,perfil(),startIdx())}
function textoFase(f){var ini=iso(monday(parse(f)));return MT.textoFase(metasP(),expP(),hoyS(),f,startIdx(),{semana:semanaPlan,linea:lineaRec(ini)})}
function claveMeta(m){return MT.clave(m)}
function permitidas(){return MT.disciplinas(metasP(),hoyS())}
/* Una línea por disciplina que está en el plan de la semana (y permitida por la meta). Nunca la lista completa. */
function lineasMarcas(){var p=perfil();return planSel(semIni()).disc.map(function(k){return MR.resumen(k,(p.discExp||{})[k],(p.marcas||{})[k])}).filter(Boolean)}
function nivelDe(avisos,m){var k=claveMeta(m),l=avisos.filter(function(x){return x.clave===k});return l.some(function(x){return x.nivel==='rojo'})?'rojo':l.length?'amarillo':'verde'}

/* ---------- coach ---------- */
var REGLAS=[
 'Eres el entrenador personal de Armando (30 años, Nuevo León, México). Habla en español claro y directo.',
 'No eres médico. Ante dolor o molestia activa, baja la carga y recomienda ver a un médico deportivo o fisioterapeuta; si hay dolor fuerte, hinchazón o no puede apoyar, dile que no entrene y que acuda a un médico.',
 'Armando es supinador y corre con Adidas Duramo SL2. Ritmo de Zona 2: 7:30 por km. Quiere bajar 8 kg o más (empezó el 14 de octubre de 2026).',
 'Gimnasio: el del campo gym del perfil. Usa solo los aparatos de gym.aparatos; si esa lista no existe o está vacía, arma la rutina con aparatos básicos (peso corporal, mancuernas, barra, banco, bandas). Rutinas con tres niveles: Básica, Media y Alta.',
 'Programa solo las disciplinas que Armando eligió para la semana (correr, gym, natación, bici); el resto de los días es descanso. Si eligió los días de una disciplina, respétalos; si no, distribúyelas tú con buen espaciado. Con varias disciplinas cuida el volumen total: natación y bici en Zona 2 salvo que el plan pida otra cosa.',
 'Nunca dupliques la carga por una sesión perdida. Prioridad si hay que elegir: salida larga, luego pierna, luego brazo.',
 'La pierna solo en nivel Básica o Media si cae a menos de 48 horas de la salida larga.',
 'Dos sesiones perdidas seguidas reducen la semana. "No realizada" no es lo mismo que "Descanso".',
 'Día de sobreesfuerzo: es un día libre de su trabajo o escuela, no de ejercicio. Ahí va la salida larga o la sesión más exigente, con tope de seguridad, y el día siguiente va más ligero.',
 'Respeta los días en que no puede entrenar y los minutos disponibles de cada día. No subas el volumen semanal de golpe.',
 'En la semana previa a una carrera baja el volumen y evita sesiones nuevas o muy duras.',
 'La META PRINCIPAL manda el plan: cada semana la acerca a ella según su fase (base, desarrollo, afinación y recuperación). Las metas secundarias son de menor esfuerzo y van dentro del plan: solo baja la carga 2 o 3 días antes, sin afinación completa. Las metas en pausa no se entrenan todavía.',
 'Usa solo las DISCIPLINAS PERMITIDAS por la meta principal; nunca programes otras. En metas de montaña, las salidas van en subida o en terreno y la fuerza se enfoca en piernas.',
 'Sigue la fase del PLAN de la semana que generas: su enfoque y sus objetivos. En semana de descarga baja el volumen aunque el usuario se sienta bien. Si hubo una carrera en los últimos 10 días, empieza con días de recuperación.',
 'Si hay RIESGOS en rojo, dilo en el resumen y prioriza la salud: no subas el volumen más rápido de lo seguro para llegar a esa carrera.',
 'Si SALUD Y LESIONES dice que le duele ahora o que está volviendo de una lesión: el nivel recomendado de gym es Básica y escríbelo así; en el calentamiento usa movilidad, no cuerda ni saltos; evita impacto y lo que diga "evitar"; el nivel Alta solo con la advertencia de no usarlo hasta estar sin dolor.',
 'La salida larga nunca sube más de 10% respecto a la última semana normal, tampoco después de una descarga.'
].join('\n');

function contexto(inicio){
  var p=perfilSemana(inicio||semIni()), sem=semanaActual(), pesos=pesosOrdenados().slice(-8);
  var hoy=new Date(), lim=iso(addDays(hoy,-14));
  var mol=Object.keys(S.molestias).map(function(k){return S.molestias[k]}).filter(function(m){return m.fecha>=lim});
  var hoyI=iso(hoy), ROLES={principal:'principal',secundaria:'secundaria',pausa:'en pausa: no entrenar para ella todavía'};
  var metas=MT.ordenar(p.metas).filter(function(m){return MT.activa(m,hoyI)}).map(function(m){return {nombre:m.nombre,fecha:m.fecha,meta:MT.descripcion(m),rol:ROLES[MT.rol(m,p.metas,hoyI)],semanasRestantes:MT.semanasEntre(hoyI,m.fecha)}});
  var mp=metaPrincipal(), perm=permitidas(), riesgos=revisarMetas(p.metas||[]).map(function(x){return x.nivel+': '+x.texto});
  var recientes=(p.metas||[]).filter(function(m){var fin=m.lograda||m.fecha;return (m.lograda||m.fecha<hoyI)&&fin>=iso(addDays(hoy,-10))}).map(function(m){return m.nombre+' '+(m.lograda||m.fecha)+(m.lograda?' (lograda)':'')});
  return REGLAS+'\n\nHoy es '+DIAS[(hoy.getDay()+6)%7]+' '+iso(hoy)+'.\n'
   +'PERFIL: '+JSON.stringify({libres:p.libres,noPuedeEntrenar:p.no,diaSobreesfuerzo:p.descanso,cargaDeTrabajo:p.carga,minutosPorDia:p.minutos,gym:p.gym,porque:p.porque,carreraMasLargaTerminada:(MT.EXP.filter(function(e){return e[0]===((p.exp||{}).max||'0')})[0]||MT.EXP[0])[1]})+'\n'
   +'METAS: '+JSON.stringify(metas)+'\n'
   +'CARRERAS RECIENTES (10 días): '+JSON.stringify(recientes)+'\n'
   +'META PRINCIPAL: '+(mp?mp.nombre+' ('+MT.descripcion(mp)+') el '+mp.fecha+', faltan '+MT.semanasEntre(hoyI,mp.fecha)+' semanas. '+MT.TIPOS[MT.tipoDe(mp)].enfoque:'ninguna')+'\n'
   +'DISCIPLINAS PERMITIDAS: '+(perm?perm.join(', '):'todas (no hay meta principal)')+'\n'
   +'RIESGOS: '+JSON.stringify(riesgos)+'\n'
   +'MARCAS Y EXPERIENCIA (disciplinas de esta semana): '+(function(l){return l.length?l.join(' | '):'sin datos'})(lineasMarcas())+'\n'
   +textoFase(iso(hoy))+'\n'
   +'SEMANA ACTUAL: '+JSON.stringify(sem&&sem.dias||[])+'\n'
   +'PESOS RECIENTES: '+JSON.stringify(pesos.map(function(x){return {f:x.fecha,kg:x.kg,animo:x.animo}}))+'\n'
   +'MOLESTIAS RECIENTES: '+JSON.stringify(mol.map(function(m){return {f:m.fecha,zona:m.zona,intensidad:m.intensidad,nivel:m.nivel}}))+'\n'
   +'SALUD Y LESIONES: '+(function(sa){if(!sa)return 'sin lesiones registradas';var e=(LESION.filter(function(x){return x[0]===sa.estado})[0]||['',''])[1];return [sa.que,sa.zona,e,sa.evitar?'evitar: '+sa.evitar:''].filter(Boolean).join(' · ')})(p.salud);
}

function idsEjercicios(d){
  if(!window.Ejercicios||!d)return [];
  var ids=(d.ejercicios||[]).filter(function(i){return Ejercicios.existe(i)});
  if(!ids.length&&d.tipo==='gym'){var n=d.niveles||{};ids=Ejercicios.detectar([d.titulo,d.detalle,n.basica,n.media,n.alta].join(' '))}
  return ids.filter(function(x,i,a){return a.indexOf(x)===i}).slice(0,8);
}
function bloqueEjercicios(d){
  var ids=idsEjercicios(d);if(!ids.length)return null;
  var b=h('div',{class:'ejs'},h('h3',{text:'Cómo se hacen'}));
  ids.forEach(function(i){var f=Ejercicios.figura(i);if(f)b.appendChild(f)});
  return b;
}
var DISC=[['correr','Correr'],['gym','Gym'],['natacion','Natación'],['bici','Bici']];
/* Con meta principal solo aparecen sus disciplinas; las demás (y las propias) quedan bloqueadas. */
function discList(){var perm=permitidas();if(perm)return DISC.filter(function(d){return perm.indexOf(d[0])>=0});return DISC.concat((perfil().extras||[]).map(function(n){return ['x:'+n,n]}))}
function planSel(inicio){var q=cfgSemana(inicio).plan||{};var disc=(q.disc||[]).filter(function(x){return discList().some(function(d){return d[0]===x})});return {disc:disc.length?disc:(permitidas()||['correr','gym']),modo:q.modo==='manual'?'manual':'auto',dias:q.dias||{}}}
function textoPlan(inicio){var pl=planSel(inicio),perm=permitidas(),s=(perm?'DISCIPLINAS PERMITIDAS POR LA META PRINCIPAL: '+perm.join(', ')+'. No uses ninguna otra.\n':'')+'DISCIPLINAS ELEGIDAS PARA ESTA SEMANA: '+pl.disc.map(function(k){return k.indexOf('x:')===0?k.slice(2)+' (disciplina propia, tipo "otra"; pon su nombre al inicio del título)':k}).join(', ')+'.';
  if(pl.modo==='manual'){var o={};pl.disc.forEach(function(k){o[k]=pl.dias[k]||[]});s+=' Armando eligió los días de cada disciplina: '+JSON.stringify(o)+'. Respétalos y distribuye tú las que queden sin días.'}
  else s+=' Distribuye los días tú.';return s}
function errorCoach(e,que){var c=e&&e.code;
  if(c==='no_autorizado')return 'Esta cuenta no está autorizada para usar el coach. Quien administra la app debe agregar su ID de usuario en OWNER_USER_ID (Supabase → Edge Functions → Secrets).';
  if(c==='mfa')return 'El coach pide tu código de seguridad. Cierra sesión y entra otra vez con tu app de autenticación.';
  if(c==='origen')return 'El coach solo responde desde la dirección oficial de la app. Ábrela desde su enlace principal.';
  if(c==='not_granted')return 'Tu sesión venció. Cierra sesión y vuelve a entrar.';if(c==='rate_limited')return 'Llegaste al límite de consultas de hoy. Mañana se reinicia.';if(c==='offline')return 'No hay conexión con el coach. Revisa tu internet.';if(c==='timeout')return 'El coach tardó demasiado. Inténtalo otra vez.';if(c==='bad_json')return 'La respuesta del coach llegó incompleta. Inténtalo otra vez.';return que}
/* Aviso de error: se puede cerrar y, si aplica, reintentar. */
function avisoMsg(){
  if(!msg)return null;
  var err=!!reintento||/^(No pude|Esta cuenta|El coach|Tu sesión|Llegaste|No hay conexión|La respuesta)/.test(msg);
  if(!err)return h('div',{class:'note',role:'status',text:msg});
  var r=reintento;
  return h('div',{class:'note aviso-err',role:'alert'},h('div',{text:msg}),h('div',{class:'row',style:'margin-top:10px'},
    r?h('button',{class:'p',disabled:busy,onclick:function(){msg='';reintento=null;r()}},'Reintentar'):null,
    h('button',{onclick:function(){msg='';reintento=null;render()}},'Cerrar')));
}
function planificar(semanaIso,reajuste){
  reintento=null;
  if(!sample){msg='El coach no está disponible en esta vista.';render();return}
  busy=true;msg='Pensando tu semana. Puede tardar un minuto.';render();
  var inicio=parse(semanaIso), fechas=DIAS.map(function(_,i){var f=addDays(inicio,i);return dayName(f)+' '+iso(f)}).join(', ');
  var desde=reajuste?iso(new Date()):semanaIso;
  var prompt=contexto(semanaIso)+'\n\nTAREA: '+(reajuste?'Reajusta lo que queda de la semana desde '+desde+' inclusive, considerando las sesiones ya hechas o no realizadas.':'Genera la rutina de la semana de entrenamiento que empieza el '+dayName(inicio)+' '+semanaIso+' y termina 6 días después. Armando elige el día de inicio, no tiene que ser lunes.')
   +'\nDías de la semana: '+fechas+'.\n'+textoFase(semanaIso)+'\n'+textoPlan(semanaIso)+(window.Ejercicios?'\nEJERCICIOS CON ILUSTRACIÓN (ids): '+Ejercicios.lista.map(function(x){return x.id+' ('+x.nombre+')'}).join(', ')+'. En cada sesión de gym agrega "ejercicios":["id"] con 3 a 6 ids de esa lista, acordes a los aparatos disponibles y al grupo muscular del día; los ejercicios que no estén en la lista van solo en el texto.':'')+'\nDevuelve SOLO JSON con esta forma: {"resumen":"2 frases","dias":[{"dia":"Lun","fecha":"AAAA-MM-DD","tipo":"correr|gym|natacion|bici|otra|descanso","titulo":"corto","detalle":"qué hacer, con ritmos o ejercicios","min":0,"niveles":{"basica":"...","media":"...","alta":"..."}}]}. Incluye un objeto por cada día desde '+desde+'. Los niveles solo en sesiones de gym. Usa "descanso" para días sin entrenar.';
  sample.json(prompt,{modelTier:'default',cache:false}).then(function(r){
    var pf=perfilSemana(semanaIso), perm=permitidas(), okTipo={correr:1,gym:1,natacion:1,bici:1,otra:1,descanso:1}, rango={};
    DIAS.forEach(function(_,i){rango[iso(addDays(inicio,i))]=1});
    var cut=function(v,n){return String(v==null?'':v).slice(0,n)};
    var nuevo=(r&&Array.isArray(r.dias)?r.dias:[]).filter(function(d){return d&&typeof d.fecha==='string'&&rango[d.fecha]&&d.fecha>=desde}).map(function(d){
      var dn=dayName(parse(d.fecha)), t=okTipo[d.tipo]?d.tipo:'descanso', min=Math.max(0,Math.min(300,parseInt(d.min,10)||0)), cap=pf.minutos[dn];
      var o={dia:dn,fecha:d.fecha,tipo:t,titulo:cut(d.titulo,80),detalle:cut(d.detalle,600),min:min};
      if(perm&&o.tipo!=='descanso'&&perm.indexOf(o.tipo)<0){o.tipo='descanso';o.titulo='Descanso';o.detalle='El coach propuso una disciplina que no es parte de tu meta principal, así que este día queda de descanso.';o.min=0}
      if(pf.no.indexOf(dn)>=0||cap===0){o.tipo='descanso';o.titulo='No entrenas';o.detalle='Marcaste este día como no disponible.';o.min=0}
      else if(cap!=null&&min>cap){o.min=cap;o.detalle+=' (Ajustado a tus '+cap+' min disponibles.)'}
      if(o.tipo==='gym'&&window.Ejercicios&&Array.isArray(d.ejercicios))o.ejercicios=d.ejercicios.filter(function(i){return typeof i==='string'&&Ejercicios.existe(i)}).filter(function(x,i,a){return a.indexOf(x)===i}).slice(0,8);
      if(d.niveles&&o.tipo==='gym')o.niveles={basica:cut(d.niveles.basica,400),media:cut(d.niveles.media,400),alta:cut(d.niveles.alta,400)};
      return o});
    if(!nuevo.length)throw new Error('vacío');
    /* recuperación después de una carrera: se aplica aquí, no depende del coach */
    var rec=recSemana(semanaIso); nuevo=RC.aplicar(nuevo,rec,semanaIso,maxRec(semanaIso,rec));
    var previo=(S.semanas[semanaIso]&&S.semanas[semanaIso].dias)||[];
    var mapa={};previo.forEach(function(d){mapa[d.fecha]=d});
    nuevo.forEach(function(d){var antes=mapa[d.fecha];d.estado=(antes&&antes.estado&&!reajuste)?antes.estado:'pendiente';
      if(reajuste&&antes&&antes.estado&&antes.estado!=='pendiente'&&d.fecha<desde)d=antes; mapa[d.fecha]=d});
    var dias=DIAS.map(function(_,i){var f=iso(addDays(inicio,i));return mapa[f]}).filter(Boolean);
    busy=false;msg='';
    var doc=Object.assign({},S.semanas[semanaIso],{inicio:semanaIso,dias:dias,resumen:r.resumen||'',generada:Date.now(),config:SW.limpiar(cfgSemana(semanaIso))});
    if(rec&&rec.k)doc.recup=rec.motivo;else delete doc.recup;
    return guardar('semanas',semanaIso,doc);
  }).catch(function(e){busy=false;msg=errorCoach(e,'No pude generar la semana. Inténtalo otra vez.');reintento=function(){planificar(semanaIso,reajuste)};render()});
}

function enviarChat(texto,reenvio){
  if(!sample||!texto.trim())return;
  reintento=null;
  if(!reenvio){if(chat.length&&chat[chat.length-1].fallo)chat.pop();chat.push({role:'user',content:texto})}
  chat[chat.length-1].fallo=false;busy=true;render();
  var rec=chat.slice(-9).map(function(t){return {role:t.role,content:t.content}});var turnos=rec.map(function(t,i){return i===0?{role:'user',content:contexto()+'\n\nPREGUNTA: '+t.content}:t});
  sample(turnos,{modelTier:'default',cache:false}).then(function(r){chat.push({role:'assistant',content:r.text});busy=false;render()})
   .catch(function(e){chat[chat.length-1].fallo=true;busy=false;msg=errorCoach(e,'No pude responder. Inténtalo otra vez.');reintento=function(){enviarChat(texto,true)};render()});
}

/* ---------- vistas ---------- */
function cuenta(meta){var d=Math.round((parse(meta.fecha)-parse(iso(new Date())))/864e5);return d}

function vistaHoy(){
  var out=[], meta=proximaMeta(), sem=semanaActual(), hoyIso=iso(new Date()), p=perfil();
  var n=meta?cuenta(meta):null, semanaCarrera=meta&&n<=7;
  /* la carrera solo es protagonista en su semana; el resto del tiempo manda el entreno de hoy */
  if(semanaCarrera)out.push(h('div',{class:'race'},h('div',{class:'kicker',text:'Semana de carrera'}),h('div',{class:'row sp'},h('div',null,h('div',{class:'big',text:n===0?'Hoy':String(n)}),h('div',{class:'small',text:n===0?'':(n===1?'día':'días')})),h('div',{style:'text-align:right'},h('h3',{text:meta.nombre}),h('div',{class:'small',text:fmt(meta.fecha)})))));
  var lim3=iso(addDays(new Date(),-3)), mr=Object.keys(S.molestias).map(function(k){return S.molestias[k]}).filter(function(m){return m.fecha>=lim3&&(m.nivel==='urgente'||m.nivel==='pronto')});
  if(mr.length){var urg=mr.some(function(m){return m.nivel==='urgente'}), zs=mr.map(function(m){return m.zona}).filter(function(z,i,a){return a.indexOf(z)===i}).join(', ');
    out.push(h('div',{class:urg?'alert':'note'},h('b',{text:urg?'Molestia urgente reciente. ':'Molestia reciente. '}),(urg?'No entrenes hasta que te revise un médico. ':'Baja la carga y evita impacto. ')+'Zona: '+zs+'.'))}
  if(revisarMetas(p.metas||[]).some(function(x){return x.nivel==='rojo'}))out.push(h('div',{class:'alert'},h('b',{text:'Tu plan de carreras tiene un riesgo alto. '}),'El coach va a priorizar tu salud. ',h('button',{class:'link',onclick:function(){tab='prog';render();window.scrollTo(0,0)}},'Revisar metas')));
  var cH=cfgSemana(semIni());if(!cH.libres.length&&!cH.no.length&&!cH.descanso){out.push(h('div',{class:'note'},'Aún no me dices tus días libres. ',h('button',{class:'chip',style:'margin-left:4px',onclick:function(){tab='perfil';render()}},'Configurar')))}
  var hoyDia=sem&&sem.dias.find(function(d){return d.fecha===hoyIso});
  if(hoyDia){
    var desc=hoyDia.tipo==='descanso';
    var c=h('div',{class:'hero t-'+hoyDia.tipo},
      h('div',{class:'row sp'},h('div',{class:'kicker',text:'Hoy · '+hoyDia.dia+' '+fmt(hoyDia.fecha)}),desc?null:estadoPill(hoyDia)),
      h('h2',{class:'hero-t',text:hoyDia.titulo}),
      hoyDia.detalle?h('p',{class:'mut',text:hoyDia.detalle}):null,
      hoyDia.min?h('div',{class:'small mut',text:hoyDia.min+' min · '+nombreTipo(hoyDia.tipo)}):desc?h('div',{class:'small mut',text:'Recupera. También es parte del plan.'}):null);
    var ebh=bloqueEjercicios(hoyDia);if(ebh)c.appendChild(h('details',null,h('summary',null,h('span',{class:'t',text:'Ver cómo se hacen los ejercicios'})),ebh));
    if(!desc&&hoyDia.estado==='pendiente'){
      c.appendChild(h('div',{class:'row'},h('button',{class:'p',onclick:function(){marcar(hoyDia.fecha,'hecha')}},'Hecha'),h('button',{onclick:function(){razon=!razon;render()}},'Hoy no pude')));
      if(razon){c.appendChild(h('div',{class:'row'},['Trabajo','Cansancio','Dolor','Clima','Otra'].map(function(m){return h('button',{class:'chip',onclick:function(){razon=false;marcar(hoyDia.fecha,'no_realizada',m);if(m==='Dolor'){tab='check';render()}}},m)})))}
    }
    if(hoyDia.estado==='no_realizada'){c.appendChild(h('p',{class:'small mut',text:'Quedó como no realizada'+(hoyDia.motivo?' ('+hoyDia.motivo+')':'')+'. No se duplica en otro día.'}));
      c.appendChild(h('button',{onclick:function(){planificar(iso(monday(new Date())),true)},disabled:busy},'Reajustar el resto de la semana'))}
    out.push(c);
  } else out.push(h('div',{class:'hero'},h('div',{class:'kicker',text:'Hoy · '+dayName(new Date())+' '+fmt(hoyIso)}),h('h2',{class:'hero-t',text:'Tu semana aún no está lista'}),h('p',{class:'mut',text:'Elige abajo qué vas a entrenar y genera tu semana.'})));
  var mpH=metaPrincipal(), plH=mpH&&planDe(mpH), swH=plH&&semanaPlan(plH,hoyIso), recH=MT.recuperacion(p.metas||[],hoyIso);
  function irPlan(){tab='prog';render();window.scrollTo(0,0)}
  var recHoy=recSemana(semIni());
  if(recHoy&&recHoy.k)out.push(h('button',{class:'fase-hoy',onclick:irPlan},h('span',{class:'kicker',text:recHoy.k===1?'Semana de recuperación':'Regreso gradual'}),h('span',null,h('b',{text:recHoy.motivo}),' · '+recHoy.red+'% menos volumen, sin ritmos rápidos.')));
  else if(recH)out.push(h('button',{class:'fase-hoy',onclick:irPlan},h('span',{class:'kicker',text:'Recuperación · semana '+recH.k+' de '+recH.R}),h('span',null,'Después de ',h('b',{text:recH.meta.nombre}),'. Todo suave esta semana.')));
  else if(swH&&!swH.pre&&!swH.carrera)out.push(h('button',{class:'fase-hoy',onclick:irPlan},h('span',{class:'kicker',text:'Semana '+swH.k+' de '+plH.L}),h('span',null,h('b',{text:FASES[swH.fase].t+(swH.desc?' · descarga':'')}),swH.km?' · salida larga '+swH.km+' km':'')));
  if(meta&&!semanaCarrera){var mp=metaPrincipal();
    out.push(h('div',{class:'race-mini'},h('div',{class:'race-n'},h('span',{class:'num',text:String(n)}),h('span',{class:'small mut',text:n===1?'día':'días'})),
      h('div',{class:'race-i'},h('b',{text:meta.nombre}),h('div',{class:'small mut',text:fmt(meta.fecha)+(mp&&claveMeta(mp)===claveMeta(meta)?' · meta principal':'')}))))}
  else if(!meta)out.push(h('div',{class:'race-mini'},h('div',{class:'race-i'},h('b',{text:'Sin carreras próximas'}),h('div',{class:'small mut',text:'Una meta le da dirección a tus semanas.'})),h('button',{class:'chip',onclick:function(){tab='prog';render();window.scrollTo(0,0)}},'Agregar meta')))
  /* meta con fecha pasada: confirmar si se hizo para activar la recuperación */
  MT.ordenar(p.metas).filter(function(m){return !m.lograda&&!m.noHecha&&m.fecha<hoyIso&&m.fecha>=iso(addDays(new Date(),-21))}).slice(-1).forEach(function(m){var k=MT.clave(m);
    out.push(h('div',{class:'note'},h('b',{text:'¿Hiciste tu '+m.nombre+' del '+fmt(m.fecha)+'? '}),'Registra tu resultado y ajusto la recuperación.',
      h('div',{class:'row',style:'margin-top:10px'},h('button',{class:'p',onclick:function(){tab='prog';edAbrir('logro:'+k,{fecha:m.fecha,tiempo:'',sent:0},'el resultado de '+m.nombre);window.scrollTo(0,0)}},'Sí, registrar resultado'),
        h('button',{onclick:function(){guardarPerfil({metas:(perfil().metas||[]).map(function(x){return MT.clave(x)===k?Object.assign({},x,{noHecha:true}):x})});render()}},'No la hice'))))});
  out.push(vistaSemana(sem));
  var av=avisoMsg();if(av)out.push(av);
  return out;
}
var TIPOS={correr:'Correr',gym:'Gym',natacion:'Natación',bici:'Bici',otra:'Otra',descanso:'Descanso'};
function nombreTipo(t){return TIPOS[t]||'Otra'}
function marcador(d,hoyIso){
  if(d.estado==='hecha')return h('span',{class:'st ok',title:'Hecha'},'✓',h('span',{class:'sr',text:'Hecha'}));
  if(d.estado==='no_realizada')return h('span',{class:'st bad',title:'No realizada'},'✕',h('span',{class:'sr',text:'No realizada'}));
  if(d.fecha===hoyIso&&d.tipo!=='descanso')return h('span',{class:'pill acc',text:'Hoy'});
  return null;
}
/* tira de 7 días: color = disciplina, relleno = hecha, ✕ = no realizada; el texto de cada día lo dice también */
function tiraSemana(sem,hoyIso){
  var tipos=[];
  var t=h('div',{class:'tira',role:'list','aria-label':'Resumen de la semana'},sem.dias.map(function(d){
    if(d.tipo!=='descanso'&&tipos.indexOf(d.tipo)<0)tipos.push(d.tipo);
    var est=d.tipo==='descanso'?'descanso':d.estado==='hecha'?'hecha':d.estado==='no_realizada'?'no realizada':'pendiente';
    return h('div',{class:'td t-'+d.tipo+' e-'+(d.estado||'pendiente')+(d.fecha===hoyIso?' hoy':''),role:'listitem','aria-label':d.dia+': '+(d.tipo==='descanso'?'descanso':d.titulo+', '+est),title:d.dia+' · '+d.titulo},
      h('span',{class:'td-l',text:d.dia.charAt(0)}),h('span',{class:'td-p'},d.estado==='no_realizada'?'✕':''));
  }));
  var ley=h('div',{class:'leyenda small mut'},tipos.map(function(k){return h('span',{class:'t-'+k},h('i'),nombreTipo(k))}));
  return h('div',null,t,ley);
}
function estadoPill(d){
  if(d.tipo==='descanso')return h('span',{class:'pill',text:'Descanso'});
  if(d.estado==='hecha')return h('span',{class:'pill ok',text:'Hecha'});
  if(d.estado==='no_realizada')return h('span',{class:'pill bad',text:'No realizada'});
  return h('span',{class:'pill acc',text:'Pendiente'});
}
function marcar(fecha,estado,motivo){
  var k=iso(monday(parse(fecha))), sem=S.semanas[k]; if(!sem||!sem.dias)return;
  var dias=sem.dias.map(function(d){return d.fecha===fecha?Object.assign({},d,{estado:estado,motivo:motivo||''}):d});
  guardar('semanas',k,Object.assign({},sem,{dias:dias}));
}
function selectorSemana(){
  var ini=semIni(), pl=planSel(ini), cf=cfgSemana(ini), box=h('div',{style:'display:flex;flex-direction:column;gap:10px'});
  var perm=permitidas(), mpS=metaPrincipal();
  box.appendChild(h('div',{class:'small mut',text:'¿Qué entrenas esta semana? ('+SW.titulo(ini)+'. La próxima copia esto si no la cambias en Perfil.)'}));
  box.appendChild(h('div',{class:'row'},discList().map(function(x){return h('button',{class:'chip','aria-pressed':String(pl.disc.indexOf(x[0])>=0),onclick:function(){var d=toggle(pl.disc,x[0]);if(!d.length)return;guardarCfg(ini,Object.assign({},cf,{plan:Object.assign({},pl,{disc:d})}))}},x[1])})));
  box.appendChild(h('div',{class:'row'},[['auto','Días automáticos'],['manual','Elegir los días']].map(function(m){return h('button',{class:'chip','aria-pressed':String(pl.modo===m[0]),onclick:function(){guardarCfg(ini,Object.assign({},cf,{plan:Object.assign({},pl,{modo:m[0]})}))}},m[1])})));
  if(pl.modo==='manual')discList().filter(function(x){return pl.disc.indexOf(x[0])>=0}).forEach(function(x){
    box.appendChild(grupo('Días de '+x[1].toLowerCase(),'',pl.dias[x[0]]||[],function(d){var dd=Object.assign({},pl.dias);dd[x[0]]=toggle(dd[x[0]]||[],d);guardarCfg(ini,Object.assign({},cf,{plan:Object.assign({},pl,{dias:dd})}))}))});
  if(perm){box.appendChild(h('p',{class:'small mut',text:'Tu meta principal ('+mpS.nombre+') usa: '+discList().map(function(d){return d[1]}).join(', ')+'. Las demás disciplinas están bloqueadas hasta que la termines.'}));return box}
  var ext=perfil().extras||[], nx=h('input',{type:'text',id:'dx',maxlength:'30',placeholder:'Otra disciplina (ej. yoga, remo)'});
  function agregarDisc(){var v=nx.value.trim();if(!v||ext.length>=6||ext.some(function(e){return e.toLowerCase()===v.toLowerCase()})||DISC.some(function(d){return d[1].toLowerCase()===v.toLowerCase()}))return;nx.value='';drafts.dx='';guardarPerfil({extras:ext.concat([v])});guardarCfg(ini,Object.assign({},cf,{plan:Object.assign({},pl,{disc:pl.disc.concat(['x:'+v])})}))}
  nx.addEventListener('keydown',function(ev){if(ev.key==='Enter'){ev.preventDefault();agregarDisc()}});
  box.appendChild(h('div',{class:'row'},nx,h('button',{onclick:agregarDisc},'Agregar disciplina')));
  if(ext.length)box.appendChild(h('div',{class:'row'},ext.map(function(n){return h('button',{class:'link','aria-label':'Quitar '+n,onclick:function(){var k='x:'+n,dd=Object.assign({},pl.dias);delete dd[k];guardarPerfil({extras:ext.filter(function(e){return e!==n})});guardarCfg(ini,Object.assign({},cf,{plan:Object.assign({},pl,{disc:pl.disc.filter(function(x){return x!==k}).length?pl.disc.filter(function(x){return x!==k}):['correr'],dias:dd})}))}},'Quitar '+n)})));
  return box;
}
function vistaSemana(sem){
  var lunes=iso(monday(new Date())), sig=iso(addDays(monday(new Date()),7));
  var c=h('div',{class:'card'},h('div',{class:'row sp'},h('h2',{text:'Mi semana'}),sem?h('span',{class:'small mut',text:sem.dias.filter(function(d){return d.estado==='hecha'}).length+' de '+sem.dias.filter(function(d){return d.tipo!=='descanso'}).length+' hechas'}):null));
  if(sem){
    var p=perfilSemana(sem.inicio), hoyIso=iso(new Date()), recS=recSemana(sem.inicio);
    if(recS&&recS.k)c.appendChild(h('p',{class:'pill acc rec-pill',text:recS.motivo}));
    c.appendChild(tiraSemana(sem,hoyIso));
    if(sem.resumen)c.appendChild(h('p',{class:'small mut',text:sem.resumen}));
    sem.dias.forEach(function(d){
      var det=h('details',null,h('summary',{class:'t-'+d.tipo+(d.fecha===hoyIso?' es-hoy':'')+(d.tipo==='descanso'?' es-desc':'')},h('span',{class:'d',text:d.dia}),h('span',{class:'t'},h('div',{style:'font-weight:600',text:d.titulo}),h('div',{class:'small mut',text:fmt(d.fecha)+(d.tipo!=='descanso'?' · '+nombreTipo(d.tipo):'')+(d.min?' · '+d.min+' min':'')+(d.fecha===p.descanso||d.dia===p.descanso?' · sobreesfuerzo':'')})),marcador(d,hoyIso)));
      det.appendChild(h('p',{class:'small',text:d.detalle}));
      if(d.niveles){var ns=nivelSugerido(d.fecha);
        if(ns)det.appendChild(h('p',{class:'small niv-rec',text:'Te toca Básica porque '+ns.porque+'. Media y Alta, solo cuando lleves 2 semanas sin dolor.'}));
        det.appendChild(h('div',{class:'niv'},[['basica','Básica'],['media','Media'],['alta','Alta']].map(function(n){return d.niveles[n[0]]?h('div',{class:ns&&n[0]==='basica'?'rec':ns?'no-rec':''},h('b',{text:n[1]+(ns&&n[0]==='basica'?' (recomendada)':'')+': '}),d.niveles[n[0]]):null})))}
      var eb=bloqueEjercicios(d);if(eb)det.appendChild(eb);
      c.appendChild(det);
    });
  } else c.appendChild(h('p',{class:'mut small',text:'Todavía no hay rutina para esta semana.'}));
  c.appendChild(selectorSemana());
  c.appendChild(h('div',{class:'row'},
    h('button',{class:'p',disabled:busy||!sample,onclick:function(){planificar(lunes,false)}},sem?'Regenerar esta semana':'Generar esta semana'),
    h('button',{class:'link',disabled:busy||!sample,onclick:function(){planificar(sig,false)}},'Generar la semana que sigue ('+fmt(sig)+')')));
  if(!sample)c.appendChild(h('p',{class:'small mut',text:'El coach necesita abrir la página dentro de Claude.'}));
  return c;
}

var ANIMOS=['Sin energía','Flojera','Normal','Con ganas','Muy animado'];
var FRASES=['Hoy cuenta aunque sea poco. Baja la carga y cumple lo básico.','Empieza suave. A los diez minutos decides si sigues.','Un día normal también construye. Haz tu sesión.','Aprovecha las ganas, pero respeta el plan.','Buen día para empujar. Hazlo con cabeza y no te pases.'];
function vistaCheck(){
  var hoyIso=iso(new Date()), fSel=(drafts.fechaCk&&drafts.fechaCk<=hoyIso)?drafts.fechaCk:hoyIso, reg=S.pesos[fSel], p=perfil();
  var fecha=h('input',{type:'date',id:'fechaCk',max:hoyIso,value:fSel});
  fecha.addEventListener('change',function(){if(!fecha.value||fecha.value>hoyIso)return;drafts.fechaCk=fecha.value;delete drafts.kg;delete drafts.nota;draftMood=null;render()});
  var kg=h('input',{type:'number',id:'kg',step:'0.1',min:'30',max:'250',inputmode:'decimal',placeholder:'Ej. 92.4',value:reg&&reg.kg||''});
  var nota=h('input',{type:'text',id:'nota',maxlength:'200',placeholder:'Cómo dormiste, cómo te sientes',value:reg&&reg.nota||''});
  var animo=draftMood!=null?draftMood:(reg&&reg.animo!=null?reg.animo:null);
  var moods=h('div',{class:'moods',role:'group','aria-label':'Ánimo'},ANIMOS.map(function(a,i){return h('button',{'aria-pressed':String(animo===i),onclick:function(){draftMood=i;render()}},a)}));
  var out=[h('div',{class:'card hi'},h('h2',{text:'Check-in · '+fmt(fSel)}),
    h('label',{for:'fechaCk'},'Fecha',fecha),
    h('label',{for:'kg'},'Peso (kg)',kg),h('div',null,h('div',{class:'small mut',style:'margin-bottom:6px',text:'Ánimo'}),moods),
    animo!=null?h('div',{class:'ok-box'},p.porque&&animo<=1?'Recuerda tu porqué: '+p.porque:FRASES[animo]):null,
    h('label',{for:'nota'},'Nota',nota),
    h('button',{class:'p',onclick:function(){var v=parseFloat(kg.value);var vOk=v>=30&&v<=250;if(!vOk&&animo==null){msg='Escribe tu peso (entre 30 y 250 kg) o elige tu ánimo.';render();return}
      msg='';draftMood=null;guardar('pesos',fSel,{fecha:fSel,kg:vOk?v:((reg&&reg.kg)||null),animo:animo,nota:nota.value.trim().slice(0,200)})}},'Guardar check-in'),
    reg?h('div',{class:'small mut',text:'Guardado'+(reg.kg?': '+reg.kg+' kg':'')}):null)];
  out.push(vistaMolestia());
  var av=avisoMsg();if(av)out.push(av);
  return out;
}
var LESION=[['actual','Me duele ahora'],['regreso','Estoy volviendo'],['sano','Ya sanó']];
/* Nivel de gym recomendado: Básica si hay lesión activa o en regreso, molestia reciente o semana de recuperación. */
function nivelSugerido(fecha){
  var sa=perfil().salud, lim=iso(addDays(new Date(),-14)), r=[];
  if(sa&&(sa.estado==='actual'||sa.estado==='regreso'))r.push('vuelves de '+(sa.que||'una lesión'+(sa.zona?' en '+sa.zona.toLowerCase():'')));
  var mol=Object.keys(S.molestias).map(function(k){return S.molestias[k]}).filter(function(m){return m.fecha>=lim&&m.nivel!=='observa'});
  if(mol.length)r.push('tuviste una molestia en '+mol[mol.length-1].zona.toLowerCase()+' hace poco');
  var rc=fecha&&recSemana(semIni(new Date(fecha+'T12:00')));if(rc&&rc.k)r.push('es semana de recuperación');
  return r.length?{nivel:'basica',porque:r.join(' y ')}:null;
}
var ZONAS={'Pie':'podólogo o médico deportivo (eres supinador)','Tobillo':'médico deportivo o fisioterapeuta','Espinilla':'podólogo o médico deportivo (revisa tu pisada)','Pantorrilla':'médico deportivo o fisioterapeuta','Rodilla':'ortopedista deportivo o fisioterapeuta','Muslo':'fisioterapeuta deportivo','Cadera':'ortopedista deportivo o fisioterapeuta','Espalda baja':'fisioterapeuta o médico','Otra':'médico deportivo'};
function vistaMolestia(){
  /* sin valores por defecto: nada de "Pie, 4" si no te duele nada */
  var zona=h('select',{id:'zona'},[h('option',{value:'',text:'Elige dónde'})].concat(Object.keys(ZONAS).map(function(z){return h('option',{value:z,text:z})})));
  var inten=h('input',{type:'range',id:'int',min:'1',max:'10',value:'1','data-ed':'1'}), tocado=false, aviso=h('p',{class:'small',role:'status',style:'color:var(--warn)'});
  var val=h('span',{class:'pill',text:'Muévelo'});inten.addEventListener('input',function(){tocado=true;val.textContent=inten.value});
  var cks=[['hin','Hay hinchazón'],['apo','No puedo apoyar o caminar bien'],['noc','Duele en reposo o de noche']].map(function(x){var i=h('input',{type:'checkbox',id:x[0],style:'width:22px;height:22px'});return {id:x[0],i:i,l:h('label',{for:x[0],style:'flex-direction:row;align-items:center;gap:10px;min-height:44px;font-size:14px;color:var(--fg)'},i,x[1])}});
  var c=h('div',{class:'card'},h('h2',{text:'Molestia o dolor'}),h('label',{for:'zona'},'Dónde',zona),h('label',{for:'int'},h('span',{class:'row sp'},'Intensidad (1 a 10)',val),inten),cks.map(function(x){return x.l}),
    h('button',{onclick:function(){
      var z=zona.value,n=parseInt(inten.value,10),hin=cks[0].i.checked,apo=cks[1].i.checked,noc=cks[2].i.checked,nivel,txt;
      if(!z||!tocado){aviso.textContent=!z?'Elige dónde te duele.':'Mueve la barra para decir qué tanto duele.';return}
      if(apo||n>=8||(hin&&n>=5)){nivel='urgente';txt='No entrenes. Acude hoy a urgencias o con un médico.'}
      else if(n>=5||noc||hin){nivel='pronto';txt='Pide cita pronto con '+ZONAS[z]+'. Baja la carga y evita impacto hasta que te revisen.'}
      else{nivel='observa';txt='Obsérvalo 48 horas. Baja el impacto y la intensidad. Si empeora o no cede, ve con '+ZONAS[z]+'.'}
      lastTriage={nivel:nivel,txt:txt};
      var id=String(Date.now());guardar('molestias',id,{fecha:iso(new Date()),zona:z,intensidad:n,nivel:nivel,hinchazon:hin,noApoya:apo,noche:noc});
    }},'Evaluar'),aviso);
  if(lastTriage)c.appendChild(h('div',{class:lastTriage.nivel==='urgente'?'alert':(lastTriage.nivel==='pronto'?'note':'ok-box')},h('b',{text:lastTriage.nivel==='urgente'?'Urgente. ':(lastTriage.nivel==='pronto'?'Consulta pronto. ':'Observa. ')}),lastTriage.txt));
  c.appendChild(h('p',{class:'small mut',text:'Solo llénalo si algo te duele. Es orientación, no un diagnóstico, y no sustituye a un médico o fisioterapeuta. Si hay hinchazón, dolor en reposo o no puedes apoyar, no entrenes y busca atención. El coach toma en cuenta tus molestias de los últimos 14 días.'}));
  return c;
}

function vistaCoach(){
  var inp=h('input',{type:'text',id:'q',placeholder:'Pregúntale a tu entrenador'});
  var enviar=function(){var t=inp.value;inp.value='';drafts.q='';enviarChat(t)};
  inp.addEventListener('keydown',function(e){if(e.key==='Enter')enviar()});
  var log=h('div',{class:'chat'},chat.map(function(m){return h('div',{class:'msg '+(m.role==='user'?'u':'a')+(m.fallo?' fallo':''),text:m.content+(m.fallo?'\n(No se envió. Usa Reintentar abajo.)':'')})}),busy?h('div',{class:'msg a mut',text:'Pensando...'}):null);
  var c=h('div',{class:'card hi'},h('h2',{text:'Coach'}),
    chat.length?log:h('p',{class:'mut small',text:'Es una IA (Claude). Conoce tu perfil, tus metas, tu semana, tus pesos, tus lesiones y tus molestias recientes. No sustituye a un médico.'}),
    h('div',{class:'row'},[metaPrincipal()?'¿Cómo voy para mi '+metaPrincipal().nombre+'?':'¿Qué me toca hoy?','Hoy me siento cansado, ¿qué hago?','¿Cuándo cambio los tenis?'].map(function(q){return h('button',{class:'chip',disabled:busy||!sample,onclick:function(){enviarChat(q)}},q)})),
    h('div',{class:'row',style:'flex-wrap:nowrap'},h('div',{style:'flex:1;min-width:0'},inp),h('button',{class:'p',disabled:busy||!sample,onclick:enviar},'Enviar')));
  if(!sample)c.appendChild(h('p',{class:'small mut',text:'El coach necesita abrir la página dentro de Claude.'}));
  var out=[c];var av=avisoMsg();if(av)out.push(av);return out;
}

function vistaProg(){
  var p=perfil(), pesos=pesosOrdenados().filter(function(x){return x.kg}), out=[tarjetaPlan(),tarjetaMetas(p),tarjetaExperiencia(p),tarjetaMarcas(p),tarjetaMinutos()];
  var c=h('div',{class:'card'},h('h2',{text:'Peso'}));
  if(pesos.length){
    var primero=pesos[0].kg, ultimo=pesos[pesos.length-1].kg, dif=ultimo-primero;
    c.appendChild(h('div',{class:'row sp'},h('div',null,h('div',{class:'big',text:ultimo.toFixed(1)}),h('div',{class:'small mut',text:'kg, último registro'})),h('div',{style:'text-align:right'},h('div',{style:'font-weight:800;font-size:22px;color:'+(dif<=0?'var(--ok)':'var(--warn)'),text:(dif>0?'+':'')+dif.toFixed(1)+' kg'}),h('div',{class:'small mut',text:'desde '+fmt(pesos[0].fecha)}))));
    var meta=primero-8, falta=ultimo-meta;
    c.appendChild(h('div',{class:'small mut',text:'Meta de al menos 8 kg: '+meta.toFixed(1)+' kg. '+(falta>0?'Faltan '+falta.toFixed(1)+' kg.':'Meta alcanzada.')}));
    c.appendChild(grafica(pesos,meta));
  } else c.appendChild(h('p',{class:'mut small',text:'Agrega tu primer peso con el botón de abajo o en Check-in.'}));
  var idN='peso:nuevo', prN=edPregunta(idN);if(prN)c.appendChild(prN);
  if(edita(idN))c.appendChild(formPeso(idN,null));
  else c.appendChild(h('button',{class:'p',onclick:function(){borrarPeso=null;edAbrir(idN,{fecha:hoyS(),kg:''},'el peso nuevo')}},'Agregar peso'));
  out.push(c);
  var reg=Object.keys(S.pesos).sort().reverse().slice(0,10);
  if(reg.length){var lc=h('div',{class:'card'},h('h2',{text:'Registros recientes'}));
    reg.forEach(function(k){var x=S.pesos[k], id='peso:'+k, pr=edPregunta(id);
      if(pr)lc.appendChild(pr);
      if(edita(id)){lc.appendChild(formPeso(id,k));return}
      lc.appendChild(h('div',{class:'row sp reg'},h('span',null,h('b',{text:fmt(x.fecha)}),x.kg?' · '+x.kg+' kg':'',x.animo!=null?' · '+ANIMOS[x.animo]:''),
        h('span',{class:'row'},h('button',{class:'chip sm','aria-label':'Editar el peso del '+fmt(x.fecha),onclick:function(){borrarPeso=null;edAbrir(id,{fecha:k,kg:x.kg||''},'el peso del '+fmt(k))}},'Editar'),
          h('button',{class:'chip sm','aria-label':'Borrar el peso del '+fmt(x.fecha),onclick:function(){borrarPeso=k;render()}},'Borrar'))));
      if(borrarPeso===k)lc.appendChild(h('div',{class:'alert',role:'alert'},h('b',{text:'¿Borrar el registro del '+fmt(k)+'?'}),' No se puede deshacer.',
        h('div',{class:'row',style:'margin-top:10px'},h('button',{class:'danger',onclick:function(){borrarPeso=null;borrar('pesos',k)}},'Sí, borrar'),h('button',{onclick:function(){borrarPeso=null;render()}},'No'))));
    });
    out.push(lc)}
  var todas=conDias().sort().reverse().slice(0,6).map(function(k){return S.semanas[k]});
  var cc=h('div',{class:'card'},h('h2',{text:'Sesiones por semana'}));
  if(todas.length)todas.forEach(function(s){var tot=s.dias.filter(function(d){return d.tipo!=='descanso'}).length,ok=s.dias.filter(function(d){return d.estado==='hecha'}).length,no=s.dias.filter(function(d){return d.estado==='no_realizada'}).length;
    cc.appendChild(h('div',{class:'row sp'},h('span',{text:'Semana del '+fmt(s.inicio)}),h('span',{class:'small mut',text:ok+' hechas · '+no+' no realizadas · '+tot+' planeadas'})))});
  else cc.appendChild(h('p',{class:'mut small',text:'Aún no hay semanas registradas.'}));
  out.push(cc);return out;
}
/* minutos por semana: planeado (barra fantasma) contra hecho (barra naranja). Un solo eje. */
function tarjetaMinutos(){
  var ks=conDias().sort().slice(-8), c=h('div',{class:'card'},h('h2',{text:'Minutos por semana'}));
  if(!ks.length){c.appendChild(h('p',{class:'mut small',text:'Cuando tengas semanas generadas verás aquí lo planeado contra lo hecho.'}));return c}
  var ws=ks.map(function(k){var s=S.semanas[k],pl=0,ok=0;(s.dias||[]).forEach(function(d){if(d.tipo==='descanso')return;var m=+d.min||0;pl+=m;if(d.estado==='hecha')ok+=m});return {k:k,pl:pl,ok:ok}});
  var u=ws[ws.length-1], lectura=h('p',{class:'small',role:'status'});
  function leer(w){lectura.textContent='Semana del '+fmt(w.k)+': '+w.ok+' de '+w.pl+' min hechos'+(w.pl?' ('+Math.round(w.ok/w.pl*100)+'%)':'')+'.'}
  leer(u);
  var W=460,H=170,L=34,R=8,T=10,B=24,NS='http://www.w3.org/2000/svg', mx=Math.max(60,Math.max.apply(null,ws.map(function(w){return w.pl})));
  mx=Math.ceil(mx/60)*60;
  function el(t,a){var e=document.createElementNS(NS,t);for(var k in a)e.setAttribute(k,a[k]);return e}
  function barra(x,y,w,hh){var r=Math.min(4,hh,w/2);if(hh<=0)return 'M0 0';return 'M'+x+' '+(y+hh)+'V'+(y+r)+'Q'+x+' '+y+' '+(x+r)+' '+y+'H'+(x+w-r)+'Q'+(x+w)+' '+y+' '+(x+w)+' '+(y+r)+'V'+(y+hh)+'Z'}
  var svg=el('svg',{viewBox:'0 0 '+W+' '+H,class:'chart',role:'img','aria-label':'Minutos planeados y hechos por semana'});
  var ih=H-T-B, slot=(W-L-R)/ws.length, bw=Math.min(28,slot*.55), y=function(v){return T+ih-v/mx*ih};
  [0,mx/2,mx].forEach(function(v){svg.appendChild(el('line',{x1:L,x2:W-R,y1:y(v),y2:y(v),class:'grid'}));var tx=el('text',{x:L-6,y:y(v)+4,'text-anchor':'end',class:'ax'});tx.textContent=v;svg.appendChild(tx)});
  ws.forEach(function(w,i){
    var x=L+slot*i+(slot-bw)/2, g=el('g',{tabindex:'0',class:'bar-g'});
    g.appendChild(el('path',{d:barra(x,y(w.pl),bw,T+ih-y(w.pl)),class:'ghost'}));
    if(w.ok>0)g.appendChild(el('path',{d:barra(x+2,y(w.ok)+2,bw-4,Math.max(0,T+ih-y(w.ok)-2)),class:'done'}));
    g.appendChild(el('rect',{x:L+slot*i,y:T,width:slot,height:ih,class:'hit'}));
    var lx=el('text',{x:x+bw/2,y:H-6,'text-anchor':'middle',class:'ax'});lx.textContent=(ws.length>5&&(ws.length-1-i)%2)?'':fmt(w.k);g.appendChild(lx);
    ['pointerenter','focus','click'].forEach(function(ev){g.addEventListener(ev,function(){leer(w)})});
    svg.appendChild(g);
  });
  c.appendChild(h('div',{class:'leyenda small mut'},h('span',{class:'lg-done'},h('i'),'Hecho'),h('span',{class:'lg-ghost'},h('i'),'Planeado')));
  c.appendChild(h('div',{class:'chartbox'},svg));
  c.appendChild(lectura);
  return c;
}
function grafica(pesos,meta){
  var W=460,H=180,L=36,R=12,T=12,B=26,NS='http://www.w3.org/2000/svg';
  var ys=pesos.map(function(p){return p.kg}).concat([meta]), mn=Math.floor(Math.min.apply(null,ys)-1), mx=Math.ceil(Math.max.apply(null,ys)+1);
  var t0=parse(pesos[0].fecha).getTime(), t1=parse(pesos[pesos.length-1].fecha).getTime(); if(t1===t0)t1=t0+864e5;
  var X=function(f){return L+(parse(f).getTime()-t0)/(t1-t0)*(W-L-R)}, Y=function(v){return T+(mx-v)/(mx-mn)*(H-T-B)};
  var svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox','0 0 '+W+' '+H);svg.setAttribute('role','img');svg.setAttribute('aria-label','Peso a lo largo del tiempo');svg.style.cssText='width:100%;min-width:320px;height:auto;display:block';
  var add=function(tag,a,txt){var e=document.createElementNS(NS,tag);for(var k in a)e.setAttribute(k,a[k]);if(txt!=null)e.textContent=txt;svg.appendChild(e);return e};
  [mn,(mn+mx)/2,mx].forEach(function(v){add('line',{x1:L,x2:W-R,y1:Y(v),y2:Y(v),stroke:'rgba(110,150,210,.2)'});add('text',{x:L-6,y:Y(v)+4,'text-anchor':'end','font-size':11,fill:'#A3B3CE'},v.toFixed(0))});
  add('line',{x1:L,x2:W-R,y1:Y(meta),y2:Y(meta),stroke:'#62CF3F','stroke-dasharray':'5 4'});
  add('text',{x:W-R,y:Y(meta)-5,'text-anchor':'end','font-size':11,fill:'#62CF3F'},'Meta');
  if(pesos.length>1)add('polyline',{points:pesos.map(function(p){return X(p.fecha)+','+Y(p.kg)}).join(' '),fill:'none',stroke:'#FF9A1F','stroke-width':2.5,'stroke-linejoin':'round'});
  pesos.forEach(function(p,i){add('circle',{cx:X(p.fecha),cy:Y(p.kg),r:i===pesos.length-1?5:3.5,fill:'#FF6A00'})});
  add('text',{x:L,y:H-6,'font-size':11,fill:'#A3B3CE'},fmt(pesos[0].fecha));
  add('text',{x:W-R,y:H-6,'text-anchor':'end','font-size':11,fill:'#A3B3CE'},fmt(pesos[pesos.length-1].fecha));
  var box=h('div',{class:'chartbox'});box.appendChild(svg);return box;
}

function borrar(coleccion,id){delete S[coleccion][id];render();if(db)db.doc(coleccion+'/'+id).delete().catch(function(){msg='No se pudo borrar.';render()})}
function toggle(arr,v){return arr.indexOf(v)>=0?arr.filter(function(x){return x!==v}):arr.concat([v])}
var CADENAS=/smart ?fit|sports ?world|anytime|gold'?s ?gym|world ?gym|planet ?fitness|energy ?fit|crunch|snap ?fitness|f45|city ?fitness|mega ?gym/i;
var APARATOS_COMUN=['Caminadora','Elíptica','Bicicleta estática','Remo (ergómetro)','Prensa de pierna','Extensión de cuádriceps','Curl femoral','Aductores y abductores','Press de pecho en máquina','Jalón al pecho','Remo sentado en polea','Press de hombro en máquina','Cruce de poleas','Mancuernas','Barra olímpica y discos','Rack de sentadilla','Banco plano y ajustable','Máquina Smith','Kettlebells','Colchonetas'];
var APARATOS_BASICO=['Peso corporal','Mancuernas','Barra con discos','Banco','Bandas elásticas','Colchoneta','Cuerda para saltar'];
var gymUi={res:[],busy:false,nota:''};
/* el gimnasio se edita con Editar → Guardar: la búsqueda llena el borrador */
function elegirGimnasio(item,basico){
  var cad=!basico&&CADENAS.test(item.nombre+' '+(item.lugar||''));
  edSet('gym',{nombre:item.nombre,lugar:item.lugar||'',cadena:cad?item.nombre:'',fuente:cad?'cadena':'basico',aparatos:(cad?APARATOS_COMUN:APARATOS_BASICO).slice()},true);
}
function buscarGimnasio(q){
  q=String(q||'').trim();
  if(q.length<3){gymUi.nota='Escribe al menos 3 letras.';gymUi.res=[];render();return}
  if(!gymSearch){elegirGimnasio({nombre:q,lugar:''},true);gymUi.nota='La búsqueda no está disponible. Usaré aparatos básicos.';render();return}
  gymUi.busy=true;gymUi.nota='';gymUi.res=[];render();
  gymSearch(q).then(function(r){
    gymUi.busy=false;gymUi.res=r;
    if(!r.length){elegirGimnasio({nombre:q,lugar:''},true);gymUi.nota='No lo encontré en el mapa. Usaré aparatos básicos; puedes agregar los tuyos.'}
    else gymUi.nota='Elige tu gimnasio:';
    render();
  }).catch(function(){
    gymUi.busy=false;elegirGimnasio({nombre:q,lugar:''},true);
    gymUi.nota='No pude buscar ahora (sin internet o servicio ocupado). Usaré aparatos básicos; puedes agregar los tuyos.';render();
  });
}
/* ---------- edición protegida (edicion.js): Editar → Guardar o Cancelar, una tarjeta a la vez ---------- */
function edita(id){return ED.editando(ed,id)}
function edAbrir(id,actual,titulo){if(titulo)ED_TIT[id]=titulo;ed=ED.abrir(ed,id,actual);render()}
function edSet(id,patch,sinRender){ed=ED.cambiar(ed,id,patch);if(!sinRender)render()}
function edCancelar(){ed=ED.cancelar(ed);render()}
function edGuardar(fn){var r=ED.guardar(ed,fn);ed=r.st;render();return r}
function edPregunta(id){
  if(!ed||!ed.pide||ed.pide.id!==id)return null;
  return h('div',{class:'alert',role:'alert'},h('b',{text:'Tienes cambios sin guardar en '+(ED_TIT[ed.id]||'otra sección')+'. '}),'¿Los descarto para editar aquí?',
    h('div',{class:'row',style:'margin-top:10px'},h('button',{class:'danger',onclick:function(){ed=ED.descartarYAbrir(ed);render()}},'Descartar y editar aquí'),h('button',{onclick:function(){ed=ED.seguir(ed);render()}},'Seguir editando')));
}
function btnEditar(id,titulo,actual,clase){ED_TIT[id]=titulo;return edita(id)?null:h('button',{class:clase||'chip sm ed-btn','aria-label':'Editar '+titulo,onclick:function(){edAbrir(id,actual)}},'Editar')}
function barraGuardar(id,fn,txt){
  if(!edita(id))return null;
  return h('div',{class:'ed-barra'},ed.error?h('p',{class:'small aviso bad',role:'alert',text:ed.error}):null,
    h('div',{class:'row'},h('button',{class:'p',onclick:function(){edGuardar(fn)}},txt||'Guardar'),h('button',{onclick:edCancelar},'Cancelar')));
}
/* Tarjeta con encabezado y botón Editar; cuerpo(v, editando) arma los controles. */
function tarjetaEd(id,titulo,actual,cuerpo,fn){
  var e=edita(id), v=ED.valor(ed,id,actual);
  var c=h('div',{class:'card '+(e?'editando':'lectura')},h('div',{class:'card-h'},h('h2',{text:titulo}),btnEditar(id,titulo,actual)));
  [edPregunta(id)].concat(cuerpo(v,e),[barraGuardar(id,fn)]).forEach(function(x){if(x)c.appendChild(x)});
  return c;
}
/* Controles que solo responden en edición: en lectura están deshabilitados y no hacen nada. */
function chipsEd(id,opts,sel,fn,clase){
  var e=edita(id), multi=Array.isArray(sel);
  return h('div',{class:'row'},opts.map(function(o){var on=multi?sel.indexOf(o[0])>=0:sel===o[0];
    return h('button',{class:'chip'+(clase?' '+clase:''),'aria-pressed':String(on),disabled:!e,onclick:function(){if(edita(id))fn(o[0])}},o[1])}));
}
function grupoEd(titulo,el){return h('div',null,h('div',{class:'small mut',style:'margin-bottom:6px',text:titulo}),el)}
function diasEd(id,titulo,clase,sel,fn){return grupoEd(titulo,chipsEd(id,DIAS.map(function(d){return [d,d]}),sel,fn,clase))}
/* Campo de texto o número ligado al borrador (no a drafts). */
function campoEd(id,campo,elId,attrs,valor,tag){
  var i=h(tag||'input',Object.assign({id:elId,'data-ed':'1',disabled:!edita(id)},attrs));
  i.value=valor==null?'':valor;
  i.addEventListener('input',function(){var p={};p[campo]=i.value;edSet(id,p,true)});
  return i;
}
function selectEd(id,campo,elId,opts,valor){
  var s=h('select',{id:elId,disabled:!edita(id)},opts.map(function(o){return h('option',{value:o,text:o,selected:valor===o})}));
  s.addEventListener('change',function(){var p={};p[campo]=s.value;edSet(id,p,true)});
  return s;
}

/* ---------- Perfil: lo semanal por semana, lo permanente aparte ---------- */
function tarjetaSemanaCfg(inicio,actual){
  var id='sem:'+inicio, info=SW.config(S.semanas,inicio,perfil()), c0=info.config, e=edita(id), v=ED.valor(ed,id,c0), tit=SW.titulo(inicio);
  var etq=inicio===actual?'Esta semana':inicio>actual?'Próxima':'Pasada';
  var abierta=e||(semAbiertas[inicio]!=null?semAbiertas[inicio]:inicio===actual);
  var origen=info.propia?'':info.de==='perfil'?' · con tu configuración de antes':' · igual que la '+SW.titulo(info.de).split(' · ')[0];
  var det=h('details',{class:'card sem-cfg '+(e?'editando':'lectura'),open:abierta},
    h('summary',null,h('span',{class:'t'},h('b',{text:tit}),h('div',{class:'small mut',text:etq+origen})),inicio===actual?h('span',{class:'pill acc',text:'Vigente'}):null));
  det.addEventListener('toggle',function(){semAbiertas[inicio]=det.open});
  function set(patch){edSet(id,patch)}
  var b=h('div',{class:'sem-body'});
  b.appendChild(h('div',{class:'card-h'},h('span',{class:'small mut',text:e?'Toca para cambiar y luego Guardar.':'Toca Editar para cambiar esta semana.'}),btnEditar(id,tit,c0)));
  var pr=edPregunta(id);if(pr)b.appendChild(pr);
  b.appendChild(h('p',{class:'small mut',text:'Libre es un día sin trabajo o escuela, no sin ejercicio. Ese día puedo ponerte la salida larga o la sesión más fuerte.'}));
  b.appendChild(diasEd(id,'Libre de trabajo o escuela','libre',v.libres,function(d){set({libres:toggle(v.libres,d),no:v.no.filter(function(x){return x!==d})})}));
  b.appendChild(diasEd(id,'No puedo entrenar','no',v.no,function(d){set({no:toggle(v.no,d),libres:v.libres.filter(function(x){return x!==d}),descanso:v.descanso===d?'':v.descanso})}));
  b.appendChild(grupoEd('Día de sobreesfuerzo preferido',chipsEd(id,DIAS.filter(function(d){return v.no.indexOf(d)<0}).map(function(d){return [d,d]}),v.descanso,function(d){set({descanso:v.descanso===d?'':d})})));
  b.appendChild(h('h3',{text:'Minutos disponibles por día'}));
  b.appendChild(chipsEd(id,[['igual','Mismo tiempo todos los días'],['personalizado','Personalizar por día']],v.minutosModo,function(m){set({minutosModo:m})}));
  var pid=idSeguro(inicio);
  if(v.minutosModo!=='personalizado'){
    var primero=DIAS.map(function(d){return v.minutos[d]}).filter(function(x){return x!=null})[0];
    var ti=campoEd(id,'_igual','mt-'+pid,{type:'number',min:'0',max:'300',step:'5',inputmode:'numeric',placeholder:'60'},primero);
    ti.addEventListener('input',function(){var m={};if(ti.value!==''){var x=Math.max(0,Math.min(300,parseInt(ti.value,10)||0));DIAS.forEach(function(d){m[d]=x})}edSet(id,{minutos:m},true)});
    b.appendChild(h('label',{for:'mt-'+pid},'Minutos cada día (se aplica a los 7 días)',ti));
  } else b.appendChild(h('div',{class:'min-grid'},DIAS.map(function(d){
    var i=campoEd(id,'_m'+d,'m'+d+'-'+pid,{type:'number',min:'0',max:'300',step:'5',inputmode:'numeric',placeholder:'60'},v.minutos[d]);
    i.addEventListener('input',function(){var m=Object.assign({},ed.borrador.minutos);if(i.value==='')delete m[d];else m[d]=Math.max(0,Math.min(300,parseInt(i.value,10)||0));edSet(id,{minutos:m},true)});
    return h('label',{for:'m'+d+'-'+pid},d,i)})));
  b.appendChild(h('h3',{text:'Disciplinas'}));
  var pl=v.plan||{disc:[],modo:'auto',dias:{}}, disc=pl.disc.length?pl.disc:(permitidas()||['correr','gym']);
  b.appendChild(chipsEd(id,discList(),disc,function(k){var d=toggle(disc,k);if(!d.length)return;set({plan:Object.assign({},pl,{disc:d})})}));
  b.appendChild(chipsEd(id,[['auto','Días automáticos'],['manual','Elegir los días']],pl.modo,function(m){set({plan:Object.assign({},pl,{modo:m})})}));
  if(pl.modo==='manual')discList().filter(function(x){return disc.indexOf(x[0])>=0}).forEach(function(x){
    b.appendChild(diasEd(id,'Días de '+x[1].toLowerCase(),'',(pl.dias||{})[x[0]]||[],function(d){var dd=Object.assign({},pl.dias);dd[x[0]]=toggle(dd[x[0]]||[],d);set({plan:Object.assign({},pl,{disc:disc,dias:dd})})}))});
  var mp=metaPrincipal();if(mp)b.appendChild(h('p',{class:'small mut',text:'Tu meta principal ('+mp.nombre+') solo permite: '+discList().map(function(d){return d[1]}).join(', ')+'.'}));
  var g=barraGuardar(id,function(x){var c=Object.assign({},x);Object.keys(c).forEach(function(k){if(k.charAt(0)==='_')delete c[k]});guardarCfg(inicio,c)});if(g)b.appendChild(g);
  det.appendChild(b);
  return det;
}
function vistaPerfil(){
  var p=perfil(), out=[], actual=semIni(), lista=SW.lista(S.semanas,actual);
  out.push(h('div',{class:'sec-t'},h('h2',{text:'Mi semana'}),h('p',{class:'small mut',text:'Lo que cambia de una semana a otra. El coach usa la configuración de la semana que genera.'})));
  var prox=lista.filter(function(k){return k>=actual}), ant=lista.filter(function(k){return k<actual});
  prox.forEach(function(k){out.push(tarjetaSemanaCfg(k,actual))});
  var nv=SW.nueva(S.semanas,actual,p), tope=SW.addDays(actual,56);
  out.push(h('button',{class:'nueva-sem',disabled:nv.inicio>tope,onclick:function(){guardarCfg(nv.inicio,nv.config);semAbiertas[nv.inicio]=true}},'+ Agregar nueva semana'+(nv.inicio>tope?' (hasta 8 semanas adelante)':' · '+SW.titulo(nv.inicio))));
  if(ant.length){out.push(h('h3',{class:'sec-sub',text:'Semanas anteriores'}));ant.slice(0,12).forEach(function(k){out.push(tarjetaSemanaCfg(k,actual))})}

  out.push(h('div',{class:'sec-t'},h('h2',{text:'Permanente'}),h('p',{class:'small mut',text:'Tus datos que no cambian cada semana.'})));
  out.push(tarjetaEd('basicos','Datos básicos',{carga:p.carga,inicioSemana:p.inicioSemana},function(v){return [
    h('label',{for:'carga'},'Carga de tu trabajo en general',selectEd('basicos','carga','carga',['Ligero','Normal','Pesado'],v.carga)),
    h('label',{for:'inicio'},'Mi semana empieza el',selectEd('basicos','inicioSemana','inicio',DIAS,v.inicioSemana)),
    h('p',{class:'small mut',text:'Cada semana dura 7 días a partir de ese día.'})]},
    function(b){guardarPerfil({carga:b.carga,inicioSemana:b.inicioSemana})}));

  var sa=p.salud||{};
  out.push(tarjetaEd('salud','Salud y lesiones',{zona:sa.zona||'',que:sa.que||'',estado:sa.estado||'',evitar:sa.evitar||''},function(v,e){
    var hay=v.zona||v.que;
    if(!e&&!hay)return [h('p',{class:'small mut',text:'Sin lesiones registradas. Si tienes o tuviste una (por ejemplo una tendinitis), regístrala: el coach la toma en cuenta en cada semana y te recomienda el nivel de gym.'})];
    return [
      h('label',{for:'sa-z'},'Dónde',(function(){var x=h('select',{id:'sa-z',disabled:!e},[h('option',{value:'',text:'Elige'})].concat(Object.keys(ZONAS).map(function(z){return h('option',{value:z,text:z,selected:v.zona===z})})));x.addEventListener('change',function(){edSet('salud',{zona:x.value},true)});return x})()),
      h('label',{for:'sa-q'},'Qué fue o qué tienes',campoEd('salud','que','sa-q',{type:'text',maxlength:'120',placeholder:'Ej. tendinitis por subir de 3 a 10 km'},v.que)),
      grupoEd('Cómo está',chipsEd('salud',LESION,v.estado,function(x){edSet('salud',{estado:x})},'sm')),
      h('label',{for:'sa-e'},'Qué evitar (opcional)',campoEd('salud','evitar','sa-e',{maxlength:'300',placeholder:'Ej. saltos y cuerda, subir km de golpe'},v.evitar,'textarea')),
      h('p',{class:'small mut',text:'No sustituye a un médico o fisioterapeuta. Si el dolor sube, hay hinchazón o no puedes apoyar, no entrenes y busca atención.'})]},
    function(b){var o={zona:b.zona||'',que:String(b.que||'').trim().slice(0,120),estado:b.estado||'',evitar:String(b.evitar||'').trim().slice(0,300)};
      if((o.zona||o.que)&&!o.estado)return {ok:false,razon:'Elige cómo está: así sé qué tan cuidadoso ser.'};
      guardarPerfil({salud:o.zona||o.que?o:null})}));

  var gy=p.gym||{}, g0={nombre:gy.nombre||'',lugar:gy.lugar||'',cadena:gy.cadena||'',fuente:gy.fuente||'',aparatos:gy.aparatos||[],brazo:gy.brazo||[],pierna:gy.pierna||[],equipo:gy.equipo||''};
  out.push(tarjetaEd('gym','Mi gimnasio',g0,function(v,e){
    var out2=[h('p',{class:'small mut',text:'Busca tu gimnasio y cargo sus aparatos. Si no lo encuentro, uso aparatos básicos.'})];
    var gnom=campoEd('gym','nombre','gn',{type:'text',maxlength:'80',placeholder:'Ej. Smart Fit Cumbres'},v.nombre);
    gnom.addEventListener('keydown',function(ev){if(ev.key==='Enter'){ev.preventDefault();buscarGimnasio(gnom.value)}});
    out2.push(h('label',{for:'gn'},'Nombre',gnom));
    if(e){out2.push(h('div',{class:'row'},h('button',{disabled:gymUi.busy,onclick:function(){buscarGimnasio(gnom.value)}},gymUi.busy?'Buscando...':'Buscar mi gimnasio')));
      if(gymUi.nota)out2.push(h('p',{class:'small mut',role:'status',text:gymUi.nota}));
      gymUi.res.forEach(function(r){out2.push(h('button',{class:'res',onclick:function(){elegirGimnasio(r,false);gymUi.res=[];gymUi.nota='';render()}},h('b',{text:r.nombre}),h('span',{class:'small mut',text:r.lugar})))})}
    if(v.fuente){
      out2.push(h('h3',{text:'Aparatos'}));
      if(e)out2.push(h('p',{class:'small mut',text:v.fuente==='cadena'?'Aparatos comunes de '+(v.cadena||'tu gimnasio')+'. Toca los que tu sucursal no tenga para quitarlos.':v.fuente==='basico'?'Aparatos básicos. Toca para quitar, o agrega los que sí tengas.':'Tu lista propia. Toca un aparato para quitarlo.'}));
      out2.push(h('div',{class:'row'},v.aparatos.length?v.aparatos.map(function(x,i){return h('button',{class:'chip','aria-pressed':'true','aria-label':e?'Quitar '+x:x,disabled:!e,onclick:function(){if(edita('gym'))edSet('gym',{aparatos:v.aparatos.filter(function(_,j){return j!==i})})}},x)}):h('span',{class:'small mut',text:'Sin aparatos todavía.'})));
      if(e){var gca=h('input',{type:'text',id:'ga',maxlength:'60',placeholder:'Aparato nuevo o diferente'});
        var agregar=function(){var x=gca.value.trim();if(!x||v.aparatos.length>=40||v.aparatos.some(function(y){return y.toLowerCase()===x.toLowerCase()}))return;gca.value='';drafts.ga='';edSet('gym',{aparatos:v.aparatos.concat([x]),fuente:v.fuente||'manual'})};
        gca.addEventListener('keydown',function(ev){if(ev.key==='Enter'){ev.preventDefault();agregar()}});
        out2.push(h('label',{for:'ga'},'Agregar aparato',gca),h('button',{onclick:agregar},'Agregar aparato'),
          h('button',{class:'link',onclick:function(){edSet('gym',{fuente:'basico',cadena:'',aparatos:APARATOS_BASICO.slice()})}},'Usar aparatos básicos'),
          h('button',{class:'link',onclick:function(){edSet('gym',{fuente:'manual',aparatos:[]})}},'Empezar con una lista vacía'))}
    }
    out2.push(diasEd('gym','Días de brazo','',v.brazo,function(d){edSet('gym',{brazo:toggle(v.brazo,d)})}));
    out2.push(diasEd('gym','Días de pierna','',v.pierna,function(d){edSet('gym',{pierna:toggle(v.pierna,d)})}));
    out2.push(h('label',{for:'ge'},'Notas del gimnasio (opcional)',campoEd('gym','equipo','ge',{maxlength:'1500',placeholder:'Ej. mancuernas de 5 a 30 kg, la prensa está descompuesta'},v.equipo,'textarea')));
    return out2;
  },function(b){var g=Object.assign({},perfil().gym||{},b,{nombre:String(b.nombre||'').trim(),equipo:String(b.equipo||'').trim()});gymUi.res=[];gymUi.nota='';guardarPerfil({gym:g})}));

  out.push(tarjetaEd('porque','Mi porqué',{porque:p.porque||''},function(v){return [
    campoEd('porque','porque','porque',{placeholder:'La razón por la que haces esto','aria-label':'Mi porqué'},v.porque,'textarea'),
    h('p',{class:'small mut',text:'Te lo recuerdo los días de poca energía.'})]},
    function(b){guardarPerfil({porque:String(b.porque||'').trim().slice(0,500)})}));
  out.push(tarjetaConexiones());
  if(acct)out.push(h('div',{class:'card'},h('h2',{text:'Cuenta'}),h('p',{class:'small mut',text:acct.email}),
    h('div',{class:'row'},h('button',{onclick:function(){acct.signOut()}},'Cerrar sesión'),h('button',{onclick:function(){acct.signOutAll()}},'Cerrar sesión en todos los dispositivos'))));
  out.push(h('div',{class:'card'},h('h2',{text:'Mis datos'}),h('p',{class:'small mut',text:'Descarga una copia de tu perfil, marcas, semanas, pesos y molestias.'}),
    descargas?h('button',{onclick:function(){descargas.save({filename:'entrenador-respaldo-'+iso(new Date())+'.json',data:JSON.stringify(S,null,2)}).catch(function(){})}},'Descargar respaldo'):h('p',{class:'small mut',text:'La descarga no está disponible en esta vista.'})));
  return out;
}
var SEMAFORO={verde:['ok','Seguro'],amarillo:['warn','Precaución'],rojo:['bad','Riesgoso']};
var ROL={principal:['acc','Principal'],secundaria:['','Secundaria'],pausa:['warn','En pausa'],lograda:['ok','Lograda'],pasada:['','Ya pasó']};
function tarjetaMetas(p){
  var hoy=hoyS(), metas=MT.ordenar(p.metas||[]), avisos=revisarMetas(metas), mp=MT.principal(metas,hoy);
  var c=h('div',{class:'card'},h('h2',{text:'Metas'}));
  function guardarMetas(l,extra){guardarPerfil(Object.assign({metas:l},extra||{}));render()}
  function cambiar(m,patch){return metas.map(function(x){if(MT.clave(x)!==MT.clave(m))return x;var y=Object.assign({},x,patch);Object.keys(y).forEach(function(k){if(y[k]==null)delete y[k]});return y})}
  if(!expP().max)c.appendChild(h('div',{class:'note',text:'Dime abajo, en Mi experiencia, tu carrera más larga. Mientras tanto reviso tus metas como si fuera tu primera vez en cada distancia.'}));
  if(!metas.length)c.appendChild(h('p',{class:'mut small',text:'Sin metas. La primera que agregues será tu meta principal.'}));
  else if(!mp&&metas.some(function(m){return MT.activa(m,hoy)}))c.appendChild(h('div',{class:'note',text:'No tienes meta principal activa. Elige una con "Hacer principal" para que tu semana se arme hacia ella.'}));
  metas.forEach(function(m){
    var r=MT.rol(m,metas,hoy), k=MT.clave(m), rr=ROL[r], act=r==='principal'||r==='secundaria'||r==='pausa', sf=SEMAFORO[nivelDe(avisos,m)];
    var sub=fmt(m.fecha)+' · '+MT.descripcion(m)+(act?' · faltan '+MT.semanasEntre(hoy,m.fecha)+' semanas':m.lograda?' · lograda el '+fmt(m.lograda):'');
    var fila=h('div',{class:'meta'+(act||edita('logro:'+k)||edita('meta:'+k)?'':' pasada')+(r==='principal'?' es-principal':'')},
      h('div',{class:'row sp'},h('div',null,h('b',{text:m.nombre}),h('div',{class:'small mut',text:sub})),
        h('div',{class:'row'},h('span',{class:'pill'+(rr[0]?' '+rr[0]:''),text:rr[1]}),(r==='principal'||r==='secundaria')&&MT.esfuerzo(m)?h('span',{class:'pill '+sf[0],text:sf[1]}):null)));
    if(r==='pausa')fila.appendChild(h('p',{class:'small aviso warn',text:'Es de mayor esfuerzo que tu meta principal ('+mp.nombre+'). No se entrena todavía: se activa cuando pase su fecha o la marques como lograda.'}));
    if(r==='principal'||r==='secundaria')avisos.filter(function(x){return x.clave===k}).forEach(function(x){fila.appendChild(h('p',{class:'small aviso '+(x.nivel==='rojo'?'bad':'warn'),text:x.texto}))});
    var acc=[], idE='meta:'+k, idL='logro:'+k;
    if(!edita(idE)&&!edita(idL)){
      acc.push(h('button',{class:'link',onclick:function(){quitarMeta=null;edAbrir(idE,{nombre:m.nombre,fecha:m.fecha,tipo:MT.tipoDe(m)||'calle',dist:MT.distDe(m)||'',km:m.km||'',desnivel:m.desnivel!=null?m.desnivel:''},'la meta '+m.nombre)}},'Editar'));
      if(!m.lograda)acc.push(h('button',{class:'link',onclick:function(){quitarMeta=null;edAbrir(idL,{fecha:m.fecha<hoy?m.fecha:hoy,tiempo:'',sent:0},'el resultado de '+m.nombre)}},'Marcar como lograda'));
      else acc.push(h('button',{class:'link',onclick:function(){guardarMetas(MT.desmarcar(metas,k),{marcas:MR.sinMeta(p.marcas,k)})}},'Desmarcar lograda'));
      if(act&&r!=='principal'&&!mp)acc.push(h('button',{class:'link',onclick:function(){var v=MT.puedeSerPrincipal(m,metas,hoy);if(!v.ok){msgMeta=v.razon;render();return}guardarMetas(cambiar(m,{prio:'A'}))}},'Hacer principal'));
      acc.push(h('button',{class:'link','aria-label':'Quitar '+m.nombre,onclick:function(){quitarMeta=k;render()}},'Quitar'));
      fila.appendChild(h('div',{class:'row'},acc));
    }
    [edPregunta(idE),edPregunta(idL)].forEach(function(x){if(x)fila.appendChild(x)});
    if(edita(idE))fila.appendChild(formEditarMeta(m,metas,avisos,idE));
    if(edita(idL))fila.appendChild(formLogro(m,idL));
    if(m.resultado&&m.lograda)fila.appendChild(h('p',{class:'small',text:'Resultado: '+(m.resultado.seg?MR.deSeg(m.resultado.seg):'sin tiempo')+(m.resultado.sent?' · me sentí '+m.resultado.sent+'/5':'')}));
    if(quitarMeta===k)fila.appendChild(h('div',{class:'alert',role:'alert'},h('b',{text:r==='principal'?'¿Quitar tu meta principal? ':'¿Quitar '+m.nombre+'? '}),r==='principal'?'Se borra su plan y podrás elegir otra.':'Se borra de tu lista. Sus resultados se quedan en tus marcas.',
      h('div',{class:'row',style:'margin-top:10px'},h('button',{class:'danger',onclick:function(){quitarMeta=null;guardarMetas(metas.filter(function(x){return MT.clave(x)!==k}))}},'Sí, quitarla'),h('button',{onclick:function(){quitarMeta=null;render()}},'Cancelar'))));
    c.appendChild(fila);
  });
  /* formulario */
  var tipo=nuevaMeta.tipo, nm=MT.esfuerzo, lim=mp?MT.esfuerzo(mp):99;
  var nom=h('input',{type:'text',id:'mn',maxlength:'60',placeholder:tipo==='montana'?'Ej. Trail Chipinque':tipo==='triatlon'?'Ej. Ironman 70.3 Monterrey':'Ej. Medio Maratón Monterrey'}),fec=h('input',{type:'date',id:'mf',min:hoy});
  c.appendChild(h('h3',{text:'Nueva meta'}));
  c.appendChild(h('p',{class:'small mut',text:mp?'Será secundaria dentro del plan de '+mp.nombre+'. Con ella activa solo puedes agregar metas de esfuerzo igual o menor ('+MT.descripcion(mp)+' o menos).':'Será tu meta principal: tu semana se arma pensando en ella.'}));
  c.appendChild(h('div',null,h('div',{class:'small mut',style:'margin-bottom:6px',text:'Tipo'}),h('div',{class:'row'},Object.keys(MT.TIPOS).map(function(k){return h('button',{class:'chip','aria-pressed':String(tipo===k),onclick:function(){nuevaMeta={tipo:k,dist:null};bloqueo='';msgMeta='';render()}},MT.TIPOS[k].t)}))));
  var mk,md;
  if(tipo==='montana'){
    mk=h('input',{type:'number',id:'mk',min:'1',max:'300',step:'0.5',inputmode:'decimal',placeholder:'Ej. 21'});
    md=h('input',{type:'number',id:'md',min:'0',max:'15000',step:'50',inputmode:'numeric',placeholder:'Ej. 1200'});
    c.appendChild(h('div',{class:'row dos'},h('label',{for:'mk'},'Distancia (km)',mk),h('label',{for:'md'},'Desnivel de subida (m)',md)));
    c.appendChild(h('p',{class:'small mut',text:'El esfuerzo se calcula como km + desnivel/100. Ej.: 21 km con 1,200 m = 33, parecido a un medio maratón.'}));
  } else c.appendChild(h('div',null,h('div',{class:'small mut',style:'margin-bottom:6px',text:'Distancia'}),h('div',{class:'row'},Object.keys(MT.DIST).filter(function(d){return MT.DIST[d].tipo===tipo}).map(function(d){
    var mayor=MT.DIST[d].n>lim;
    return h('button',{class:'chip'+(mayor?' bloq':''),'aria-pressed':String(nuevaMeta.dist===d),title:mayor?'Mayor esfuerzo que tu meta principal':'',onclick:function(){nuevaMeta.dist=d;bloqueo='';render()}},MT.DIST[d].t+(mayor?' · bloqueada':''))}))));
  c.appendChild(h('label',{for:'mn'},'Nombre (opcional)',nom));
  c.appendChild(h('label',{for:'mf'},'Fecha',fec));
  function limpiar(){nom.value='';fec.value='';['mn','mf','mk','md'].forEach(function(i){delete drafts[i]});revisar=null;bloqueo=''}
  function guardarMeta(lista,texto){guardarPerfil({metas:lista});limpiar();msgMeta=texto||'';render()}
  if(bloqueo)c.appendChild(h('div',{class:'alert',role:'alert'},h('b',{text:'No puedes agregar esta meta todavía. '}),bloqueo));
  if(revisar){
    var rojo=revisar.avisos.some(function(x){return x.nivel==='rojo'});
    c.appendChild(h('div',{class:rojo?'alert':'note',role:'alert'},
      h('b',{text:rojo?'Esta meta pone en riesgo tu salud.':'Revisa esto antes de agregarla.'}),
      h('ul',{class:'avisos'},revisar.avisos.map(function(x){var otra=x.clave!==revisar.clave;return h('li',null,otra?h('b',{text:x.clave.split('|').slice(1).join('|')+': '}):null,x.texto)})),
      h('div',{class:'row'},h('button',{onclick:function(){revisar=null;render()}},'Cambiar la meta'),h('button',{class:rojo?'danger':'',onclick:function(){guardarMeta(revisar.lista,revisar.ok)}},'Agregar de todos modos'))));
  } else c.appendChild(h('button',{class:'p',onclick:function(){
    var m={nombre:nom.value.trim(),fecha:fec.value,tipo:tipo};
    if(tipo==='montana'){m.km=Math.round(parseFloat(mk.value)*2)/2;m.desnivel=Math.round(parseFloat(md.value)||0);if(!m.nombre)m.nombre='Montaña '+(m.km||'')+' km'}
    else{if(!nuevaMeta.dist||!MT.DIST[nuevaMeta.dist]){msgMeta='Elige la distancia.';bloqueo='';render();return}m.dist=nuevaMeta.dist;if(!m.nombre)m.nombre=MT.DIST[m.dist].t}
    m.desde=hoy;   /* el plan no empieza antes de este día */
    var v=MT.validar(m,metas,hoy);
    if(!v.ok){if(v.codigo==='mayor'){bloqueo=v.razon;msgMeta=''}else{msgMeta=v.razon;bloqueo=''}render();return}
    bloqueo='';msgMeta='';m.prio=v.rol==='principal'?'A':'B';
    var lista=MT.ordenar(metas.concat([m])), ok=v.rol==='principal'?'Meta principal agregada. Tu plan ya apunta a ella.':'Meta secundaria agregada dentro de tu plan.';
    /* solo los avisos de riesgo que aparecen por agregar esta meta */
    var antes=avisos.map(function(x){return x.clave+x.texto});
    var mios=revisarMetas(lista).filter(function(x){return antes.indexOf(x.clave+x.texto)<0});
    if(mios.length){revisar={lista:lista,avisos:mios,clave:MT.clave(m),ok:ok};render();return}
    guardarMeta(lista,ok);
  }},'Agregar meta'));
  if(msgMeta)c.appendChild(h('p',{class:'small mut',role:'status',text:msgMeta}));
  c.appendChild(h('p',{class:'small mut',text:'Las reglas usan guías generales de entrenamiento. No sustituyen a un médico.'}));
  return c;
}
/* Editar una meta: nombre, fecha, tipo y distancia, con las mismas reglas que al agregarla. */
function formEditarMeta(m,metas,avisos,id){
  var v=ed.borrador, hoy=hoyS(), box=h('div',{class:'marca-form'}), k=MT.clave(m);
  var otras=metas.filter(function(x){return MT.clave(x)!==k}), mpO=MT.principal(otras,hoy), lim=mpO?MT.esfuerzo(mpO):99;
  box.appendChild(h('label',{for:'em-n'},'Nombre',campoEd(id,'nombre','em-n',{type:'text',maxlength:'60'},v.nombre)));
  box.appendChild(h('label',{for:'em-f'},'Fecha',campoEd(id,'fecha','em-f',m.lograda?{type:'date'}:{type:'date',min:hoy},v.fecha)));
  box.appendChild(grupoEd('Tipo',chipsEd(id,Object.keys(MT.TIPOS).map(function(t){return [t,MT.TIPOS[t].t]}),v.tipo,function(t){edSet(id,{tipo:t,dist:t==='calle'?(MT.DIST[v.dist]&&MT.DIST[v.dist].tipo==='calle'?v.dist:'21k'):t==='triatlon'?'703':''})})));
  if(v.tipo==='montana')box.appendChild(h('div',{class:'row dos'},h('label',{for:'em-k'},'Distancia (km)',campoEd(id,'km','em-k',{type:'number',min:'1',max:'300',step:'0.5',inputmode:'decimal'},v.km)),h('label',{for:'em-d'},'Desnivel de subida (m)',campoEd(id,'desnivel','em-d',{type:'number',min:'0',max:'15000',step:'50',inputmode:'numeric'},v.desnivel))));
  else box.appendChild(grupoEd('Distancia',chipsEd(id,Object.keys(MT.DIST).filter(function(d){return MT.DIST[d].tipo===v.tipo}).map(function(d){var mayor=!m.lograda&&!!mpO&&MT.DIST[d].n>lim;return [d,MT.DIST[d].t+(mayor?' · bloqueada':'')]}),v.dist,function(d){edSet(id,{dist:d})})));
  box.appendChild(barraGuardar(id,function(b){
    var n=Object.assign({},m,{nombre:String(b.nombre||'').trim()||m.nombre,fecha:b.fecha,tipo:b.tipo});delete n.dist;delete n.km;delete n.desnivel;
    if(b.tipo==='montana'){n.km=Math.round(parseFloat(b.km)*2)/2;n.desnivel=Math.round(parseFloat(b.desnivel)||0)}else n.dist=b.dist;
    var val=MT.validarEdicion(m,n,metas,hoy);if(!val.ok)return {ok:false,razon:val.razon};
    n.prio=val.prio;
    var lista=MT.ordenar(otras.concat([n]));
    if(!b._riesgo&&!m.lograda){var antes=avisos.map(function(x){return x.clave+x.texto});
      var nuevos=revisarMetas(lista).filter(function(x){return x.nivel==='rojo'&&antes.indexOf(x.clave+x.texto)<0});
      if(nuevos.length)return {ok:false,razon:'Con este cambio hay un riesgo alto: '+nuevos.map(function(x){return x.texto}).join(' ')+' Si aun así lo quieres, toca Guardar otra vez.',patch:{_riesgo:true}}}
    var patch={metas:lista}, nk=MT.clave(n);
    if(nk!==k&&perfil().marcas){var t={};Object.keys(perfil().marcas).forEach(function(d){t[d]=perfil().marcas[d].map(function(x){return x.metaId===k?Object.assign({},x,{metaId:nk}):x})});patch.marcas=t}
    guardarPerfil(patch);msgMeta='Meta actualizada.';
  },'Guardar cambios'));
  return box;
}
/* Marcar como lograda: tiempo y cómo te sentiste; queda como resultado (marca de carrera) y activa la recuperación. */
function formLogro(m,id){
  var v=ed.borrador, hoy=hoyS(), k=MT.clave(m), box=h('div',{class:'marca-form'});
  box.appendChild(h('div',{class:'kicker',text:'Resultado de '+m.nombre}));
  box.appendChild(h('div',{class:'row dos'},h('label',{for:'lg-f'},'Fecha',campoEd(id,'fecha','lg-f',{type:'date',max:hoy},v.fecha)),h('label',{for:'lg-t'},'Tiempo (h:mm:ss)',campoEd(id,'tiempo','lg-t',{type:'text',inputmode:'numeric',autocomplete:'off',placeholder:'Ej. 1:58:30'},v.tiempo))));
  box.appendChild(grupoEd('Cómo me sentí (1 muy mal · 5 al límite)',chipsEd(id,[1,2,3,4,5].map(function(n){return [n,String(n)]}),v.sent,function(n){edSet(id,{sent:v.sent===n?0:n})},'sent')));
  box.appendChild(barraGuardar(id,function(b){
    var seg=null;if(String(b.tiempo||'').trim()){seg=MR.aSeg(b.tiempo);if(!seg)return {ok:false,razon:'El tiempo va como h:mm:ss o mm:ss (por ejemplo 1:58:30).'}}
    var pf=perfil(), prev=RC.previaKm(RC.eventos(pf),b.fecha,pf.exp);
    var r=MT.lograr(pf.metas||[],k,{fecha:b.fecha,seg:seg,sent:b.sent},hoy);if(!r.ok)return r;
    var lista=r.metas.map(function(x){return MT.clave(x)===k?Object.assign({},x,{resultado:Object.assign({},x.resultado,{prevKm:prev})}):x}), hecha=lista.filter(function(x){return MT.clave(x)===k})[0];
    var ex=Object.assign({},pf.exp), d=MT.distDe(hecha);if(d&&MT.esfuerzo(hecha)>MT.nivelExp(ex))ex.max=d;
    var mk=MR.marcaDeMeta(hecha,{fecha:b.fecha,seg:seg,sent:b.sent}), todas=MR.sinMeta(pf.marcas,k), res=MR.agregar(todas[mk.disc],mk.marca);todas[mk.disc]=res.lista;
    guardarPerfil({metas:lista,exp:ex,marcas:todas});archivarMarcas(mk.disc,res.archivadas);
    var rec=RC.semana(perfil(),RC.semanaRec({fecha:b.fecha},startIdx()),startIdx(),expP());
    msgMeta='¡Lo lograste! '+hecha.nombre+' quedó en tus resultados.'+(rec?' '+rec.motivo+': '+rec.red+'% menos volumen'+(rec.descanso.length?' y '+rec.descanso.length+(rec.descanso.length===1?' día':' días')+' de descanso completo':'')+'.':'');
  },'Guardar resultado'));
  return box;
}
function archivarMarcas(disc,archivadas){
  if(!archivadas||!archivadas.length||!db)return;
  var a=Object.assign({},S.archivo),am=Object.assign({},a.marcas);am[disc]=MR.archivar(am[disc],archivadas);a.marcas=am;S.archivo=a;
  db.doc('perfil/archivo').set(a).catch(function(){msg='No se pudieron archivar las marcas viejas.';render()});
}
/* Agregar o editar un peso: fecha (hoy por defecto) y kg entre 30 y 250. */
function formPeso(id,desde){
  var v=ed.borrador, sid=idSeguro(id), box=h('div',{class:'marca-form'});
  box.appendChild(h('div',{class:'row dos'},h('label',{for:'pf-'+sid},'Fecha',campoEd(id,'fecha','pf-'+sid,{type:'date',max:hoyS()},v.fecha)),h('label',{for:'pk-'+sid},'Peso (kg)',campoEd(id,'kg','pk-'+sid,{type:'number',min:'30',max:'250',step:'0.1',inputmode:'decimal',placeholder:'Ej. 92.4'},v.kg))));
  box.appendChild(barraGuardar(id,function(b){
    var c=ED.cambiosPeso(S.pesos,desde,b.fecha,b.kg,hoyS(),b._reemplazar&&b._fechaR===b.fecha);
    if(!c.ok)return c.conflicto?{ok:false,razon:c.razon+' Toca Guardar otra vez para reemplazarlo.',patch:{_reemplazar:true,_fechaR:b.fecha}}:c;
    c.del.forEach(function(k){borrar('pesos',k)});Object.keys(c.set).forEach(function(k){guardar('pesos',k,c.set[k])});
  },desde?'Guardar cambios':'Guardar peso'));
  return box;
}
function tarjetaExperiencia(p){
  var e0=p.exp||{}, exM=expP().max, ec=expP();
  return tarjetaEd('exp','Mi experiencia',{max:e0.max||'',larga:e0.larga||'',recuperacion:p.recuperacion||'normal'},function(v){return [
    exM&&exM!==(e0.max||'')?h('p',{class:'small',text:'Por tus marcas de carrera tomo como más larga: '+(MT.EXP.filter(function(e){return e[0]===exM})[0]||['',''])[1]+'.'}):null,
    h('p',{class:'small mut',text:'¿Cuál es la prueba más larga que has terminado? Con esto reviso si tus metas son seguras. Se actualiza sola cuando marcas una meta como lograda.'}),
    chipsEd('exp',MT.EXP,v.max,function(x){edSet('exp',{max:x})}),
    h('label',{for:'lr'},'Tu salida más larga del último mes (km)',campoEd('exp','larga','lr',{type:'number',min:'0',max:'50',step:'0.5',inputmode:'decimal',placeholder:ec.largaDeMarcas?'De tus marcas: '+ec.larga+' km':'Ej. 8'},v.larga),
      h('span',{class:'small mut',style:'font-weight:400',text:'Con esto tu plan empieza en tu nivel real. Si lo dejas vacío, uso un valor seguro según tu experiencia.'})),
    grupoEd('Recuperación después de una carrera',chipsEd('exp',Object.keys(RC.AGRESIVIDAD).map(function(x){return [x,RC.AGRESIVIDAD[x].t]}),v.recuperacion,function(x){edSet('exp',{recuperacion:x})})),
    h('p',{class:'small mut',text:'Conservador baja más el volumen y da un día extra de descanso; Exigente baja menos.'})]},
    function(b){var e=Object.assign({},perfil().exp);if(b.max)e.max=b.max;else delete e.max;var x=parseFloat(b.larga);if(x>0)e.larga=Math.min(50,Math.round(x*2)/2);else delete e.larga;guardarPerfil({exp:e,recuperacion:b.recuperacion})});
}
function objetivos(w){var o=[];if(w.km&&!w.carrera)o.push(w.km+' km');if(w.desnivel)o.push(w.desnivel+' m subida');if(w.bici)o.push(w.bici+' h bici');return o.join(' · ')}
function tarjetaPlan(){
  var hoy=hoyS(), m=metaPrincipal(), rec=MT.recuperacion(metasP(),hoy), c=h('div',{class:'card'},h('h2',{text:'Mi plan'}));
  if(rec)c.appendChild(h('div',{class:'plan-hero'},h('div',{class:'kicker',text:'Después de '+rec.meta.nombre}),h('div',{class:'plan-sem',text:'Recuperación'}),
    h('div',{class:'row'},h('span',{class:'pill ok',text:'Semana '+rec.k+' de '+rec.R})),h('p',{class:'small',text:FASES.recuperacion.f})));
  var pl=m&&planDe(m);
  if(!pl){c.appendChild(h('p',{class:'mut small',text:rec?'Cuando estés listo, agrega tu siguiente meta: será la principal y armo su plan.':m?'Tu meta principal no tiene un tipo y distancia reconocibles, así que no puedo armar fases.':'Agrega una meta y será tu meta principal: armo tu plan por fases (base, desarrollo, afinación y recuperación) hasta la fecha.'}));return c}
  var s=semanaPlan(pl,hoy);
  if(!s){c.appendChild(h('p',{class:'mut small',text:'Tu meta principal ya pasó.'}));return c}
  var f=s.pre?FASES.pre:FASES[s.fase], obj=s.carrera?'':objetivos(s);
  c.appendChild(h('div',{class:'plan-hero'},
    h('div',{class:'kicker',text:'Hacia '+m.nombre+' · '+fmt(m.fecha)}),
    h('div',{class:'plan-sem'},s.pre?h('span',{text:'Empieza en '+s.faltan+(s.faltan===1?' semana':' semanas')}):[h('span',{text:'Semana '+s.k}),h('span',{class:'mut',text:' de '+pl.L})]),
    h('div',{class:'row'},h('span',{class:'pill acc',text:f.t}),s.desc?h('span',{class:'pill',text:'Descarga'}):null,s.carrera?h('span',{class:'pill acc',text:'Semana de la meta'}):null),
    h('p',{class:'small',text:s.carrera?MT.CARRERA:s.desc?MT.DESCARGA:f.f}),
    h('p',{class:'small mut',text:'Disciplinas: '+MT.TIPOS[pl.tipo].enfoque}),
    obj?h('div',{class:'plan-km'},h('span',{class:'num',text:obj}),h('span',{class:'small mut',text:' · sesiones largas '+(s.pre?'máximas por ahora':'de esta semana')})):null));
  /* línea de tiempo: el tono sigue la carga de cada fase */
  var orden=['base','desarrollo','afinacion'], tl=h('div',{class:'fases',role:'img','aria-label':'Fases del plan: '+orden.map(function(x){return FASES[x].t+' '+pl.fases[x]+' semanas'}).join(', ')+', y después recuperación'});
  orden.forEach(function(x){tl.appendChild(h('div',{class:'fs f-'+x,style:'flex:'+pl.fases[x]}))});
  if(!s.pre)tl.appendChild(h('div',{class:'fs-hoy',style:'left:'+((s.k-.5)/pl.L*100)+'%'}));
  c.appendChild(tl);
  c.appendChild(h('div',{class:'leyenda small mut'},orden.map(function(x){return h('span',{class:'f-'+x},h('i'),FASES[x].t+' · '+pl.fases[x])}),h('span',{class:'f-recuperacion'},h('i'),'Recuperación después')));
  if(pl.max<pl.top-.5)c.appendChild(h('div',{class:'note',text:'Con el tiempo que hay, tu salida larga llegará a '+pl.max+' km (lo ideal serían '+pl.top+'). No la subo más de 10% por semana porque subir rápido es lo que más lesiona'+(pl.corto?'. Para llegar completo, el plan necesitaba '+pl.corto+(pl.corto===1?' semana más':' semanas más')+': considera una fecha más lejana o una distancia menor.':'.')}));
  var dLarga=perfilSemana(semIni()).descanso, minL=dLarga&&(perfilSemana(semIni()).minutos||{})[dLarga], kmL=s.pre?s.km:(s.carrera?0:s.km);
  if(minL&&kmL&&kmL*7.5>minL+5)c.appendChild(h('div',{class:'note',text:'Tu salida larga de esta semana ('+kmL+' km) toma unos '+Math.round(kmL*7.5/5)*5+' min a ritmo suave, y tu '+dLarga+' tiene '+minL+'. Sube los minutos de ese día en Perfil → Mi semana (Personalizar por día).'}));
  var lunesHoy=iso(monday(new Date()));
  var lista=h('div',{class:'plan-lista'},pl.sem.map(function(w){var esta=!s.pre&&w.k===s.k;
    return h('div',{class:'pl-row'+(esta?' hoy':'')+(w.lunes<lunesHoy?' pasada':'')},h('span',{class:'pl-k',text:'S'+w.k}),h('span',{class:'pl-f'},h('span',{text:FASES[w.fase].t+(w.desc?' · descarga':'')+(w.carrera?' · meta':'')}),h('span',{class:'small mut',text:fmt(w.lunes)})),h('span',{class:'pl-km',text:w.carrera?'Meta':objetivos(w)}))}));
  c.appendChild(h('details',{class:'plan-det'},h('summary',null,h('span',{class:'t',text:'Ver las '+pl.L+' semanas'})),lista));
  c.appendChild(h('p',{class:'small mut',text:'El coach usa la fase y los objetivos de cada semana al generarla.'}));
  return c;
}
/* ---------- marcas y experiencia por disciplina (cálculos en marcas.js) ---------- */
var MARCA0={abierto:false,disc:null,dist:'5k',tipo:'',sent:0,dato:'tiempo',msg:''};
function idSeguro(k){return String(k).replace(/[^A-Za-z0-9]/g,'_')}
function discsMarcas(p){
  var ks=MR.BASE.map(function(x){return x[0]}).concat((p.extras||[]).map(function(n){return 'x:'+n}));
  Object.keys(p.marcas||{}).concat(Object.keys(p.discExp||{})).forEach(function(k){if(ks.indexOf(k)<0)ks.push(k)});
  return ks;
}
function limpiarDraftsMarca(){Object.keys(drafts).forEach(function(k){if(k.indexOf('mr-')===0)delete drafts[k]})}
function valor(id){var e=document.getElementById('mr-'+id);return e?e.value:''}
function guardarMarca(){
  var p=perfil(), u=marcaUi, disc=u.disc;
  if(disc==='nueva'){var n=valor('nombre').trim().slice(0,30);
    if(!n){u.msg='Escribe el nombre de la disciplina.';render();return}
    if(MR.BASE.some(function(b){return b[1].toLowerCase()===n.toLowerCase()})){u.msg='Esa disciplina ya existe arriba.';render();return}
    var ya=(p.extras||[]).filter(function(e){return e.toLowerCase()===n.toLowerCase()})[0];disc='x:'+(ya||n)}
  var nombreEj=valor('ej').trim(), cat=window.Ejercicios&&Ejercicios.lista.filter(function(x){return x.nombre.toLowerCase()===nombreEj.toLowerCase()})[0];
  var r=MR.limpiar(disc,{fecha:valor('fecha')||hoyS(),nota:valor('nota'),sent:u.sent||null,dist:u.dist,tipo:u.tipo,dato:u.dato,
    km:valor('km'),tiempo:valor('tiempo'),ejercicio:nombreEj,ejId:cat&&cat.id,kg:valor('kg'),reps:valor('reps'),m:valor('m'),kmh:valor('kmh'),min:valor('min')},hoyS());
  if(!r.ok){u.msg=r.razon;render();return}
  if(r.marca.tipo==='carrera')r.marca.prevKm=RC.previaKm(RC.eventos(p),r.marca.fecha,p.exp);
  var todas=Object.assign({},p.marcas), res=MR.agregar(todas[disc],r.marca); todas[disc]=res.lista;
  var patch={marcas:todas};
  if(MR.esPropia(disc)){var nom=disc.slice(2),ext=p.extras||[];if(ext.indexOf(nom)<0&&ext.length<6)patch.extras=ext.concat([nom])}
  /* el perfil tiene tope de 64 KB en la base de datos */
  if(JSON.stringify(Object.assign({},p,patch)).length>60000){u.msg='Tu perfil está casi lleno. Borra algunas marcas viejas antes de agregar más.';render();return}
  guardarPerfil(patch);archivarMarcas(disc,res.archivadas);
  limpiarDraftsMarca();
  marcaUi=Object.assign({},MARCA0,{dato:u.dato,msg:'Marca guardada en '+MR.nombreDisc(disc)+'.'});discAbierta=disc;render();
}
function formMarca(p){
  var u=marcaUi, box=h('div',{class:'marca-form'});
  function chips(opts,sel,fn,extra){return h('div',{class:'row'},opts.map(function(o){return h('button',{class:'chip'+(extra?' '+extra:''),'aria-pressed':String(sel===o[0]),onclick:function(){fn(o[0]);render()}},o[1])}))}
  function campo(id,label,attrs){return h('label',{for:'mr-'+id},label,h('input',Object.assign({id:'mr-'+id},attrs)))}
  function grupoC(t,el){return h('div',null,h('div',{class:'small mut',style:'margin-bottom:6px',text:t}),el)}
  var opciones=discsMarcas(p).map(function(k){return [k,MR.nombreDisc(k)]}).concat([['nueva','Otra…']]);
  box.appendChild(grupoC('¿De qué disciplina?',chips(opciones,u.disc,function(k){if(u.disc!==k)limpiarDraftsMarca();u.disc=k;u.msg=''})));
  if(!u.disc){box.appendChild(h('button',{onclick:function(){marcaUi=Object.assign({},MARCA0);render()}},'Cancelar'));return box}
  var d=u.disc, propia=d==='nueva'||MR.esPropia(d), TXT={type:'text',inputmode:'numeric',autocomplete:'off'}, NUM=function(max,step){return {type:'number',min:'0',max:String(max),step:String(step||'any'),inputmode:'decimal'}};
  if(d==='nueva')box.appendChild(campo('nombre','Nombre de la disciplina',{type:'text',maxlength:'30',placeholder:'Ej. Calistenia'}));
  if(d==='correr'){
    box.appendChild(grupoC('Distancia',chips(MR.DIST_CORRER.map(function(x){return [x[0],x[1]]}),u.dist,function(v){u.dist=v})));
    var fila=[];if(u.dist==='otra')fila.push(campo('km','Kilómetros',Object.assign(NUM(500),{placeholder:'Ej. 15'})));
    fila.push(campo('tiempo','Tiempo (h:mm:ss)',Object.assign({},TXT,{placeholder:'Ej. 28:30'})));
    box.appendChild(h('div',{class:'row dos'},fila));
    box.appendChild(grupoC('Tipo',chips(MR.TIPO_CORRER,u.tipo,function(v){u.tipo=u.tipo===v?'':v})));
  } else if(d==='gym'){
    box.appendChild(campo('ej','Ejercicio',{type:'text',maxlength:'60',list:'mr-ejs',placeholder:'Elige o escribe (ej. Sentadilla)',autocomplete:'off'}));
    if(window.Ejercicios)box.appendChild(h('datalist',{id:'mr-ejs'},Ejercicios.lista.map(function(x){return h('option',{value:x.nombre})})));
    var kg=h('input',Object.assign({id:'mr-kg',placeholder:'Ej. 80'},NUM(600,0.5))), reps=h('input',Object.assign({id:'mr-reps',placeholder:'Ej. 5'},NUM(200,1),{inputmode:'numeric'}));
    var est=h('p',{class:'small mut',role:'status'});
    function prev(){var e=MR.epley(kg.value,reps.value);est.textContent=e&&+reps.value>1?'Máximo estimado (Epley): ~'+e+' kg. Es una estimación.':+reps.value>10?'Con más de 10 repeticiones no calculo máximo estimado.':''}
    kg.addEventListener('input',prev);reps.addEventListener('input',prev);setTimeout(prev);
    box.appendChild(h('div',{class:'row dos'},h('label',{for:'mr-kg'},'Peso (kg)',kg),h('label',{for:'mr-reps'},'Repeticiones',reps)));
    box.appendChild(est);
  } else if(d==='natacion'){
    box.appendChild(h('div',{class:'row dos'},campo('m','Distancia (m)',Object.assign(NUM(20000,25),{placeholder:'Ej. 1000'})),campo('tiempo','Tiempo (h:mm:ss)',Object.assign({},TXT,{placeholder:'Ej. 22:00'}))));
  } else if(d==='bici'){
    box.appendChild(campo('km','Distancia (km)',Object.assign(NUM(1000),{placeholder:'Ej. 40'})));
    box.appendChild(h('div',{class:'row dos'},campo('tiempo','Tiempo (h:mm:ss)',Object.assign({},TXT,{placeholder:'Ej. 1:36:00'})),campo('kmh','o velocidad (km/h)',Object.assign(NUM(90),{placeholder:'Ej. 25'}))));
  } else if(propia){
    box.appendChild(grupoC('¿Qué quieres registrar?',chips(MR.DATOS,u.dato,function(v){u.dato=v})));
    if(u.dato==='tiempo')box.appendChild(campo('tiempo','Tiempo (h:mm:ss)',Object.assign({},TXT,{placeholder:'Ej. 12:30'})));
    if(u.dato==='distancia')box.appendChild(campo('km','Distancia (km)',Object.assign(NUM(1000),{placeholder:'Ej. 5'})));
    if(u.dato==='duracion')box.appendChild(campo('min','Duración (min)',Object.assign(NUM(1440,1),{placeholder:'Ej. 45'})));
    if(u.dato==='pesorep')box.appendChild(h('div',{class:'row dos'},campo('kg','Peso (kg)',Object.assign(NUM(600,0.5),{placeholder:'Ej. 10'})),campo('reps','Repeticiones',Object.assign(NUM(500,1),{placeholder:'Ej. 12'}))));
  }
  box.appendChild(campo('fecha','Fecha',{type:'date',max:hoyS(),value:hoyS()}));
  box.appendChild(grupoC('Cómo me sentí (1 muy mal · 5 excelente)',chips([1,2,3,4,5].map(function(n){return [n,String(n)]}),u.sent,function(v){u.sent=u.sent===v?0:v},'sent')));
  box.appendChild(campo('nota','Nota (opcional)',{type:'text',maxlength:'200',placeholder:propia||d==='gym'?'Ej. hago dominadas, llego a 5':'Ej. con calor, subidas al final'}));
  box.appendChild(h('p',{class:'small mut',text:'Llena solo lo que sepas. Una nota sola también cuenta.'}));
  box.appendChild(h('div',{class:'row'},h('button',{class:'p',onclick:guardarMarca},'Guardar marca'),h('button',{onclick:function(){limpiarDraftsMarca();marcaUi=Object.assign({},MARCA0);render()}},'Cancelar')));
  if(u.msg)box.appendChild(h('p',{class:'small',role:'status',text:u.msg}));
  return box;
}
function fichaDisc(k,f){
  var id='ficha:'+k, sid=idSeguro(k), e=edita(id), v=ED.valor(ed,id,Object.assign({unidad:'anios',frecCuando:'actual'},f)), tit='mi experiencia en '+MR.nombreDisc(k).toLowerCase();
  var box=h('div',{class:'ficha '+(e?'editando':'lectura')},h('div',{class:'card-h'},h('div',{class:'kicker',text:'Mi experiencia en '+MR.nombreDisc(k).toLowerCase()}),btnEditar(id,tit,Object.assign({unidad:'anios',frecCuando:'actual'},f))));
  var pr=edPregunta(id);if(pr)box.appendChild(pr);
  function chips(opts,key){return chipsEd(id,opts,v[key],function(x){var p={};p[key]=v[key]===x&&key==='nivel'?null:x;edSet(id,p)},'sm')}
  box.appendChild(h('div',{class:'row dos'},h('label',{for:'fe-'+sid+'-t'},'Tiempo practicándola',campoEd(id,'tiempo','fe-'+sid+'-t',{type:'number',min:'0',max:'60',step:'1',inputmode:'numeric',placeholder:'Ej. 2'},v.tiempo)),h('div',{class:'lbl-chips'},h('span',{class:'small mut',text:'en'}),chips([['meses','Meses'],['anios','Años']],'unidad'))));
  box.appendChild(h('div',{class:'row dos'},h('label',{for:'fe-'+sid+'-f'},'Veces por semana',campoEd(id,'frec','fe-'+sid+'-f',{type:'number',min:'0',max:'14',step:'1',inputmode:'numeric',placeholder:'Ej. 3'},v.frec)),h('div',{class:'lbl-chips'},h('span',{class:'small mut',text:'eso es'}),chips([['actual','Ahora'],['pasada','Antes']],'frecCuando'))));
  box.appendChild(grupoEd('Cómo me siento',chips(MR.NIVELES,'nivel')));
  box.appendChild(h('label',{for:'fe-'+sid+'-u'},'Última vez que la practiqué',campoEd(id,'ultima','fe-'+sid+'-u',{type:'month',max:hoyS().slice(0,7)},v.ultima)));
  var g=barraGuardar(id,function(b){
    var t=parseInt(b.tiempo,10), fr=parseInt(b.frec,10), x={nivel:b.nivel||null,tiempo:t>0?Math.min(t,60):null,unidad:t>0?b.unidad:null,frec:fr>0?Math.min(fr,14):null,frecCuando:fr>0?b.frecCuando:null,ultima:/^\d{4}-\d{2}$/.test(b.ultima||'')?b.ultima:null};
    Object.keys(x).forEach(function(z){if(x[z]==null)delete x[z]});
    var de=Object.assign({},perfil().discExp);if(Object.keys(x).length)de[k]=x;else delete de[k];guardarPerfil({discExp:de});
  });if(g)box.appendChild(g);
  return box;
}
function tarjetaMarcas(p){
  if(!marcaUi)marcaUi=Object.assign({},MARCA0);
  var c=h('div',{class:'card'},h('h2',{text:'Marcas y experiencia'}),
    h('p',{class:'small mut',text:'Tus mejores tiempos, pesos y notas por disciplina. El coach recibe solo un resumen de una línea de lo que entrenas esa semana.'}));
  if(marcaUi.abierto)c.appendChild(formMarca(p));
  else{c.appendChild(h('button',{class:'p',onclick:function(){marcaUi=Object.assign({},MARCA0,{abierto:true,dato:marcaUi.dato});render()}},'Agregar marca'));
    if(marcaUi.msg)c.appendChild(h('p',{class:'small mut',role:'status',text:marcaUi.msg}))}
  var resl=MR.resultados(p.marcas);
  if(resl.length)c.appendChild(h('div',{class:'mk-lista resultados'},h('div',{class:'kicker',text:'Resultados'}),resl.slice(0,8).map(function(x){var m=x.marca;
    return h('div',{class:'mk-row'},h('div',null,h('div',{text:(m.metaId?m.nota+' · ':'')+MR.textoMarca(x.disc,Object.assign({},m,{nota:m.metaId?null:m.nota}))}),h('div',{class:'small mut',text:fmt(m.fecha)+(m.fecha.slice(0,4)!==hoyS().slice(0,4)?' '+m.fecha.slice(0,4):'')+(m.sent?' · me sentí '+m.sent+'/5':'')})))})));
  discsMarcas(p).forEach(function(k){
    var lista=((p.marcas||{})[k]||[]).slice().sort(function(a,b){return a.fecha<b.fecha?1:-1}), ficha=(p.discExp||{})[k]||{}, arch=(((S.archivo||{}).marcas||{})[k]||[]);
    var res=MR.resumen(k,ficha,lista);
    var det=h('details',{class:'disc-det',open:discAbierta===k},h('summary',null,h('span',{class:'t'},h('b',{text:MR.nombreDisc(k)}),h('div',{class:'small mut',text:res?res.slice(res.indexOf(':')+2):'Sin datos todavía'})),h('span',{class:'small mut',text:lista.length?lista.length+(lista.length===1?' marca':' marcas'):''})));
    det.addEventListener('toggle',function(){if(det.open)discAbierta=k;else if(discAbierta===k)discAbierta=null});
    det.appendChild(fichaDisc(k,ficha));
    if(lista.length)det.appendChild(h('div',{class:'mk-lista'},h('div',{class:'kicker',text:'Marcas'}),lista.map(function(m){
      return h('div',{class:'mk-row'},h('div',null,h('div',{text:MR.textoMarca(k,m)}),h('div',{class:'small mut',text:fmt(m.fecha)+(m.fecha.slice(0,4)!==hoyS().slice(0,4)?' '+m.fecha.slice(0,4):'')+(m.sent?' · me sentí '+m.sent+'/5':'')})),
        h('button',{class:'link','aria-label':'Borrar marca del '+fmt(m.fecha),onclick:function(){var t=Object.assign({},perfil().marcas);t[k]=(t[k]||[]).filter(function(x){return x.id!==m.id});if(!t[k].length)delete t[k];guardarPerfil({marcas:t});render()}},'Borrar'))})));
    if(arch.length)det.appendChild(h('p',{class:'small mut',text:arch.length+(arch.length===1?' marca archivada':' marcas archivadas')+' (las más viejas; se guardan '+MR.MAX+' por disciplina).'}));
    c.appendChild(det);
  });
  return c;
}
function tarjetaConexiones(){
  function fila(nombre,que){return h('div',{class:'meta'},h('div',{class:'row sp'},h('b',{text:nombre}),h('span',{class:'pill',text:'Próximamente'})),h('p',{class:'small mut',text:que}),h('button',{disabled:true},'Conectar '+nombre))}
  return h('div',{class:'card'},h('h2',{text:'Conexiones'}),
    fila('Strava','Importar tus carreras y entrenos para que el coach sepa lo que ya hiciste y llene tu historial solo.'),
    fila('Apple Watch','Leer distancia, ritmo y pulso desde Apple Salud. Necesitará un atajo de iPhone o una app nativa.'));
}
function grupo(titulo,clase,sel,fn){return h('div',null,h('div',{class:'small mut',style:'margin-bottom:6px',text:titulo}),h('div',{class:'row'},DIAS.map(function(d){return h('button',{class:'chip '+clase,'aria-pressed':String(sel.indexOf(d)>=0),onclick:function(){fn(d)}},d)})))}

/* ---------- render ---------- */
/* No redibujar mientras hay un dedo o clic en curso: si un guardado termina entre mousedown y mouseup, el botón se reemplazaría y el toque se perdería. */
var pulsando=false, renderPendiente=false;
document.addEventListener('pointerdown',function(){pulsando=true},true);
['pointerup','pointercancel'].forEach(function(ev){document.addEventListener(ev,function(){pulsando=false;if(renderPendiente){renderPendiente=false;setTimeout(render,60)}},true)});
function render(){
  if(pulsando){renderPendiente=true;return}
  var view=document.getElementById('view'), y=window.scrollY;
  view.querySelectorAll('input[id],textarea[id]').forEach(function(e){if(e.type!=='checkbox'&&e.type!=='range'&&!e.dataset.ed)drafts[e.id]=e.value});
  var ae=document.activeElement, keep=ae&&ae.id&&view.contains(ae)?{id:ae.id,s:ae.selectionStart,e:ae.selectionEnd}:null;
  var nodes={hoy:vistaHoy,check:vistaCheck,coach:vistaCoach,prog:vistaProg,perfil:vistaPerfil}[tab]();
  view.replaceChildren.apply(view,nodes);
  view.querySelectorAll('input[id],textarea[id]').forEach(function(e){if(e.type!=='checkbox'&&e.type!=='range'&&!e.dataset.ed&&drafts[e.id]!==undefined&&drafts[e.id]!==e.value)e.value=drafts[e.id]});
  var nav=document.getElementById('nav');nav.replaceChildren.apply(nav,TABS.map(function(t){
    var b=h('button',{'aria-label':t[1],onclick:function(){tab=t[0];msg='';reintento=null;drafts={};render();window.scrollTo(0,0)}});b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+ICON[t[0]]+'</svg><span>'+t[1]+'</span>';
    if(tab===t[0])b.setAttribute('aria-current','page');return b}));
  if(keep){var el=document.getElementById(keep.id);if(el){el.focus();try{el.setSelectionRange(keep.s,keep.e)}catch(e){}}}
  window.scrollTo(0,y);
}

function estadoDb(t){var e=document.getElementById('estadoDb');e.dataset.s=t==='Guardado en línea'?'ok':t==='Sin conexión'?'bad':'wait';e.title=t;e.replaceChildren(h('span',{class:'sr',text:t}))}

function subs(){
  var vivo=false;
  function ok(){if(!vivo){vivo=true;estadoDb('Guardado en línea')}}
  db.doc('perfil/yo').onSnapshot(function(s){S.perfil=s.exists?s.data():{};ok();migrarMetas();render()},function(){estadoDb('Sin conexión')});
  db.doc('perfil/archivo').onSnapshot(function(s){S.archivo=s.exists?s.data():{};render()},function(){});
  ['semanas','pesos','molestias'].forEach(function(c){db.collection(c).onSnapshot(function(q){var o={};q.docs.forEach(function(d){o[d.id]=d.data()});S[c]=o;ok();render()},function(){estadoDb('Sin conexión')})});
}


/* Metas creadas antes de guardar "desde": su plan empieza esta semana, no en el pasado. */
function migrarMetas(){
  var ms=perfil().metas||[], hoy=hoyS();
  if(!ms.some(function(m){return !m.desde&&MT.activa(m,hoy)}))return;
  guardarPerfil({metas:ms.map(function(m){return !m.desde&&MT.activa(m,hoy)?Object.assign({},m,{desde:hoy}):m})});
}
function reset(){S={perfil:{},semanas:{},pesos:{},molestias:{},archivo:{}};marcaUi=Object.assign({},MARCA0);discAbierta=null;chat=[];drafts={};msg='';reintento=null;tab='hoy';busy=false;razon=false;lastTriage=null;draftMood=null;revisar=null;msgMeta='';bloqueo='';quitarMeta=null;nuevaMeta={tipo:'calle',dist:null};ed=ED.vacio();borrarPeso=null;semAbiertas={}}
window.EntrenadorApp={
  start:function(b){reset();db=b.db;sample=b.sample;descargas=b.descargas;gymSearch=b.gymSearch||null;acct=b.account||null;estadoDb('Conectando');render();subs()},
  stop:function(){reset();db=null;sample=null;descargas=null;acct=null;var v=document.getElementById('view');v.replaceChildren();var n=document.getElementById('nav');n.replaceChildren()},
  status:estadoDb
};
})();
