import { api } from './api.js';
const query=params=>new URLSearchParams(Object.entries(params??{}).filter(([,v])=>v!==''&&v!=null)).toString();
const base='/sales';
const action=(path,method,body,csrf)=>api(base+path,{method,headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(body)});
const enc=encodeURIComponent;
export default {
  list: params=>api(base+'?'+query(params)),
  get: id=>api(base+'/'+enc(id)),
  tables: params=>api(base+'/tables?'+query(params)),
  products: params=>api(base+'/products?'+query(params)),
  clients: params=>api(base+'/clients?'+query(params)),
  dayUseSettings: ()=>api(base+'/day-use/settings'),
  updateDayUseSettings: (data,csrf)=>action('/day-use/settings','PATCH',data,csrf),
  addDayUse: (id,data,csrf)=>action('/'+enc(id)+'/day-use','POST',data,csrf),
  cash: ()=>api(base+'/cash'),
  open: (data,csrf)=>action('','POST',data,csrf),
  add: (id,data,csrf)=>action('/'+enc(id)+'/items','POST',data,csrf),
  update: (id,itemId,data,csrf)=>action('/'+enc(id)+'/items/'+enc(itemId),'PATCH',data,csrf),
  transfer: (id,data,csrf)=>action('/'+enc(id)+'/transfer','POST',data,csrf),
  close: (id,data,csrf)=>action('/'+enc(id)+'/close','POST',data,csrf),
  correctionPreview: id=>api(base+'/'+enc(id)+'/correction'),
  correct: (id,data,csrf)=>action('/'+enc(id)+'/correction','POST',data,csrf),
  cancel: (id,data,csrf)=>action('/'+enc(id)+'/cancel','POST',data,csrf),
  createTable: (data,csrf)=>action('/tables','POST',data,csrf),
  updateTable: (id,data,csrf)=>action('/tables/'+enc(id),'PATCH',data,csrf),
};
