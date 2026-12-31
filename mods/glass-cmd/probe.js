// glass-cmd system probe: run by the "system" panel with node. Prints one JSON line:
// {cpu: busy % over ~0.5 s across all cores, mem: used %, used: bytes, total: bytes}.
const os = require("os");
const tick = () => os.cpus().reduce((t, c) => {
  const all = Object.values(c.times).reduce((a, b) => a + b, 0);
  return { busy: t.busy + all - c.times.idle, all: t.all + all };
}, { busy: 0, all: 0 });
const a = tick();
setTimeout(() => {
  const b = tick();
  const total = os.totalmem(), used = total - os.freemem();
  const cpu = b.all > a.all ? ((b.busy - a.busy) / (b.all - a.all)) * 100 : 0;
  process.stdout.write(JSON.stringify({ cpu: Math.round(cpu * 10) / 10, mem: Math.round((used / total) * 1000) / 10, used, total, cores: os.cpus().length }));
}, 500);
