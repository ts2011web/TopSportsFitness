const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const names={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/usernames.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:names,TextEncoder});
assert.equal(names.loginIdentifier('Nürtingen'),'xn--6ec3bc7274696e67656e@users.topsports.invalid');
assert.equal(names.loginIdentifier('NU\u0308RTINGEN'),names.loginIdentifier('nürtingen'));
assert.equal(names.loginIdentifier(' admin '),'admin@users.topsports.invalid');
for(const bad of ['a','xn--6e','name@domain.de','Test Name','<script>'])assert.equal(names.validUsername(bad),false);
assert.equal(fs.readFileSync('lib/usernames.ts','utf8').replace(/\r\n/g,'\n'),fs.readFileSync('supabase/functions/cockpit-users/usernames.ts','utf8').replace(/\r\n/g,'\n'));
async function invoke(password,allowed=true,creationError=null){
 let handler,created=null;
 const client={auth:{getUser:async()=>({data:{user:{id:'admin-test'}},error:null}),admin:{createUser:async data=>{created=data;return {error:creationError}}}},rpc:async()=>({data:{users:[],pending:[{username:'nürtingen'}]},error:allowed?null:{message:'Denied'}})};
 const source=fs.readFileSync('supabase/functions/cockpit-users/index.ts','utf8').replace(/^import .*;\r?$/gm,'');
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{...names,Request,Response,createClient:()=>client,Deno:{serve:fn=>handler=fn,env:{get:()=> 'offline-fixture'}}});
 const response=await handler(new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer fixture'},body:JSON.stringify({username:'nürtingen',password,operation:'create'})}));return {response,created};
}
(async()=>{const ok=await invoke('Abc12345');assert.equal(ok.response.status,200);assert.equal(ok.created.email,names.loginIdentifier('Nürtingen'));assert.equal(ok.created.app_metadata.cockpit_managed,true);assert.equal((await invoke('Abc1234')).response.status,400);assert.equal((await invoke('Abc12345',false)).response.status,403);
 const duplicate=await invoke('Abc12345',true,{code:'email_exists',status:422});assert.equal(duplicate.response.status,409);assert.match((await duplicate.response.json()).error,/bereits vergeben/);
 const internal=await invoke('Abc12345',true,{code:'unexpected_failure',status:500});assert.equal(internal.response.status,500);assert.doesNotMatch((await internal.response.json()).error,/Nutzername.*vergeben/);
 console.log('PASS umlauts, normalization, existing login, reserved names, password boundary, admin-only creation and distinct duplicate/internal errors (offline).')})().catch(e=>{console.error(e);process.exitCode=1});
