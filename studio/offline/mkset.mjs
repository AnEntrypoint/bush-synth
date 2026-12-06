const C = await import(process.cwd()+"/capscan.mjs");
const dir = process.argv[2], want = process.argv.slice(3).map(Number);
const rows = C.walk(Math.max(...want)).filter((r) => want.includes(r.idx));
for (const r of rows) console.log(await C.capOf(r, dir));
