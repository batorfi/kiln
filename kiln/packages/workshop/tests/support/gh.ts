// A played `gh`: it keeps pull requests in a file and answers like the real one. It reaches no network. What the test sets in the file is what "GitHub" says.
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const SCRIPT = `#!${process.execPath}
const fs=require("fs"),cp=require("child_process"),F=__FILE__,s=JSON.parse(fs.readFileSync(F,"utf8")),a=process.argv.slice(2),opt=(n)=>{const i=a.indexOf(n);return i<0?undefined:a[i+1]},keep=()=>fs.writeFileSync(F,JSON.stringify(s)),out=(x)=>{process.stdout.write(typeof x==="string"?x:JSON.stringify(x));},die=(m)=>{process.stderr.write(m+"\\n");process.exit(1);};
fs.appendFileSync(F+".calls",a.join(" ")+"\\n");
const key=a.slice(0,2).join(" "),fail=s.fail&&s.fail[key]||s.fail&&s.fail[a[0]];if(fail&&!fail.after)die(fail.says);
const head=(b)=>{try{return cp.execFileSync("git",["--git-dir",s.remote,"rev-parse","refs/heads/"+b],{encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim()}catch{return ""}},pr=(n)=>s.prs.find(p=>p.number===Number(n))||die("no pull requests found"),shown=(p)=>({...p,headRefOid:head(p.branch)});
if(a[0]==="api"){if(/comments/.test(a[a.length-1]))out(s.lines||[]);else out(s.settings||{allow_merge_commit:true,allow_squash_merge:false,allow_rebase_merge:false});}
else if(key==="pr list")out(s.prs.filter(p=>p.branch===opt("--head")&&p.state==="OPEN").map(shown));
else if(key==="pr view")out(shown(pr(a[2])));
else if(key==="pr create"){if(!head(opt("--head")))die("Head sha can't be blank");const n=s.next=(s.next||213)+1;s.prs.push({number:n,url:"https://github.com/"+(s.at||"example/shop")+"/pull/"+n,state:"OPEN",title:opt("--title"),body:fs.readFileSync(0,"utf8"),branch:opt("--head"),baseRefName:opt("--base"),isCrossRepository:false,isDraft:false,mergeable:"MERGEABLE",mergeStateStatus:"CLEAN",reviewDecision:"",reviews:[],comments:[],statusCheckRollup:[],mergedAt:null,mergedBy:null,mergeCommit:null,...(s.template||{})});if(fail&&fail.after){delete s.fail[key];keep();die(fail.says);}keep();out(s.prs.at(-1).url+"\\n");}
else if(key==="pr edit"){const p=pr(a[2]);p.title=opt("--title");p.body=fs.readFileSync(0,"utf8");keep();}
else if(key==="pr reopen"){pr(a[2]).state="OPEN";keep();}
else if(key==="pr close"){pr(a[2]).state="CLOSED";keep();}
else if(key==="pr merge"){const p=pr(a[2]);if(opt("--match-head-commit")!==head(p.branch))die("Head branch was modified. Review and try the merge again.");p.state="MERGED";p.mergedAt=s.now||"2026-12-26T19:31:00Z";p.mergedBy={login:s.me||"anna"};p.mergeCommit={oid:head(p.branch)};cp.execFileSync("git",["--git-dir",s.remote,"update-ref","refs/heads/"+p.baseRefName,head(p.branch)]);if(fail&&fail.after){delete s.fail[key];keep();die(fail.says);}keep();}
else if(key==="run rerun")keep();
else if(key==="run view")out(s.log||"");
else die("the played gh does not know: "+a.join(" "));
`;
export interface Played { bin: string; state(): any; set(f: (s: any) => void): void; calls(start?: string): string[] }
/** `remote`: the bare repository that stands for GitHub. The folder `bin` goes first in PATH. */
export function playGh(dir: string, remote: string): Played {
  const bin = join(dir, "bin"), file = join(dir, "gh.json"); mkdirSync(bin, { recursive: true }); if (!existsSync(file)) writeFileSync(file, JSON.stringify({ remote, prs: [], fail: {} }));
  writeFileSync(join(bin, "gh"), SCRIPT.replace("__FILE__", JSON.stringify(file))); chmodSync(join(bin, "gh"), 0o755);
  const state = (): any => JSON.parse(readFileSync(file, "utf8")); return { bin, state, set: (f) => { const s = state(); f(s); writeFileSync(file, JSON.stringify(s)); }, calls: (start = "") => (existsSync(`${file}.calls`) ? readFileSync(`${file}.calls`, "utf8").split("\n").filter(Boolean) : []).filter((c) => c.startsWith(start)) };
}
