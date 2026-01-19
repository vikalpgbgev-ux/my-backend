const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db'); // ✅ FIXED: Yahan path sahi lagaya hai 'config/db'
const nodemailer = require('nodemailer');
const twilio = require('twilio');
const auth = require('../middleware/auth'); 

// --- CONFIGURATION ---
let client;
if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
    try { client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN); } catch (e) { console.log("Twilio Config Error:", e); }
}

// --- HELPER FUNCTIONS ---
const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

// --- EMAIL FUNCTION ---
const sendEmailOTP = async (email, otp) => {
    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: process.env.FROM_EMAIL, pass: process.env.EMAIL_PASS },
        tls: { rejectUnauthorized: false }
    });

    const html = `
        <div style="font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #0f172a; color: white; padding: 40px 20px; margin: 0 auto; border-radius: 12px; width: 100%; max-width: 600px; box-sizing: border-box; background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%);">
            <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="font-size: 48px; font-weight: 900; color: #00d4ff; text-transform: uppercase; letter-spacing: 6px; margin: 0; line-height: 1.1; text-shadow: 0 4px 10px rgba(0, 212, 255, 0.5);">
                    GBGX
                </h1>
                <p style="margin: 0; font-size: 16px; color: #94a3b8; font-weight: 400; letter-spacing: 1px; text-transform: uppercase; margin-top: 5px;">
                    The Era of New Era of Mobility
                </p>
            </div>

            <div style="background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 16px; padding: 40px 30px; text-align: center; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);">
                
                <h2 style="color: #ffffff; font-size: 24px; font-weight: 600; margin-bottom: 30px;">
                    Secure Your Account
                </h2>
                <p style="color: #cbd5e1; font-size: 18px; margin-bottom: 50px; line-height: 1.5;">
                    Use OTP below to secure your account. It is valid for <strong>5 minutes</strong>.
                </p>

                <div style="
                    background: linear-gradient(135deg, #00d4ff 0%, #0066ff 100%);
                    padding: 30px 40px;
                    border-radius: 12px;
                    font-size: 60px; 
                    font-weight: 800;
                    color: #ffffff; 
                    letter-spacing: 6px;
                    box-shadow: 0 15px 30px rgba(0, 212, 255, 0.4);
                    margin: 0 auto; 
                    display: inline-block;
                    min-width: 280px;
                    text-align: center;
                ">
                    ${otp}
                </div>
                
                <p style="font-size: 15px; color: #64748b; margin-top: 40px; line-height: 1.6;">
                    If you did not request this, please ignore this email or contact support.
                </p>
                
                <div style="margin-top: 50px; padding-top: 30px; border-top: 1px solid rgba(255, 255, 255, 0.1);">
                    <p style="color: #64748b; font-size: 14px; margin: 0; font-weight: 500;">
                        GBGX &copy; 2024. The Era of New Mobility.
                    </p>
                </div>
            </div>
        </div>
    `;

    const mailOptions = {
        from: process.env.FROM_EMAIL,
        to: email,
        subject: 'GBGX: Secure Your Access - The Era of New Mobility',
        html: html
    };

    try {
        await transporter.sendMail(mailOptions);
        console.log(`✅ PROFESSIONAL EMAIL SENT TO ${email}`);
    } catch (emailError) {
        console.error("❌ Nodemailer Error:", emailError.message);
        throw new Error("Failed to send OTP email."); 
    }
};

const sendSMSOTP = async (phone, otp) => {
    if (!client) return;
    let formattedPhone = phone.startsWith('+') ? phone : '+91' + phone;
    try {
        await client.messages.create({
            body: `GBGX: Your OTP is ${otp}. Valid for 5 minutes. - The Era of New Mobility.`,
            from: process.env.TWILIO_PHONE_NUMBER,
            to: formattedPhone
        });
    } catch (error) {
        console.log("SMS Error:", error.message);
    }
};

// --- ROUTES ---

// 1. REGISTER
router.post('/register', async (req, res) => {
    const { name, email, phone, password } = req.body;
    // Use pool directly or req.pool (if middleware sets it)
    const currentPool = req.pool || pool;

    if (!currentPool) return res.status(500).json({ message: "Database Connection Error" });

    try {
        const [existingUsers] = await currentPool.query(
            'SELECT id FROM users WHERE email = ? OR phone = ?', [email, phone]
        );
        if (existingUsers.length > 0) return res.status(400).json({ message: "User already exists" });

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const [result] = await currentPool.query(
            'INSERT INTO users (name, email, phone, password) VALUES (?, ?, ?, ?)',
            [name, email, phone, hashedPassword]
        );

        const payload = { user: { id: result.insertId } };
        const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '100h' });

        res.json({ token, user: { id: result.insertId, name, email, phone } });
    } catch (err) {
        console.error("Register Error:", err.message);
        res.status(500).send("Server Error");
    }
});

