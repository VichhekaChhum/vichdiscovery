// Builds the public site into _site: index.html, posts.json, photos and the write page.
// Every open GitHub issue written by the repository owner with the "New post" form is a post.
import {readFile,writeFile,mkdir,cp,rm} from 'node:fs/promises';

const repo=process.env.GITHUB_REPOSITORY||'owner/repo',owner=repo.split('/')[0].toLowerCase();
const out='_site';
const topics={Universe:'universe','Solar System':'solar','Night sky':'sky',Missions:'missions'};
const arts={Galaxy:'galaxy','Black hole':'hole','Dark matter':'web',Sunlight:'light',Mars:'mars',Eclipse:'eclipse',Meteors:'meteors',Rocket:'rocket'};
const labels=['Title in English','Title in Khmer','Story in English','Story in Khmer','YouTube link','Topic','Cover art','Your own cover photo'];

export function fields(body){
  const f={};let k=null;
  for(const line of String(body||'').replace(/\r/g,'').split('\n')){
    const h=/^### (.+?)\s*$/.exec(line);
    if(h&&labels.includes(h[1])){k=h[1];f[k]='';}else if(k)f[k]+=line+'\n';
  }
  for(const x in f){f[x]=f[x].trim();if(f[x]==='_No response_')f[x]='';}
  return f;
}
export const youtube=s=>(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:\S*&)?v=|shorts\/|live\/|embed\/))([\w-]{11})(?![\w-])/.exec(s||'')||[])[1]||'';
export const photoUrl=s=>(/https:\/\/(?:github\.com\/user-attachments\/assets\/|user-images\.githubusercontent\.com\/)[\w\-./]+/.exec(s||'')||[])[0]||'';
export function toPost(issue){
  if(issue.pull_request||issue.state!=='open'||issue.user?.login?.toLowerCase()!==owner)return null;
  const f=fields(issue.body),te=f['Title in English']||'',tk=f['Title in Khmer']||'',be=f['Story in English']||'',bk=f['Story in Khmer']||'';
  if(!(te||tk)||!(be||bk))return null;
  // The date shown is the day in Cambodia (UTC+7).
  const date=new Date(Date.parse(issue.created_at)+7*36e5).toISOString().slice(0,10);
  return {id:'p-'+issue.number,date,topic:topics[(f.Topic||'').split(',')[0]]||'universe',art:arts[f['Cover art']]||'galaxy',yt:youtube(f['YouTube link']),te,tk,be,bk,at:issue.created_at,photo:photoUrl(f['Your own cover photo'])};
}
async function issues(){
  if(process.env.ISSUES_FILE)return JSON.parse(await readFile(process.env.ISSUES_FILE,'utf8'));
  if(!process.env.GITHUB_TOKEN)return [];
  const all=[];
  for(let page=1;;page++){
    const r=await fetch(`https://api.github.com/repos/${repo}/issues?state=open&per_page=100&page=${page}`,{headers:{authorization:'Bearer '+process.env.GITHUB_TOKEN,accept:'application/vnd.github+json'}});
    if(!r.ok)throw new Error('Could not read posts: '+r.status);
    const a=await r.json();all.push(...a);if(a.length<100)return all;
  }
}
async function photo(p){
  if(!p.photo)return '';
  try{
    const r=await fetch(p.photo),ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'}[(r.headers.get('content-type')||'').split(';')[0]];
    if(!r.ok||!ext)throw new Error(r.status+' '+r.headers.get('content-type'));
    await mkdir(out+'/photos',{recursive:true});
    await writeFile(`${out}/photos/${p.id}.${ext}`,Buffer.from(await r.arrayBuffer()));
    return `photos/${p.id}.${ext}`;
  }catch(e){console.log(`::warning::Photo for ${p.id} was not used (${e.message}). The cover art is shown instead.`);return '';}
}

await rm(out,{recursive:true,force:true});await mkdir(out);
const first=JSON.parse(await readFile('first-posts.json','utf8'));
const mine=(await issues()).map(toPost).filter(Boolean);
for(const p of mine)p.photo=await photo(p);
const posts=[...mine,...first].sort((a,b)=>b.date.localeCompare(a.date)||String(b.at||'').localeCompare(String(a.at||'')));
for(const p of posts)delete p.at;
await writeFile(out+'/posts.json',JSON.stringify(posts));
await cp('index.html',out+'/index.html');
const gh='https://github.com/'+repo;
await mkdir(out+'/write');
await writeFile(out+'/write/index.html',`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Write a post</title><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<style>body{margin:0;background:#07191d;color:#eef5f0;font:17px/1.6 system-ui,sans-serif}main{max-width:560px;margin:auto;padding:48px 16px}h1{font-size:34px;line-height:1.1}a{color:inherit}.b{display:block;margin-top:12px;padding:14px 18px;border:1px solid #7fa6a8;border-radius:6px;text-decoration:none;font-weight:600}.hot{background:#ff6b47;border-color:#ff6b47;color:#1d0903}</style></head>
<body><main><h1>VichDiscovery posts</h1><p>Sign in to GitHub as the site owner. Posts from anyone else are ignored.</p>
<a class="b hot" href="${gh}/issues/new?template=post.yml">Write a new post</a><a class="b" href="${gh}/issues">Edit or remove a post</a><a class="b" href="${gh}/actions">Check that a post went live</a>
<p>To edit, open the post, choose Edit and save. To remove it from the site, close it. Reopen it to bring it back.</p><p><a href="../">Back to the website</a></p></main></body></html>`);
console.log(`Built ${posts.length} posts, ${mine.length} from the form.`);
