import {deacc} from './parser.js';

// ===== Malla oficial Ing. Civil Informática – U. Autónoma (nombres del folleto oficial; créditos y prerrequisitos de mallapp.cl) =====
// [id, código, nombre, semestre, créditos SCT, prerrequisitos, área]  área: b básica, p profesional, g general, x práctica
export const MALLA = [
  [1,'INSCT104','Introducción a las Matemáticas',1,10,[],'b'],
  [2,'INSCT105','Introducción a la Ingeniería',1,6,[],'p'],
  [3,'INSCT110','Introducción a la Programación',1,8,[],'p'],
  [4,'INSCT106','Fundamentos de Hardware',1,3,[],'p'],
  [5,'UA100','Electivo de Desarrollo del Pensamiento',1,3,[],'g'],
  [6,'INSCT107','Álgebra',2,7,[1],'b'],
  [7,'INSCT108','Cálculo I',2,7,[1],'b'],
  [8,'INSCT109','Química y Medio Ambiente',2,6,[],'b'],
  [9,'INSCT305','Programación Orientada a Objetos',2,6,[3],'p'],
  [10,'UA200','Electivo de Comunicación',2,3,[],'g'],
  [11,'INSCT111','Álgebra Lineal',3,6,[6],'b'],
  [12,'INSCT112','Cálculo II',3,7,[7],'b'],
  [13,'INSCT113','Física Mecánica',3,6,[7],'b'],
  [14,'INSCT306','Fundamentos de Estructuras de Datos',3,5,[9],'p'],
  [15,'UA201','Electivo de Comunicación',3,3,[],'g'],
  [16,'INSCT114','Probabilidad y Estadística Computacional',4,4,[11],'b'],
  [17,'INSCT115','Cálculo III',4,7,[12],'b'],
  [18,'ICFCT403','Redes y Comunicaciones',4,5,[4],'p'],
  [19,'ICFCT402','Fundamentos de IoT',4,8,[14],'p'],
  [20,'ICFCT401','Ciencia de Materiales para Electrónica Moderna',4,5,[13],'p'],
  [21,'IICT304','Inglés I',4,4,[],'p'],
  [22,'INSCT116','Ecuaciones Diferenciales',5,7,[17],'b'],
  [23,'ICFCT702','Bases de Datos I',5,6,[14],'p'],
  [24,'IICT502','Inferencia Estadística',5,4,[16],'p'],
  [25,'','Análisis y Modelamiento de Sistemas',5,6,[19],'p'],
  [26,'IICT501','Seguridad de Redes',5,5,[18],'p'],
  [27,'IICT405','Inglés II',5,4,[21],'p'],
  [28,'INSCT119','Electricidad y Electromagnetismo',6,6,[22],'b'],
  [29,'INSCT127','Desarrollo de Aplicaciones Web',6,4,[25],'p'],
  [30,'INSCT120','Procesos Termodinámicos',6,6,[8],'p'],
  [31,'ICFCT801','Big Data',6,4,[23],'p'],
  [32,'ICFCT803','Base de Datos II',6,4,[23],'p'],
  [33,'IICT505','Inglés III',6,4,[27],'p'],
  [34,'ICFCT701','Ingeniería de Software',7,7,[25],'p'],
  [35,'ICFCT903','Desarrollo de Aplicaciones Móviles',7,5,[29],'p'],
  [36,'INSCT117','Programación Científica',7,5,[32],'p'],
  [37,'INSCT118','Contabilidad y Costos',7,4,[],'p'],
  [38,'ICFCT802','Sistemas Operativos',7,4,[26],'p'],
  [39,'IICT805','Inglés IV',7,4,[33],'p'],
  [40,'ICFCT801','Arquitectura de Software',8,8,[34],'p'],
  [41,'ICFCT1001','Gestión de Proyectos Complejos',8,4,[37],'p'],
  [42,'INSCT121','Ciencia de Datos e Inteligencia de Negocios',8,4,[31],'p'],
  [43,'INSCT128','Machine Learning',8,4,[36],'p'],
  [44,'INSCT124','Consultoría Informática',8,8,[35],'p'],
  [45,'UA300','Electivo de Desarrollo Personal',8,3,[],'g'],
  [60,'','Práctica I',8,12,{desde:1,hasta:41},'x'],
  [46,'INSCT123','Economía y Finanzas',9,4,[37],'p'],
  [47,'INSCT125','Formulación y Evaluación de Proyectos',9,5,[41],'p'],
  [48,'ICFCT1002','Inteligencia Artificial',9,6,[43],'p'],
  [49,'ICFCT802','Infraestructura y Servicios Cloud',9,5,[33],'p'],
  [50,'ICFCT1003','Especialidad I',9,5,[40],'p'],
  [51,'UA400','Electivo de Ética',9,3,[],'g'],
  [52,'INSCT122','Arquitectura Empresarial y Liderazgo Corporativo',10,6,[46],'p'],
  [53,'INSCT126','Derecho de Empresa y Legislación Laboral',10,3,[],'p'],
  [54,'ICFCT902','Especialidad II',10,6,[],'p'],
  [55,'INSCT129','Especialidad III',10,6,[],'p'],
  [56,'','Trabajo de Título I',10,8,[44],'p'],
  [57,'UA500','Electivo de Responsabilidad Social',10,3,[],'g'],
  [61,'','Práctica II',10,12,{desde:1,hasta:53},'x'],
  [58,'ICFCT1101','Especialidad IV',11,4,[],'p'],
  [59,'INSCT130','Trabajo de Título II',11,18,{desde:1,hasta:57},'p'],
].map(([id,cod,nom,sem,cr,pre,area])=>({id,cod,nom,sem,cr,pre,area}));
export const BY_ID = Object.fromEntries(MALLA.map(r=>[r.id,r]));
export function prereqIds(r){ if(Array.isArray(r.pre)) return r.pre; const o=[]; for(let i=r.pre.desde;i<=r.pre.hasta;i++) if(BY_ID[i]) o.push(i); return o; }
export function prereqText(r){ if(Array.isArray(r.pre)) return r.pre.length? r.pre.map(i=>BY_ID[i].nom).join(', ') : 'Sin prerrequisitos'; return `Todos los ramos del 1 al ${r.pre.hasta} de la malla`; }
export const DESC=(()=>{ const kids={}; MALLA.forEach(r=>prereqIds(r).forEach(p=>(kids[p]??=[]).push(r.id))); const memo={};
  const walk=id=>{ if(memo[id]) return memo[id]; const s=new Set(); (kids[id]||[]).forEach(k=>{s.add(k);walk(k).forEach(x=>s.add(x));}); return memo[id]=s; };
  return Object.fromEntries(MALLA.map(r=>[r.id,walk(r.id).size])); })();

