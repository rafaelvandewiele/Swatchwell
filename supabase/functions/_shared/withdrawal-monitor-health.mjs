const encoder=new TextEncoder();
const secretPattern=/^[a-f0-9]{64}$/;
async function matches(header,secret){
  if(typeof secret!=="string"||!secretPattern.test(secret)||typeof header!=="string"||
     !/^Bearer [a-f0-9]{64}$/.test(header))return false;
  const [a,b]=await Promise.all([crypto.subtle.digest("SHA-256",encoder.encode(header.slice(7))),
    crypto.subtle.digest("SHA-256",encoder.encode(secret))]);
  const x=new Uint8Array(a),y=new Uint8Array(b);let difference=0;
  for(let i=0;i<x.length;i++)difference|=x[i]^y[i];
  return difference===0;
}
const response=(status,healthy)=>Response.json({healthy},{status,headers:{"Cache-Control":"no-store"}});
export function createWithdrawalMonitorHealthHandler(createAdmin,env){
  return async(req)=>{
    if(req.method!=="GET")return response(405,false);
    const secret=env("WITHDRAWAL_MONITOR_SECRET");
    if(typeof secret!=="string"||!secretPattern.test(secret))return response(503,false);
    if(!await matches(req.headers.get("Authorization"),secret))return response(401,false);
    try{
      const admin=createAdmin();
      const checks=await Promise.all([admin.rpc("withdrawal_monitor_health"),admin.rpc("contract_notice_health")]);
      return checks.every(r=>!r.error&&r.data===true)?response(200,true):response(503,false);
    }catch{return response(503,false);}
  };
}
