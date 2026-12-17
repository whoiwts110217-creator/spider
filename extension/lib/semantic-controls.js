// Semantic targeting: exact identity, no positional guessing. No actions or network calls here.
function normLabel(v){return String(v??"").normalize("NFKC").replace(/\s+/g," ").trim().toLowerCase()}
export function resolveControl(items,target){
 if(!target||typeof target!=="object"||!normLabel(target.role)||!normLabel(target.label))return {ok:false,reason:"Specify both role and label"};
 const allowed=["domId","testId","aid","cls"];
 const stable=target.stable&&typeof target.stable==="object"?Object.entries(target.stable).filter(([k,v])=>allowed.includes(k)&&typeof v==="string"&&v.trim()):[];
 const same=(Array.isArray(items)?items:[]).filter(c=>normLabel(c.role??c.type)===normLabel(target.role)&&normLabel(c.label??c.name)===normLabel(target.label)&&stable.every(([k,v])=>String(c.stable?.[k]??c[k]??"")===v));
 if(same.length!==1)return {ok:false,reason:same.length?"Ambiguous control: "+same.length+" exact matches":"Control not present in current inventory"};
 const c=same[0];if(c.disabled||c.enabled===false||c.pw||c.secret||normLabel(c.role??c.type)==="password")return {ok:false,reason:"Control disabled or protected"};
 const id=c.id??c.n;if(!Number.isInteger(id)||id<1)return {ok:false,reason:"Invalid current control ID"};
 return {ok:true,item:c,id};
}
export function targetFrom(el){if(!el)return null;const stable={};for(const k of ["domId","testId","aid","cls"]){const v=el.stable?.[k]??el[k];if(typeof v==="string"&&v.trim())stable[k]=v;}return {label:el.label??el.name,role:el.role??el.type,stable}}
export const CONTROL_PRESETS = [
  {
    "name": "Drive instructions",
    "steps": "Search the exact filename; open the matching file; read every part in sequence; report coverage and any unavailable text. Do not assume recent-file position."
  },
  {
    "name": "Browser form",
    "steps": "Identify fields by role and label; fill only user-authorized nonsecret values; verify the draft; request approval for submission."
  },
  {
    "name": "Windows app controls",
    "steps": "List the intended window's controls; use exact type/name and AutomationId where available; refresh if stale; avoid coordinate recording."
  },
  {
    "name": "File Explorer",
    "steps": "Identify folder/address/search controls or use an approved path; verify the displayed folder and exact filename before opening."
  },
  {
    "name": "Clicker controller",
    "steps": "Locate controls by role and label; read current configuration; prepare a dry run; verify target process and count; only start a real run when authorized."
  },
  {
    "name": "Poho practice",
    "steps": "Use semantic menus first; use local visual observation for the game canvas where necessary; test a short practice sequence, verify response, then stop."
  }
];
