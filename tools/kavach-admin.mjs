#!/usr/bin/env node
/*
  Galla Kavach admin tool. Run it on YOUR OWN computer, never on a server or in GitHub.

    npm install                                  (once)
    node kavach-admin.mjs keys                   make the key pair (once, ever)
    node kavach-admin.mjs reports                list safety reports that need action
    node kavach-admin.mjs hold   <code> <reportId>   copy that report's recordings to evidence/ (kept past 7 days)
    node kavach-admin.mjs open   <code> <reportId>   download, decrypt and check them into ./evidence/<code>-<reportId>/
    node kavach-admin.mjs status <code> <reportId> <held|shared|closed>   update what the captain sees
    node kavach-admin.mjs decrypt <file.gkv> [...]    decrypt local .gkv files (testing)

  Files this tool needs next to it (keep both OFF GitHub, back them up offline):
    service-account.json      Firebase console → Project settings → Service accounts → Generate new private key
    kavach-private.jwk.json   made by `keys`. Lose it and no recording can ever be opened.
  Optional: GALLA_BUCKET=<your bucket> if it isn't <project-id>.firebasestorage.app
*/
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { basename, join } from "node:path";

const { subtle } = globalThis.crypto;
const HERE = new URL(".", import.meta.url).pathname;
const PRIV = join(HERE, "kavach-private.jwk.json");
const PAD = 10 * 60000, SEG = 60000;
const sha256 = buf => createHash("sha256").update(buf).digest("hex");
const ist = ms => new Date(ms).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour12: false });
const die = msg => { console.error(msg); process.exit(1); };

/* ---------- decrypting one .gkv package ---------- */
let privKey = null;
async function loadPrivate() {
  if (privKey) return privKey;
  if (!existsSync(PRIV)) die("kavach-private.jwk.json not found next to this tool.");
  const jwk = JSON.parse(await readFile(PRIV, "utf8"));
  return privKey = await subtle.importKey("jwk", jwk, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["decrypt"]);
}
/** Returns { head, data } where data is the original recording. Throws if the file was altered. */
export async function openPackage(buf) {
  const u8 = new Uint8Array(buf);
  if (String.fromCharCode(...u8.subarray(0, 4)) !== "GKV1") throw new Error("not a Galla Kavach file");
  const hlen = new DataView(u8.buffer, u8.byteOffset).getUint32(4);
  const head = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hlen)));
  const ct = u8.subarray(8 + hlen);
  let rawKey, data;
  try { rawKey = await subtle.decrypt({ name: "RSA-OAEP" }, await loadPrivate(), Buffer.from(head.key, "base64")); }
  catch { throw new Error("key doesn't open this file (made with a different Galla key, or the header was altered)"); }
  const key = await subtle.importKey("raw", rawKey, { name: "AES-GCM" }, false, ["decrypt"]);
  try { data = Buffer.from(await subtle.decrypt({ name: "AES-GCM", iv: Buffer.from(head.iv, "base64") }, key, ct)); } // GCM fails on any change
  catch { throw new Error("FILE WAS ALTERED after recording — integrity check failed"); }
  return { head, data };
}
const extOf = mime => /mp4/.test(mime || "") ? "mp4" : /ogg/.test(mime || "") ? "ogg" : "webm";

/* ---------- Firebase ---------- */
async function admin() {
  const sa = join(HERE, "service-account.json");
  if (!existsSync(sa)) die("service-account.json not found next to this tool.");
  const cred = JSON.parse(await readFile(sa, "utf8"));
  const { initializeApp, cert } = await import("firebase-admin/app");
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  const { getStorage } = await import("firebase-admin/storage");
  initializeApp({ credential: cert(cred), storageBucket: process.env.GALLA_BUCKET || `${cred.project_id}.firebasestorage.app` });
  return { db: getFirestore(), bucket: getStorage().bucket(), FieldValue };
}
const startOf = name => Number(basename(name).split("-")[0]);

const [cmd, ...args] = process.argv.slice(2);

