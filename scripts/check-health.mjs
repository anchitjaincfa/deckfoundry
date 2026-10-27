const root=new URL(process.env.BASE_URL||'');
if(root.protocol!=='https:')throw new Error('Production smoke requires HTTPS.');
const response=await fetch(new URL('/api/index?action=health',root),{signal:AbortSignal.timeout(20000)});
const text=await response.text();let data;try{data=JSON.parse(text)}catch{throw new Error('Health returned non-JSON HTTP '+response.status+'; check deployment protection and routing.')}
if(!response.ok||!data.ok||!data.database||!data.runtimeRestricted)throw new Error('Production health or runtime least-privilege check failed.');
console.log('Production database health and runtime restriction verified.');
