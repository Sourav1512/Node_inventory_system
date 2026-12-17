import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pool } from '../config/database.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';

const router = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.resolve(__dirname, '../../../frontend/public/uploads');
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, ['image/jpeg', 'image/png', 'image/gif'].includes(file.mimetype))
});

const rows = async (sql, params = []) => (await pool.execute(sql, params))[0];
const required = (value) => value !== undefined && value !== null && value !== '';

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ message: 'Incomplete login data.' });
    const [user] = await rows('SELECT * FROM users WHERE email = ? LIMIT 1', [email]);
    if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).json({ message: 'Login failed. Incorrect email or password.' });
    const token = jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role, is_verified: !!user.is_verified, setup_completed: !!user.setup_completed }, process.env.JWT_SECRET || 'development-only-secret', { expiresIn: process.env.JWT_EXPIRES_IN || '1d' });
    res.json({ message: 'Successful login.', token, user: { id: user.id, staff_id: user.staff_id, name: user.name, email: user.email, role: user.role, is_verified: !!user.is_verified, setup_completed: !!user.setup_completed } });
  } catch (error) { next(error); }
});

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ message: 'Incomplete data.' });
    const [existing] = await rows('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (existing) return res.status(400).json({ message: 'Email already exists.' });
    await rows('INSERT INTO users (name,email,password,role,is_verified,setup_completed) VALUES (?, ?, ?, ?, 0, 0)', [name, email, await bcrypt.hash(password, 10), req.body.role === 'admin' ? 'staff' : 'staff']);
    res.status(201).json({ message: 'User was created successfully.' });
  } catch (error) { next(error); }
});

router.post('/verify-email', async (req, res, next) => {
  try {
    if (!req.body.token) return res.status(400).json({ message: 'Token is required.' });
    const result = await rows('UPDATE users SET is_verified=1, verification_token=NULL WHERE verification_token=?', [req.body.token]);
    if (!result.affectedRows) return res.status(400).json({ message: 'Invalid or expired verification token.' });
    res.json({ message: 'Email successfully verified.' });
  } catch (error) { next(error); }
});

router.post('/contact', async (req, res, next) => {
  try { await rows('INSERT INTO contact_messages(name,email,subject,message) VALUES(?,?,?,?)', [req.body.name, req.body.email, req.body.subject || null, req.body.message]); res.status(201).json({ message: 'Message submitted.' }); } catch (e) { next(e); }
});

router.use(authenticate);

router.get('/staff/profile', async (req, res, next) => {
  try {
    const [user] = await rows('SELECT id,staff_id,name,email,phone,address,photo,role,is_verified,setup_completed,created_at FROM users WHERE id=? LIMIT 1', [req.user.id]);
    if (!user) return res.status(404).json({ message: 'Profile not found.' });
    res.json(user);
  } catch (error) { next(error); }
});

router.post('/staff/setup', upload.single('photo'), async (req, res, next) => {
  try {
    const [existing] = await rows('SELECT * FROM users WHERE id=? LIMIT 1', [req.user.id]);
    if (!existing) return res.status(404).json({ message: 'User not found.' });
    if (existing.setup_completed) return res.status(400).json({ message: 'Setup is already completed for this user.' });
    let photo = existing.photo;
    if (req.file) { photo = `/uploads/${req.file.filename}`; }
    const staffId = existing.staff_id || `STF${String(existing.id).padStart(3, '0')}`;
    await rows('UPDATE users SET staff_id=?,name=?,phone=?,address=?,photo=?,setup_completed=1 WHERE id=?', [staffId, req.body.name || existing.name, req.body.phone || null, req.body.address || null, photo, req.user.id]);
    res.json({ message: 'Profile setup completed successfully.', staff_id: staffId });
  } catch (error) { next(error); }
});

router.post('/staff/profile', upload.single('photo'), async (req, res, next) => {
  try {
    const [existing] = await rows('SELECT * FROM users WHERE id=? LIMIT 1', [req.user.id]);
    if (!existing) return res.status(404).json({ message: 'User not found.' });
    let photo = existing.photo;
    if (req.file) photo = `/uploads/${req.file.filename}`;
    const password = req.body.password ? await bcrypt.hash(req.body.password, 10) : existing.password;
    await rows('UPDATE users SET name=?,phone=?,address=?,photo=?,password=? WHERE id=?', [req.body.name || existing.name, req.body.phone ?? existing.phone, req.body.address ?? existing.address, photo, password, req.user.id]);
    res.json({ message: 'Profile updated successfully.' });
  } catch (error) { next(error); }
});

