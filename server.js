const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '.')));

// Database setup
const db = new sqlite3.Database(path.join(__dirname, 'database.sqlite'), (err) => {
    if (err) {
        console.error('Error opening database', err);
    } else {
        console.log('Database connected');
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password TEXT,
            role TEXT,
            consent BOOLEAN,
            linked_wearer TEXT,
            relation TEXT
        )`);
        db.run(`CREATE TABLE IF NOT EXISTS sos_alerts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            wearer_username TEXT,
            lat REAL,
            lng REAL,
            status TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);
    }
});

// API Routes
app.post('/api/signup', async (req, res) => {
    const { username, password, role, consent, linked_wearer, relation } = req.body;

    if (!username || !password || !role || consent !== true) {
        return res.status(400).json({ error: 'All fields and consent are required.' });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        db.run(
            `INSERT INTO users (username, password, role, consent, linked_wearer, relation) VALUES (?, ?, ?, ?, ?, ?)`,
            [username, hashedPassword, role, consent ? 1 : 0, linked_wearer || null, relation || null],
            function(err) {
                if (err) {
                    return res.status(400).json({ error: 'Username already exists.' });
                }
                res.status(201).json({ message: 'User created successfully.', id: this.lastID });
            }
        );
    } catch (err) {
        res.status(500).json({ error: 'Server error during hashing.' });
    }
});

app.post('/api/login', (req, res) => {
    const { username, password, role } = req.body;

    if (!username || !password || !role) {
        return res.status(400).json({ error: 'Username, password, and role are required.' });
    }

    db.get(`SELECT * FROM users WHERE username = ? AND role = ?`, [username, role], async (err, row) => {
        if (err) {
            return res.status(500).json({ error: 'Database error.' });
        }
        if (!row) {
            return res.status(401).json({ error: 'Invalid credentials or role.' });
        }

        const match = await bcrypt.compare(password, row.password);
        if (match) {
            // In a real app, generate a JWT token here
            res.json({ message: 'Login successful.', user: { username: row.username, role: row.role } });
        } else {
            res.status(401).json({ error: 'Invalid credentials.' });
        }
    });
});

// SOS Routes
app.post('/api/trigger-sos', (req, res) => {
    const { wearer_username, lat, lng } = req.body;
    if (!wearer_username || !lat || !lng) {
        return res.status(400).json({ error: 'Missing SOS data' });
    }
    db.run(
        `INSERT INTO sos_alerts (wearer_username, lat, lng, status) VALUES (?, ?, ?, ?)`,
        [wearer_username, lat, lng, 'ACTIVE'],
        function(err) {
            if (err) return res.status(500).json({ error: 'Database error' });
            res.json({ message: 'SOS Triggered', id: this.lastID });
        }
    );
});

app.get('/api/check-sos', (req, res) => {
    db.get(
        `SELECT * FROM sos_alerts WHERE status = 'ACTIVE' OR status = 'DISPATCHED' ORDER BY timestamp DESC LIMIT 1`,
        [],
        (err, row) => {
            if (err) return res.status(500).json({ error: 'Database error' });
            if (!row) return res.json({ status: 'SAFE' });
            res.json({ status: 'ALERT', alert: row });
        }
    );
});

app.post('/api/action-sos', (req, res) => {
    const { id, action } = req.body;
    if (!id || !action) return res.status(400).json({ error: 'Missing data' });
    
    let newStatus = action === 'RESOLVED' ? 'RESOLVED' : 'DISPATCHED'; // Simple logic
    db.run(
        `UPDATE sos_alerts SET status = ? WHERE id = ?`,
        [newStatus, id],
        function(err) {
            if (err) return res.status(500).json({ error: 'Database error' });
            res.json({ message: 'Action recorded' });
        }
    );
});

// Start server
app.listen(PORT, () => {
    console.log(`Aura & Aegis server running on http://localhost:${PORT}`);
});