if (cmd === "keys") {
  if (existsSync(PRIV)) die("kavach-private.jwk.json already exists. Making a new key would make every earlier recording impossible to open. Stopped.");
  const kp = await subtle.generateKey({ name: "RSA-OAEP", modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["encrypt", "decrypt"]);
  const priv = await subtle.exportKey("jwk", kp.privateKey), pub = await subtle.exportKey("jwk", kp.publicKey);
  await writeFile(PRIV, JSON.stringify(priv), { mode: 0o600 });
  const pubOut = { kty: pub.kty, n: pub.n, e: pub.e, alg: pub.alg, ext: true };
  await writeFile(join(HERE, "kavach-public.jwk.json"), JSON.stringify(pubOut));
  console.log("Saved kavach-private.jwk.json — back it up offline (pen drive + a second place). Never share or upload it.\n");
  console.log("Paste this line into index.html, replacing `const KAVACH_PUBLIC_KEY = null;`:\n");
  console.log(`const KAVACH_PUBLIC_KEY = ${JSON.stringify(pubOut)};`);
}

else if (cmd === "decrypt") {
  if (!args.length) die("Usage: node kavach-admin.mjs decrypt <file.gkv> [...]");
  for (const f of args) {
    const buf = await readFile(f);
    try {
      const { head, data } = await openPackage(buf);
      const ok = sha256(data) === head.hash;
      const out = f.replace(/\.gkv$/, "") + "." + extOf(head.mime);
      await writeFile(out, data);
      console.log(`${ok ? "OK " : "BAD"} ${basename(f)} → ${basename(out)}  ${head.kind}  ${ist(head.start)}–${ist(head.end)}  sha256 ${head.hash}${ok ? "" : "  (HASH MISMATCH)"}`);
    } catch (e) { console.log(`FAIL ${basename(f)}: ${e.message}`); }
  }
}

else if (cmd === "reports") {
  const { db } = await admin();
  const caps = await db.collection("captains").listDocuments();
  let n = 0;
  for (const c of caps) {
    const snap = await c.collection("reports").where("status", "in", ["new", "held"]).get();
    snap.forEach(d => {
      const r = d.data(); n++;
      console.log(`${r.status.padEnd(5)}  ${c.id}  ${d.id}  ${r.cat.padEnd(8)}  ${ist(r.from)} → ${ist(r.to)}  ${r.vehicle || ""}  ${r.note ? "“" + r.note + "”" : ""}`);
    });
  }
  if (!n) console.log("No open reports.");
  else console.log("\nNext: node kavach-admin.mjs hold <code> <reportId>");
}

else if (cmd === "hold") {
  const [code, rid] = args; if (!code || !rid) die("Usage: node kavach-admin.mjs hold <code> <reportId>");
  const { db, bucket, FieldValue } = await admin();
  const ref = db.doc(`captains/${code}/reports/${rid}`), snap = await ref.get();
  if (!snap.exists) die("Report not found.");
  const r = snap.data(), from = r.from - PAD, to = r.to + PAD;
  // Recordings that reached the server
  const [files] = await bucket.getFiles({ prefix: `kavach/${code}/` });
  const hit = files.filter(f => { const s = startOf(f.name); return s <= to && s + SEG >= from; });
  for (const f of hit) await f.copy(bucket.file(`evidence/${code}/${rid}/${basename(f.name)}`));
  // Hash registry: every minute recorded on the phone, uploaded or not
  const reg = await db.collection(`captains/${code}/kavach`).where("start", ">=", from - SEG).where("start", "<=", to).get();
  const up = new Set(hit.map(f => basename(f.name, ".gkv")));
  const items = reg.docs.map(d => d.data()).sort((a, b) => a.start - b.start)
    .map(m => ({ id: m.id, kind: m.kind, start: m.start, end: m.end, hash: m.hash, lat: m.lat ?? null, lng: m.lng ?? null, onServer: up.has(m.id) }));
  await ref.update({ status: r.status === "new" ? "held" : r.status, heldAt: FieldValue.serverTimestamp(), items });
  const a = items.filter(i => i.kind === "audio"), v = items.filter(i => i.kind === "video");
  console.log(`Held ${hit.length} file(s) → evidence/${code}/${rid}/`);
  console.log(`Recorded on phone in window: ${a.length} audio min, ${v.length} video min. On server: ${a.filter(i => i.onServer).length} audio, ${v.filter(i => i.onServer).length} video.`);
  if (v.some(i => !i.onServer)) console.log("Some video is still on the captain's phone (uploads when it has internet). Run `hold` again later — it is safe to repeat.");
  console.log(`\nNext: node kavach-admin.mjs open ${code} ${rid}`);
}

else if (cmd === "open") {
  const [code, rid] = args; if (!code || !rid) die("Usage: node kavach-admin.mjs open <code> <reportId>");
  await loadPrivate();
  const { db, bucket } = await admin();
  const r = (await db.doc(`captains/${code}/reports/${rid}`).get()).data();
  if (!r) die("Report not found.");
  const reg = new Map((r.items || []).map(i => [i.id, i.hash]));
  const [files] = await bucket.getFiles({ prefix: `evidence/${code}/${rid}/` });
  if (!files.length) die("Nothing held yet. Run `hold` first.");
  const dir = join(HERE, "evidence", `${code}-${rid}`); await mkdir(dir, { recursive: true });
  const rows = [];
  for (const f of files.sort((a, b) => startOf(a.name) - startOf(b.name))) {
    const [buf] = await f.download();
    const row = { file: basename(f.name), packageSha256: sha256(buf) };
    try {
      const { head, data } = await openPackage(buf);
      const name = `${new Date(head.start).toISOString().replace(/[:.]/g, "-")}_${head.kind}.${extOf(head.mime)}`;
      await writeFile(join(dir, name), data);
      const h = sha256(data);
      Object.assign(row, { out: name, kind: head.kind, start: ist(head.start), end: ist(head.end), gps: head.lat != null ? `${head.lat},${head.lng} (±${head.acc ?? "?"} m)` : "",
        sha256: h, sealOk: h === head.hash, registryOk: reg.has(head.id) ? reg.get(head.id) === h : null });
    } catch (e) { row.error = e.message; }
    rows.push(row);
  }
  const tick = v => v === true ? "match" : v === false ? "MISMATCH" : "not in registry";
  const log = [
    `GALLA KAVACH — EVIDENCE LOG`,
    `Captain code: ${code}    Report: ${rid}    Category: ${r.cat}`,
    `Reported window: ${ist(r.from)} → ${ist(r.to)} (IST)    Filed: ${ist(r.ts)}`,
    `Captain's note: ${r.note || "-"}`,
    `Prepared: ${ist(Date.now())} IST, by the Galla Kavach admin tool`,
    ``,
    `How these files were made: the captain's phone recorded each minute as a separate file, computed its SHA-256 hash at`,
    `the moment of recording, logged that hash with the time to Galla's server, and encrypted the file (AES-256-GCM, key`,
    `wrapped with Galla's RSA-3072 public key) before storing or uploading it. Only Galla's offline private key can decrypt.`,
    `"Seal" = hash inside the encrypted file; "Registry" = hash logged to the server at recording time.`,
    ``,
    ...rows.map(x => x.error ? `${x.file}  FAILED TO OPEN: ${x.error}` :
      `${x.out}\n   ${x.kind}  ${x.start} → ${x.end}  GPS ${x.gps || "-"}\n   SHA-256 ${x.sha256}\n   seal: ${x.sealOk ? "match" : "MISMATCH"}   registry: ${tick(x.registryOk)}   encrypted file SHA-256 ${x.packageSha256}`)
  ].join("\n");
  await writeFile(join(dir, "evidence-log.txt"), log);
  console.log(log);
  console.log(`\nFiles in ${dir}`);
  console.log(`To join the video minutes into one file: ffmpeg -f concat -safe 0 -i list.txt -c copy joined.webm  (list.txt: one "file 'name.webm'" per line)`);
  console.log(`For court, a Section 63(4) BSA certificate is signed by the person responsible for this system — take this log to your lawyer.`);
}

else if (cmd === "status") {
  const [code, rid, st] = args;
  if (!["held", "shared", "closed"].includes(st)) die("Usage: node kavach-admin.mjs status <code> <reportId> <held|shared|closed>");
  const { db, FieldValue } = await admin();
  await db.doc(`captains/${code}/reports/${rid}`).update({ status: st, statusAt: FieldValue.serverTimestamp() });
  console.log(`Report ${rid} → ${st}`);
}

else {
  console.log(readFileHelp());
}
function readFileHelp() {
  return `Galla Kavach admin tool
  node kavach-admin.mjs keys
  node kavach-admin.mjs reports
  node kavach-admin.mjs hold <code> <reportId>
  node kavach-admin.mjs open <code> <reportId>
  node kavach-admin.mjs status <code> <reportId> <held|shared|closed>
  node kavach-admin.mjs decrypt <file.gkv> [...]`;
}
