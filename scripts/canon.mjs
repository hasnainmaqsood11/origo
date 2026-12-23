export function side(n){ if(n==='Orbicularis_oris_muscler'||/[a-z)]r$/.test(n)) return 'r'; if(/[a-z)]l$/.test(n)) return 'l'; return ''}
const single=new Set(['Diaphragm','Transverse_arytenoid_muscle','Linea_alba']);
export function canon(n){ let s=single.has(n)?n:n.slice(0,-1);
 s=s.replace(/[()]/g,'').replace(/_/g,' ').replace(/ muscles?\b/gi,'').toLowerCase().trim();
 s=s.replace(/^.*\b(head|part|parts|belly) of /,'').replace(/^intermediate tendon of /,'').replace(/^tendon of /,'');
 if(s==='adductor minimus') s='adductor magnus'; if(s==='bucinator') s='buccinator'; if(s==='levator nasolabialis') s='levator labii superioris alaeque nasi';
 return s.replace(/ manus$/,'').replace(/ /g,'-'); }