// 2. LOGIN
router.post('/login', async (req, res) => {
    const { email, password } = req.body;
    const currentPool = req.pool || pool;

    if (!currentPool) return res.status(500).json({ message: "Database Connection Error" });

    try {
        const [users] = await currentPool.query(
            'SELECT * FROM users WHERE email = ? OR phone = ?', [email, email]
        );
        if (users.length === 0) return res.status(400).json({ message: "Invalid Credentials" });

        const user = users[0];
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(400).json({ message: "Invalid Credentials" });

        const payload = { user: { id: user.id } };
        const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '100h' });

        res.json({ token, user: { id: user.id, name: user.name, email: user.email, phone: user.phone } });
    } catch (err) {
        console.error("Login Error:", err.message);
        res.status(500).send("Server Error");
    }
});

// 3. REQUEST OTP
router.post('/request-otp', async (req, res) => {
    const { identifier } = req.body;
    const currentPool = req.pool || pool;

    if (!currentPool) return res.status(500).json({ message: "Database Connection Error" });

    const isEmail = identifier.includes('@');

    try {
        const [users] = await currentPool.query(
            `SELECT * FROM users WHERE ${isEmail ? 'email' : 'phone'} = ?`,
            [identifier]
        );
        
        if (users.length === 0) return res.status(404).json({ message: "User not found" });
        const user = users[0];

        const otpCode = generateOTP();
        const expiresAt = new Date(new Date().getTime() + 5 * 60000);

        await currentPool.query(
            'UPDATE users SET otp_code = ?, otp_expires_at = ? WHERE id = ?',
            [otpCode, expiresAt, user.id]
        );

        if (isEmail) await sendEmailOTP(identifier, otpCode);
        else await sendSMSOTP(identifier, otpCode);

        console.log("Request OTP Success");
        res.json({ message: "OTP sent successfully" });
    } catch (error) {
        console.error("Request OTP Error:", error.message);
        res.status(500).json({ message: "Server Error", error: error.message });
    }
});

// 4. VERIFY OTP
router.post('/verify-otp', async (req, res) => {
    const { identifier, otp } = req.body;
    const currentPool = req.pool || pool;
    const isEmail = identifier.includes('@');

    if (!currentPool) return res.status(500).json({ message: "Database Connection Error" });

    try {
        const [users] = await currentPool.query(
            `SELECT * FROM users WHERE ${isEmail ? 'email' : 'phone'} = ?`,
            [identifier]
        );
        const user = users[0];
        if (!user || !user.otp_code) return res.status(400).json({ message: "Invalid Request" });

        if (new Date() > new Date(user.otp_expires_at)) return res.status(400).json({ message: "OTP Expired" });
        if (user.otp_code !== otp) return res.status(400).json({ message: "Invalid OTP" });

        res.json({ message: "OTP Verified", userId: user.id });
    } catch (error) {
        console.error("Verify OTP Error:", error.message);
        res.status(500).json({ message: "Server Error", error: error.message });
    }
});

// 5. RESET PASSWORD
router.post('/reset-password', async (req, res) => {
    const { identifier, newPassword } = req.body;
    const currentPool = req.pool || pool;
    const isEmail = identifier.includes('@');

    try {
        const [users] = await currentPool.query(
            `SELECT id FROM users WHERE ${isEmail ? 'email' : 'phone'} = ?`,
            [identifier]
        );
        if (users.length === 0) return res.status(404).json({ message: "User not found" });

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(newPassword, salt);

        await currentPool.query(
            'UPDATE users SET password = ?, otp_code = NULL, otp_expires_at = NULL WHERE id = ?',
            [hashedPassword, users[0].id]
        );

        res.json({ message: "Password reset successful" });
    } catch (error) {
        console.error("Reset Password Error:", error.message);
        res.status(500).json({ message: "Server Error" });
    }
});

// --- UPDATE PROFILE ---
router.put('/profile', auth, async (req, res) => {
    const { name, email, phone } = req.body;
    const currentPool = req.pool || pool;
    
    if (!currentPool) return res.status(500).json({ message: "Database Connection Error" });

    try {
        await currentPool.query(
            'UPDATE users SET name = ?, email = ?, phone = ? WHERE id = ?',
            [name, email, phone, req.user.id]
        );
        res.json({ message: "Profile updated" });
    } catch (error) {
        console.error("Profile Error:", error.message);
        res.status(500).json({ message: "Server Error" });
    }
});

// --- GET ADDRESSES ---
router.get('/address', auth, async (req, res) => {
    const currentPool = req.pool || pool;

    if (!currentPool) return res.status(500).json({ message: "Database Connection Error" });

    try {
        const [addresses] = await currentPool.query('SELECT * FROM addresses WHERE user_id = ?', [req.user.id]);
        res.json({ addresses });
    } catch (error) {
        console.error("Address Error:", error.message);
        res.status(500).json({ message: "Server Error" });
    }
});