router.get('/products', async (req, res, next) => {
  try { res.json(await rows('SELECT p.*,c.name category_name,s.name supplier_name FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN suppliers s ON s.id=p.supplier_id ORDER BY p.id')); } catch (e) { next(e); }
});
router.post('/products', requireAdmin, async (req, res, next) => {
  try {
    const { name, price } = req.body;
    if (!name || !required(price)) return res.status(400).json({ message: 'Incomplete data. Name and price are required.' });
    await rows('INSERT INTO products(name,category_id,supplier_id,price,quantity) VALUES(?,?,?,?,?)', [name, req.body.category_id || null, req.body.supplier_id || null, price, Number(req.body.quantity || 0)]);
    res.status(201).json({ message: 'Product created.' });
  } catch (e) { next(e); }
});
router.put('/products/:id', requireAdmin, async (req, res, next) => {
  try {
    const { name, price } = req.body;
    if (!name || !required(price)) return res.status(400).json({ message: 'Incomplete data.' });
    await rows('UPDATE products SET name=?,category_id=?,supplier_id=?,price=?,quantity=? WHERE id=?', [name, req.body.category_id || null, req.body.supplier_id || null, price, Number(req.body.quantity || 0), req.params.id]);
    res.json({ message: 'Product updated.' });
  } catch (e) { next(e); }
});
router.delete('/products/:id', requireAdmin, async (req, res, next) => {
  try { await rows('DELETE FROM products WHERE id=?', [req.params.id]); res.json({ message: 'Product deleted.' }); } catch (e) { next(e); }
});

router.get('/categories', async (req, res, next) => { try { res.json(await rows('SELECT * FROM categories ORDER BY id')); } catch (e) { next(e); } });
router.post('/categories', requireAdmin, async (req, res, next) => { try { await rows('INSERT INTO categories(name,description) VALUES(?,?)', [req.body.name, req.body.description || null]); res.status(201).json({ message: 'Category created.' }); } catch (e) { next(e); } });
router.put('/categories/:id', requireAdmin, async (req, res, next) => { try { await rows('UPDATE categories SET name=?,description=? WHERE id=?', [req.body.name, req.body.description || null, req.params.id]); res.json({ message: 'Category updated.' }); } catch (e) { next(e); } });
router.delete('/categories/:id', requireAdmin, async (req, res, next) => { try { await rows('DELETE FROM categories WHERE id=?', [req.params.id]); res.json({ message: 'Category deleted.' }); } catch (e) { next(e); } });

router.get('/suppliers', async (req, res, next) => { try { res.json(await rows('SELECT * FROM suppliers ORDER BY id')); } catch (e) { next(e); } });
router.post('/suppliers', requireAdmin, async (req, res, next) => { try { await rows('INSERT INTO suppliers(name,phone,email,address) VALUES(?,?,?,?)', [req.body.name, req.body.phone || null, req.body.email || null, req.body.address || null]); res.status(201).json({ message: 'Supplier created.' }); } catch (e) { next(e); } });
router.put('/suppliers/:id', requireAdmin, async (req, res, next) => { try { await rows('UPDATE suppliers SET name=?,phone=?,email=?,address=? WHERE id=?', [req.body.name, req.body.phone || null, req.body.email || null, req.body.address || null, req.params.id]); res.json({ message: 'Supplier updated.' }); } catch (e) { next(e); } });
router.delete('/suppliers/:id', requireAdmin, async (req, res, next) => { try { await rows('DELETE FROM suppliers WHERE id=?', [req.params.id]); res.json({ message: 'Supplier deleted.' }); } catch (e) { next(e); } });

router.get('/users', requireAdmin, async (req, res, next) => { try { res.json(await rows('SELECT id,staff_id,name,email,phone,address,photo,role,is_verified,setup_completed,created_at FROM users ORDER BY id')); } catch (e) { next(e); } });
router.put('/users/:id', requireAdmin, async (req, res, next) => {
  try {
    if (req.body.action === 'verify') await rows('UPDATE users SET is_verified=1 WHERE id=?', [req.params.id]);
    else await rows('UPDATE users SET name=?,email=?,role=? WHERE id=?', [req.body.name, req.body.email, req.body.role, req.params.id]);
    res.json({ message: 'User updated.' });
  } catch (e) { next(e); }
});
router.delete('/users/:id', requireAdmin, async (req, res, next) => { try { await rows('DELETE FROM users WHERE id=?', [req.params.id]); res.json({ message: 'User deleted.' }); } catch (e) { next(e); } });

