// Offline practice-only deployment candidate. No deployment, DNS or credentials.
import {readFile,writeFile,mkdir,copyFile,readdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import {resolve,join} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(fileURLToPath(new URL("../",import.meta.url)));
export const csp="default-src 'none'; script-src 'self'; style-src 'self'; worker-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
export const workerCsp="default-src 'none'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
export const common={"X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Permissions-Policy":"camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=()","Cross-Origin-Opener-Policy":"same-origin","Cross-Origin-Resource-Policy":"same-origin","X-Robots-Tag":"noindex, nofollow","Cache-Control":"no-cache"};
export function headers(name){return {...common,"Content-Security-Policy":name==="practice-sw.js"?workerCsp:csp}}
const files=["practice.html","practice.css","practice.mjs","core.mjs","journal.mjs","issuance-simulation.mjs","return-issuance-simulation.mjs","issuance-backup.mjs","issuance-search.mjs","catalog.mjs","backup.mjs","backup-crypto.mjs","full-backup.mjs","cashbook.mjs","transfer.mjs","practice-sw.js","recovery.html","recovery.mjs"];
export async function build(target){const dest=resolve(target);if(dest===root||dest.startsWith(root+"/")||root.startsWith(dest+"/"))throw Error("Use a new directory outside the repository");await mkdir(dest,{recursive:true});if((await readdir(dest)).length)throw Error("Destination must be empty");const sw=await readFile(join(root,"pos-dev","practice-sw.js"),"utf8"),manifest=JSON.parse(sw.match(/manifest=(\{[^}]+\}),allowed=/)[1]);if(Object.keys(manifest).length!==15||Object.keys(manifest).some(f=>!files.includes(f)))throw Error("Unexpected static manifest");
const checksums={};for(const f of files){const source=join(root,"pos-dev",f),content=await readFile(source),hash=createHash("sha256").update(content).digest("hex");if(Object.hasOwn(manifest,f)&&manifest[f]!==hash)throw Error("Manifest mismatch "+f);checksums[f]=hash;await copyFile(source,join(dest,f))}
const policy={practiceOnly:true,files,checksums,headers:{default:headers("practice.html"),serviceWorker:headers("practice-sw.js")},httpsRequired:true,hsts:"max-age=31536000",entry:"practice.html",recovery:"recovery.html"};await writeFile(join(dest,"deployment-policy.json"),JSON.stringify(policy,null,2)+"\n");return policy}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){if(!process.argv[2])throw Error("Specify empty output directory");const result=await build(process.argv[2]);console.log("PASS practice-only package "+result.files.length+" files (not deployed)")}
