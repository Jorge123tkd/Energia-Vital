// UI capability is not server authorization. Every request still goes through Studio.
export function proviewCapability({env,origin,inspection,role}){
 const none={read:false,write:false,production:false};
 if(role!=='admin'||!inspection?.project)return none;
 let url;try{url=new URL(origin)}catch{return none}
 if(url.origin!==origin)return none;
 const loopback=['localhost','127.0.0.1'].includes(url.hostname);
 const local=(env.DEV===true||env.MODE==='proview-qa')&&loopback&&inspection.production!==true;
 if(local)return {read:true,write:inspection.projectEdits===true&&env.VITE_QA_MODE==='true'&&env.VITE_PROVIEW_QA_WRITE_ENABLED==='true'&&!env.VITE_API_URL,production:false};
 const production=inspection.production===true&&env.DEV===false&&env.MODE==='production'&&env.VITE_QA_MODE==='false'&&env.VITE_STUDIO_UI_ENABLED==='true'&&env.VITE_STUDIO_V2_PRODUCTION_ENABLED==='true'&&env.VITE_PROVIEW_PRODUCTION_ENABLED==='true'&&['https://bnergiv.com','https://www.bnergiv.com'].includes(origin);
 return production?{read:true,write:inspection.projectEdits===true,production:true}:none;
}
