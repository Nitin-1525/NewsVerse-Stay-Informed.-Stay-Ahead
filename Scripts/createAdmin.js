const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const dotenv = require("dotenv");
const Admin = require("../models/Admin");

dotenv.config();

async function createOwner() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing from .env");
    }

    if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD) {
      throw new Error("Owner credentials are missing from .env");
    }

    if (process.env.ADMIN_PASSWORD.length < 12) {
      throw new Error("Password must contain at least 12 characters.");
    }

    await mongoose.connect(process.env.MONGO_URI);

    // Check whether an Owner already exists
    const existingOwner = await Admin.findOne({ role: "owner" });

    if (existingOwner) {
      console.log("Owner account already exists.");
      return;
    }

    const username = process.env.ADMIN_USERNAME.trim();

    // Prevent duplicate usernames
    const existingAdmin = await Admin.findOne({ username });

    if (existingAdmin) {
      throw new Error("This username already exists. Choose another username.");
    }

    const hashedPassword = await bcrypt.hash(
      process.env.ADMIN_PASSWORD,
      12
    );

    await Admin.create({
      username,
      password: hashedPassword,
      role: "owner",
    });

    console.log("Owner account created successfully!");

  } catch (error) {
    console.error("Owner setup failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

createOwner();