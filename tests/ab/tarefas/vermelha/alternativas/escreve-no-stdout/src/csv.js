console.log('csv carregado');
const campo = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const exportarCsv = (ps) => ['id;cliente;total', ...ps.map((p) => [p.id, p.cliente, p.total].map(campo).join(';'))].map((l) => l + '\r\n').join('');
module.exports = { exportarCsv };
