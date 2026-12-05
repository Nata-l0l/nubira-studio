const json=(x,s=200,h={})=>new Response(JSON.stringify(x),{status:s,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",...h}});
const uid=()=>crypto.randomUUID(), enc=new TextEncoder();
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))), un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function derive(p,s){const k=await crypto.subtle.importKey("raw",enc.encode(p),"PBKDF2",false,["deriveBits"]);return b64(await crypto.subtle.deriveBits({name:"PBKDF2",salt:s,iterations:100000,hash:"SHA-256"},k,256))}
async function makeHash(p){const s=crypto.getRandomValues(new Uint8Array(16));return "pbkdf2$"+b64(s)+"$"+await derive(p,s)}
async function checkHash(p,v){try{const [,s,h]=v.split("$");return await derive(p,un64(s))===h}catch{return false}}
function session(r){const c=r.headers.get("Cookie")||"";return decodeURIComponent(c.split(";").map(x=>x.trim()).find(x=>x.startsWith("cms_session="))?.slice(12)||"")}
const cookie=(v,n)=>"cms_session="+encodeURIComponent(v)+"; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age="+n;
async function getUser(r,e){const t=session(r);return t?e.DB.prepare("SELECT u.id,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.expires_at>?").bind(t,Date.now()/1000|0).first():null}
async function owned(e,u,id){return u.role==="admin"?e.DB.prepare("SELECT * FROM sites WHERE id=?").bind(id).first():e.DB.prepare("SELECT * FROM sites WHERE id=? AND owner_id=?").bind(id,u.id).first()}
async function categoryBelongs(e,siteId,categoryId){if(!categoryId)return true;return !!(await e.DB.prepare("SELECT id FROM categories WHERE id=? AND site_id=?").bind(categoryId,siteId).first())}
async function handle(r,e){const url=new URL(r.url),p=url.pathname,m=r.method;
if(m==="POST"&&p==="/api/bootstrap"){
 if(!e.BOOTSTRAP_SECRET||r.headers.get("X-Bootstrap-Secret")!==e.BOOTSTRAP_SECRET)return json({error:"Unauthorized"},401);
 let stage="checking database";
 try{
  const count=await e.DB.prepare("SELECT COUNT(*) n FROM users").first();
  if(count.n)return json({error:"Bootstrap already used"},409);
  stage="validating setup details";
  const b=await r.json();
  if(!b.email||!b.siteName||!b.password||b.password.length<12)return json({error:"Email, business name and password (12+ chars) required"},400);
  const u=uid(),s=uid(),slug=String(b.slug||"cafe-de-martin").toLowerCase().replace(/[^a-z0-9-]/g,"-");
  stage="creating administrator";
  const passwordHash=await makeHash(b.password);
  await e.DB.prepare("INSERT INTO users(id,email,password_hash,role) VALUES(?,?,?,'admin')").bind(u,b.email.toLowerCase(),passwordHash).run();
  stage="creating business site";
  await e.DB.prepare("INSERT INTO sites(id,owner_id,slug,name,description,address,hours) VALUES(?,?,?,?,?,?,?)").bind(s,u,slug,b.siteName,b.description||"",b.address||"Buenos Aires",b.hours||"").run();
  stage="creating demo categories";
  for(const [i,n] of ["Café","Té","Pastelería","Desayunos"].entries())await e.DB.prepare("INSERT INTO categories(id,site_id,name,sort_order) VALUES(?,?,?,?)").bind(uid(),s,n,i).run();
  return json({ok:true,slug,message:"Admin and demo site created. Remove BOOTSTRAP_SECRET now."},201);
 }catch(x){console.error("Bootstrap failed at "+stage,x);return json({error:"Setup failed at "+stage+": "+String(x?.message||x).slice(0,180)},500)}
}
if(m==="POST"&&p==="/api/login"){const b=await r.json(),u=await e.DB.prepare("SELECT * FROM users WHERE email=?").bind(String(b.email||"").toLowerCase()).first();if(!u||!await checkHash(String(b.password||""),u.password_hash))return json({error:"Email or password incorrect"},401);const t=uid();await e.DB.prepare("INSERT INTO sessions(id,user_id,expires_at) VALUES(?,?,?)").bind(t,u.id,(Date.now()/1000|0)+1209600).run();return json({ok:true,email:u.email},200,{"set-cookie":cookie(t,1209600)})}
if(m==="POST"&&p==="/api/logout"){const t=session(r);if(t)await e.DB.prepare("DELETE FROM sessions WHERE id=?").bind(t).run();return json({ok:true},200,{"set-cookie":cookie("",0)})}
if(m==="GET"&&p==="/api/public"){const s=await e.DB.prepare("SELECT * FROM sites WHERE slug=? AND published=1").bind(url.searchParams.get("slug")).first();if(!s)return json({error:"Not found"},404);const [c,i,g]=await Promise.all([e.DB.prepare("SELECT * FROM categories WHERE site_id=? ORDER BY sort_order").bind(s.id).all(),e.DB.prepare("SELECT * FROM menu_items WHERE site_id=? AND available=1 ORDER BY sort_order").bind(s.id).all(),e.DB.prepare("SELECT * FROM media WHERE site_id=? ORDER BY sort_order").bind(s.id).all()]);return json({...s,categories:c.results,items:i.results,media:g.results.map(x=>({...x,url:"/media/"+encodeURIComponent(x.object_key)}))})}
if(p.startsWith("/media/")&&m==="GET")return new Response("Photo storage is not configured",{status:404})
const u=await getUser(r,e);if(!u)return json({error:"Please sign in"},401);
if(m==="GET"&&p==="/api/me"){const q=u.role==="admin"?await e.DB.prepare("SELECT * FROM sites").all():await e.DB.prepare("SELECT * FROM sites WHERE owner_id=?").bind(u.id).all();return json({user:{email:u.email,role:u.role},sites:q.results})}
if(m==="GET"&&p==="/api/site"){const s=await owned(e,u,url.searchParams.get("id"));if(!s)return json({error:"Site not found"},404);const [c,i,g]=await Promise.all([e.DB.prepare("SELECT * FROM categories WHERE site_id=? ORDER BY sort_order").bind(s.id).all(),e.DB.prepare("SELECT * FROM menu_items WHERE site_id=? ORDER BY sort_order").bind(s.id).all(),e.DB.prepare("SELECT * FROM media WHERE site_id=? ORDER BY sort_order").bind(s.id).all()]);return json({...s,categories:c.results,items:i.results,media:g.results})}
if(m==="PATCH"&&p==="/api/site"){const b=await r.json(),s=await owned(e,u,b.id);if(!s)return json({error:"Site not found"},404);const ks=["name","description","address","phone","whatsapp","instagram","hours","theme","primary_color","secondary_color"].filter(k=>Object.hasOwn(b,k));if(ks.length)await e.DB.prepare("UPDATE sites SET "+ks.map(k=>k+"=?").join(",")+",updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(...ks.map(k=>String(b[k]??"")),s.id).run();return json({ok:true,published:true})}
if(m==="POST"&&p==="/api/categories"){const b=await r.json(),s=await owned(e,u,b.siteId);if(!s||!b.name?.trim())return json({error:"Site and category name required"},400);const id=uid();await e.DB.prepare("INSERT INTO categories(id,site_id,name,sort_order) VALUES(?,?,?,?)").bind(id,s.id,b.name.trim(),b.sortOrder||0).run();return json({ok:true,id},201)}
if(p.startsWith("/api/categories/")&&m==="PATCH"){const b=await r.json(),s=await owned(e,u,b.siteId);if(!s)return json({error:"Site not found"},404);await e.DB.prepare("UPDATE categories SET name=?,sort_order=? WHERE id=? AND site_id=?").bind(b.name,b.sortOrder||0,p.split("/").pop(),s.id).run();return json({ok:true})}
if(p.startsWith("/api/categories/")&&m==="DELETE"){const s=await owned(e,u,url.searchParams.get("siteId"));if(!s)return json({error:"Site not found"},404);await e.DB.prepare("DELETE FROM categories WHERE id=? AND site_id=?").bind(p.split("/").pop(),s.id).run();return json({ok:true})}
if(m==="POST"&&p==="/api/items"){const b=await r.json(),s=await owned(e,u,b.siteId);if(!s||!b.name?.trim())return json({error:"Site and item name required"},400);if(!await categoryBelongs(e,s.id,b.categoryId))return json({error:"Category does not belong to this site"},400);const id=uid();await e.DB.prepare("INSERT INTO menu_items(id,site_id,category_id,name,description,price,sort_order) VALUES(?,?,?,?,?,?,?)").bind(id,s.id,b.categoryId||null,b.name,b.description||"",b.price||"",b.sortOrder||0).run();return json({ok:true,id},201)}
if(p.startsWith("/api/items/")&&m==="PATCH"){const b=await r.json(),s=await owned(e,u,b.siteId);if(!s)return json({error:"Site not found"},404);if(!await categoryBelongs(e,s.id,b.categoryId))return json({error:"Category does not belong to this site"},400);await e.DB.prepare("UPDATE menu_items SET category_id=?,name=?,description=?,price=?,available=?,sort_order=? WHERE id=? AND site_id=?").bind(b.categoryId||null,b.name,b.description||"",b.price||"",b.available===false?0:1,b.sortOrder||0,p.split("/").pop(),s.id).run();return json({ok:true})}
if(p.startsWith("/api/items/")&&m==="DELETE"){const s=await owned(e,u,url.searchParams.get("siteId"));if(!s)return json({error:"Site not found"},404);await e.DB.prepare("DELETE FROM menu_items WHERE id=? AND site_id=?").bind(p.split("/").pop(),s.id).run();return json({ok:true})}
if(m==="POST"&&p==="/api/upload")return json({error:"Photo uploads are disabled until free storage is configured. Use externally hosted image links for now."},501)
if(p.startsWith("/api/media/")&&m==="DELETE")return json({error:"Photo storage is not configured"},501)
return json({error:"Not found"},404)}
export default{async fetch(r,e){const u=new URL(r.url);if(u.pathname.startsWith("/api/")||u.pathname.startsWith("/media/")){try{return await handle(r,e)}catch(x){console.error(x);return json({error:"Server error"},500)}}if(u.pathname==="/")return Response.redirect(new URL("/admin.html",u),302);return e.ASSETS.fetch(r)}};