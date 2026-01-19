const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
require('dotenv').config();

const app = express();

// 1. Initialize Database (Ye ek Promise return karta hai)
const dbPoolPromise = connectDB();

// 2. CRITICAL FIX: Async Middleware
// Promise resolve hone ka wait karo, phir req.pool mein assign karo
app.use(async (req, res, next) => {
    try {
        const pool = await dbPoolPromise;
        req.pool = pool; // Ab req.pool mein actual MySQL Pool object hoga
        next();
    } catch (error) {
        console.error("Middleware Error:", error.message);
        return res.status(500).json({ message: "Database Connection Failed" });
    }
});

// 3. Standard Middleware
app.use(express.json());
app.use(cors());

// 4. Routes
app.use('/api/user', require('./routes/user'));

// 5. Default Route
app.get('/', (req, res) => res.send('API is Running...'));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server started on port ${PORT}`)); 