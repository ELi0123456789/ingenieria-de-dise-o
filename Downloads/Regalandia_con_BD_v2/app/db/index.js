const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');   // SQLite integrado en Node (22.13+), sin instalar nada

const file = path.join(__dirname, 'regalandia.db');
const db = new DatabaseSync(file);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
// transacciones: todo se guarda o nada se guarda
db.transaction = fn => (...args) => {
  db.exec('BEGIN');
  try { const r = fn(...args); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
};
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

// Si existe public/img/products/<id>.jpg (o .jpeg/.png/.webp) se usa esa foto; si no, la ilustración .svg
const imgDir = path.join(__dirname, '..', 'public', 'img', 'products');
function imageFor(id) {
  for (const ext of ['jpg', 'jpeg', 'png', 'webp', 'svg'])
    if (fs.existsSync(path.join(imgDir, `${id}.${ext}`))) return `/img/products/${id}.${ext}`;
  return `/img/products/${id}.svg`;
}

// Carga/actualiza el catálogo desde products.json (idempotente)
function seedProducts() {
  const products = require('./products.json');
  const up = db.prepare(`INSERT INTO products (id,name,price,category,emoji,description,image)
    VALUES (@id,@name,@price,@category,@emoji,@description,@image)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, price=excluded.price, category=excluded.category,
      emoji=excluded.emoji, description=excluded.description, image=excluded.image`);
  db.transaction(list => list.forEach(p => up.run({ ...p, image: imageFor(p.id) })))(products);
  return products.length;
}
seedProducts();

module.exports = db;
