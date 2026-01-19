const jwt = require('jsonwebtoken');

const auth = (req, res, next) => {
    try {
        // ✅ FIXED: Safe token extraction - won't crash if header is missing
        const authHeader = req.header("Authorization");
        if (!authHeader) {
            return res.status(401).json({ message: "No token provided" });
        }

        const parts = authHeader.split(" ");
        if (parts.length !== 2 || parts[0] !== "Bearer") {
            return res.status(401).json({ message: "Invalid token format" });
        }

        const token = parts[1];

        // ✅ FIXED: JWT_SECRET check
        if (!process.env.JWT_SECRET) {
            console.error("CRITICAL ERROR: JWT_SECRET is missing in .env!");
            return res.status(500).json({ message: "Internal Server Error" });
        }

        // ✅ FIXED: Verify Token with JWT_SECRET
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        
        // Attach user to req object
        req.user = decoded.user; 

        next();
    } catch (error) {
        console.error("Auth Middleware Error:", error.message);
        return res.status(401).json({ message: "Token is not valid" });
    }
};

module.exports = auth;