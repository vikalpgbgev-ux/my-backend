const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    phone: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    
    // OTP Fields (Temporary storage)
    otp: {
        code: { type: String },
        expiresAt: { type: Date }
    },
    
    cart: [
        {
            productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
            title: String,
            description: String,
            price: Number,
            color: String,
            stock: Number,
            image: String,
            quantity: { type: Number, default: 1 }
        }
    ],

    // --- NEW: ADDRESSES FIELD ---
    addresses: [
        {
            fullName: { type: String, required: true },
            mobile: { type: String, required: true },
            pincode: { type: String, required: true },
            state: { type: String, required: true },
            city: { type: String, required: true },
            addressLine1: { type: String, required: true }, // Address 1
            addressLine2: { type: String },                  // Address 2 (Optional)
            landmark: { type: String },
            isDefault: { type: Boolean, default: false }
        }
    ]

}, { timestamps: true });

module.exports = mongoose.model('User', UserSchema);