// --- CART ROUTES ---

// ADD TO CART
router.post('/cart', auth, async (req, res) => {
    const currentPool = req.pool || pool;
    const { productId, quantity } = req.body;

    if (!currentPool) return res.status(500).json({ message: "Database Connection Error" });

    try {
        const [existing] = await currentPool.query(
            'SELECT id FROM cart WHERE user_id = ? AND product_id = ?', [req.user.id, productId]
        );

        if (existing.length > 0) {
            await currentPool.query(
                'UPDATE cart SET quantity = quantity + 1 WHERE user_id = ? AND product_id = ?',
                [req.user.id, productId]
            );
        } else {
            await currentPool.query(
                'INSERT INTO cart (user_id, product_id, quantity) VALUES (?, ?, ?)',
                [req.user.id, productId, quantity || 1]
            );
        }
        res.json({ message: "Cart updated" });
    } catch (error) {
        console.error("Cart Add Error:", error.message);
        res.status(500).json({ message: "Server Error" });
    }
});

// GET CART
router.get('/cart', auth, async (req, res) => {
    const currentPool = req.pool || pool;

    if (!currentPool) return res.status(500).json({ message: "Database Connection Error" });

    try {
        const query = `
            SELECT cart.id as cart_id, cart.quantity, products.id as product_id, products.title, products.price, products.image 
            FROM cart
            JOIN products ON cart.product_id = products.id
            WHERE cart.user_id = ?
        `;
        const [cartItems] = await currentPool.query(query, [req.user.id]);
        res.json(cartItems);
    } catch (err) {
        console.error("Cart Get Error:", err.message);
        res.status(500).send("Server Error");
    }
});

// UPDATE CART
router.put('/cart/:cartId', auth, async (req, res) => {
    const currentPool = req.pool || pool;
    const { quantity } = req.body;

    if (!currentPool) return res.status(500).json({ message: "Database Connection Error" });

    try {
        await currentPool.query(
            'UPDATE cart SET quantity = ? WHERE id = ? AND user_id = ?',
            [quantity, req.params.cartId, req.user.id]
        );
        res.json({ message: "Quantity updated" });
    } catch (err) {
        console.error("Cart Update Error:", err.message);
        res.status(500).send("Server Error");
    }
});

// DELETE CART
router.delete('/cart/:cartId', auth, async (req, res) => {
    const currentPool = req.pool || pool;

    if (!currentPool) return res.status(500).json({ message: "Database Connection Error" });

    try {
        await currentPool.query(
            'DELETE FROM cart WHERE id = ? AND user_id = ?',
            [req.params.cartId, req.user.id]
        );
        res.json({ message: "Item removed" });
    } catch (err) {
        console.error("Cart Delete Error:", err.message);
        res.status(500).json({ message: "Failed to remove item" });
    }
});

// --- ORDER ROUTES ---

router.post('/orders', auth, async (req, res) => {
    const currentPool = req.pool || pool;
    const { totalAmount, items, shippingAddress, paymentMethod } = req.body; 

    if (!currentPool) return res.status(500).json({ message: "Database Connection Error" });

    const connection = await currentPool.getConnection();
    try {
        await connection.beginTransaction();

        // Step1: Create Order
        const [orderResult] = await connection.query(
            'INSERT INTO orders (user_id, total_amount, payment_method) VALUES (?, ?, ?)',
            [req.user.id, totalAmount, paymentMethod]
        );
        const orderId = orderResult.insertId;

        // Step2: Insert Order Items
        const itemValues = items.map(item => [orderId, item.productId, item.quantity, item.price]);
        
        if (itemValues.length > 0) {
            await connection.query(
                'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES ?',
                [itemValues]
            );
        }

        // Step3: Clear Cart
        await connection.query(
            'DELETE FROM cart WHERE user_id = ?',
            [req.user.id]
        );

        await connection.commit();
        
        res.json({ success: true, message: "Order Placed Successfully!", orderId });

    } catch (error) {
        await connection.rollback();
        console.error("Order Error:", error.message);
        res.status(500).json({ message: "Failed to place order" });
    } finally {
        connection.release();
    }
});

// --- VERIFY USER ROUTE ---
router.get('/verify', auth, async (req, res) => {
    const currentPool = req.pool || pool;

    if (!currentPool) return res.status(500).json({ message: "Database Connection Error" });

    try {
        const [users] = await currentPool.query(
            'SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?',
            [req.user.id]
        );

        if (users.length === 0) {
            return res.status(404).json({ message: "User not found" });
        }

        const user = users[0];
        res.json({ user: user });

    } catch (error) {
        console.error("Verify User Error:", error.message);
        res.status(500).json({ message: "Server Error" });
    }
});

module.exports = router;