// ===== Nombres de los Excel → ramos de la malla oficial =====
export const keyName=s=>deacc(s).toUpperCase().replace(/\(EV\.? ?CICLO\)/g,'').replace(/[.()]/g,' ').replace(/\s+/g,' ').trim();
export const ALIAS={
 'ALGEBRA':6,'ALGEBRA LINEAL':11,'ANALISIS Y MODELADO DE SISTEMAS':25,'ANALISIS Y MODELAMIENTO DE SISTEMAS':25,'APRENDIZAJE ACTIVO':5,
 'ARQUITECTURA DE SOFTWARE':40,'ARQUITECTURA EMPRESARIAL Y LID':52,'BASE DE DATOS II':32,'BASES DE DATOS II':32,'BASE DE DATOS I':23,'BASES DE DATOS I':23,
 'BIG DATA':31,'CALCULO I':7,'CALCULO II':12,'CALCULO III':17,'CCIA DATOS E INTELIGENCIA NEGOCIOS':42,'CIENCIA MATERIALES PARA ELECTRICIDAD':20,
 'COMUNICACION I':10,'COMUNICACION EN CONTEXTO':10,'COMUNICACION Y ARGUMENTACION':15,'CONSUL INFORMATICA':44,'CONTABILIDAD Y COSTOS':37,
 'DERECHO DE EMPRESA Y LEGISLACION LABORAL':53,'DESARROLLO PERSONAL Y PLAN DE VIDA':45,'DESARRROLLO APLICACIONES WEB':29,'DESARROLLO APLICACIONES WEB':29,
 'DSLLO DE APLICACIONES MOVILES':35,'ECONOMIA Y FINANZAS':46,'ECUACIONES DIFERENCIALES':22,'ELECTRICIDAD Y ELECTROMAGNETISMO':28,
 'EMPRENDIMIENTOS COMUNITARIOS':57,'RESPONSABILIDAD SOCIAL':57,'ETICA':51,'ESPECIALIDAD I':50,'ESPECIALIDAD II':54,'ESPECIALIDAD III':55,'ESPECIALIDAD IV':58,
 'FISICA MECANICA':13,'FORMILACION Y EVALUACION DE PR':47,'FORMULACION Y EVALUACION DE PR':47,'FUNDAMENTO DE ESTRUCTURA DE DATOS':14,'FUNDAMETOS DE ESTRUCTURA DE DATOS':14,
 'FUNDAMENTOS DE ESTRUCTURA DE DATOS':14,'FUNDAMENTOS DE HW':4,'FUNDAMENTOS DE IOT':19,'GESTION PROYECTOS COMPLEJOS':41,'INFERENCIA ESTADISTICA':24,
 'INFRAESTRUCTURA Y SERVICIOS CI':49,'INGENIERIA DE SOFTWERE':34,'INGENIERIA DE SOFTWARE':34,'INGLES I':21,'INGLES II':27,'INGLES III':33,'INGLES IV':39,
 'INTELIGENCIA ARTIFICIAL':48,'INTRODUCCION A LA INGENIERIA':2,'INTRODUCCION A LA PROGRAMACION':3,'INTRODUCCION A LAS MATEMATICAS':1,'MACHINE LEARNING':43,
 'PRACTICA I':60,'PRACTICA II':61,'PROBABILIDAD Y ESTADISTICA COMPUTACIONAL':16,'PROCESOS TERMODINAMICOS':30,'PROGRA ORIENT OBJETOS':9,
 'PROGRAMACION ORIENTADA A OBJETOS':9,'PROGRAMACION CIENTIFICA':36,'QUIMICA Y MEDIO AMBIENTE':8,'REDES Y COMUNICACIONES':18,'SEGURIDAD DE REDES':26,
 'SISTEMAS OPERATIVOS':38,'TRABAJO DE TITULO':59,'TRABAJO DE TITULO I':56,'TRABAJO DE TITULO II':59,
};
export function matchCourse(name){
  const n=keyName(name); if(ALIAS[n]) return ALIAS[n];
  const hit=MALLA.find(r=>keyName(r.nom)===n); return hit? hit.id : 0;
}

