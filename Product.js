const mongoose = require('mongoose');

const ProductSchema = new mongoose.Schema({
    title: String,
    description: String,
    price: Number,
    color: String,
    stock: Number,
    image: String
});

module.exports = mongoose.model('Product', ProductSchema);