router.get('/stock', async (req, res, next) => {
  try { res.json(await rows('SELECT st.*,p.name product_name FROM stock_transactions st JOIN products p ON p.id=st.product_id ORDER BY st.date DESC')); } catch (e) { next(e); }
});
router.post('/stock/:action', requireAdmin, async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const { product_id, quantity } = req.body;
    const action = req.params.action;
    if (!required(product_id) || !Number(quantity) || !['add', 'remove'].includes(action)) return res.status(400).json({ message: 'Incomplete data. Provide product_id and quantity.' });
    await connection.beginTransaction();
    const [product] = (await connection.execute('SELECT quantity FROM products WHERE id=? FOR UPDATE', [product_id]))[0];
    if (!product) { await connection.rollback(); return res.status(404).json({ message: 'Product not found.' }); }
    if (action === 'remove' && product.quantity < Number(quantity)) { await connection.rollback(); return res.status(400).json({ message: 'Insufficient stock.' }); }
    await connection.execute('UPDATE products SET quantity=quantity + ? WHERE id=?', [action === 'add' ? Number(quantity) : -Number(quantity), product_id]);
    await connection.execute('INSERT INTO stock_transactions(product_id,type,quantity) VALUES(?,?,?)', [product_id, action, quantity]);
    await connection.commit();
    res.json({ message: `Stock ${action === 'add' ? 'added' : 'removed'} successfully.` });
  } catch (e) { await connection.rollback(); next(e); } finally { connection.release(); }
});

router.get('/purchases', async (req, res, next) => {
  try { res.json(await rows('SELECT pu.*,s.name supplier_name FROM purchases pu JOIN suppliers s ON s.id=pu.supplier_id ORDER BY pu.date DESC')); } catch (e) { next(e); }
});
router.post('/purchases', requireAdmin, async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const { supplier_id, items } = req.body;
    if (!required(supplier_id) || !Array.isArray(items) || items.length === 0) return res.status(400).json({ message: 'Incomplete data. Supplier and items required.' });
    await connection.beginTransaction();
    const total = items.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0);
    const [purchase] = await connection.execute('INSERT INTO purchases(supplier_id,total_amount) VALUES(?,?)', [supplier_id, total]);
    for (const item of items) {
      await connection.execute('INSERT INTO purchase_items(purchase_id,product_id,quantity,price) VALUES(?,?,?,?)', [purchase.insertId, item.product_id, item.quantity, item.price]);
      await connection.execute('UPDATE products SET quantity=quantity+? WHERE id=?', [item.quantity, item.product_id]);
    }
    await connection.commit();
    res.status(201).json({ message: 'Purchase recorded and stock updated.' });
  } catch (e) { await connection.rollback(); next(e); } finally { connection.release(); }
});

router.get('/dashboard', async (req, res, next) => {
  try {
    const [[counts]] = await pool.query('SELECT (SELECT COUNT(*) FROM products) total_products,(SELECT COUNT(*) FROM categories) total_categories,(SELECT COUNT(*) FROM suppliers) total_suppliers,(SELECT COUNT(*) FROM users) total_users,(SELECT COALESCE(SUM(quantity),0) FROM products) total_stock_quantity,(SELECT COUNT(*) FROM products WHERE quantity<=10) low_stock_count');
    const [recent] = await pool.query('SELECT st.id,p.name,st.type,st.quantity,st.date FROM stock_transactions st JOIN products p ON p.id=st.product_id ORDER BY st.date DESC LIMIT 5');
    const [chart] = await pool.query('SELECT c.name category,COALESCE(SUM(p.quantity),0) total_stock FROM categories c LEFT JOIN products p ON p.category_id=c.id GROUP BY c.id,c.name');
    res.json({ ...counts, recent_activities: recent, inventory_chart: chart });
  } catch (e) { next(e); }
});

router.get('/reports/:type', async (req, res, next) => {
  try {
    if (req.params.type === 'inventory') return res.json(await rows('SELECT p.*,c.name category_name,s.name supplier_name FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN suppliers s ON s.id=p.supplier_id'));
    if (req.params.type === 'low-stock') return res.json(await rows('SELECT * FROM products WHERE quantity<=10'));
    if (req.params.type === 'purchases') return res.json(await rows('SELECT pu.*,s.name supplier_name FROM purchases pu JOIN suppliers s ON s.id=pu.supplier_id ORDER BY pu.date DESC'));
    res.status(404).json({ message: 'Report not found.' });
  } catch (e) { next(e); }
});

router.get('/contact', requireAdmin, async (req, res, next) => { try { res.json(await rows('SELECT * FROM contact_messages ORDER BY created_at DESC')); } catch (e) { next(e); } });
router.post('/contact/read', requireAdmin, async (req, res, next) => { try { await rows('UPDATE contact_messages SET is_read=1 WHERE id=?', [req.body.id]); res.json({ message: 'Message marked as read.' }); } catch (e) { next(e); } });
router.delete('/contact/:id', requireAdmin, async (req, res, next) => { try { await rows('DELETE FROM contact_messages WHERE id=?', [req.params.id]); res.json({ message: 'Message deleted.' }); } catch (e) { next(e); } });

export default router;
