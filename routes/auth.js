const express = require("express");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const Admin = require("../models/Admin");

const isAuthenticated = require("../middleware/userAuth");

const router = express.Router();

// ===============================
// USER PROFILE
// ===============================

router.get("/profile", isAuthenticated, async (req, res) => {
    try {
        const user = await User.findById(req.session.userId);

        if (!user) {
            return res.redirect("/auth/login");
        }

        res.render("user/profile", { user });

    } catch (error) {
        console.error("Profile Error:", error);
        res.status(500).send("Unable to load profile.");
    }
});

// ===============================
// REGISTRATION PAGE
// ===============================

router.get("/register", (req, res) => {
    res.render("auth/register");
});

// ===============================
// USER REGISTRATION
// ===============================

router.post("/register", async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (
            typeof name !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string" ||
            !name.trim() ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).send("All fields are required.");
        }

        if (name.trim().length < 2) {
            return res.status(400).send("Name must be at least 2 characters.");
        }

        const normalizedEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).send("Please enter a valid email.");
        }

        if (password.length < 6) {
            return res.status(400).send(
                "Password must be at least 6 characters."
            );
        }

        const existingUser = await User.findOne({
            email: normalizedEmail
        });

        if (existingUser) {
            return res.status(409).send("Email is already registered.");
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const newUser = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            passwordHash
        });

        req.session.userId = newUser._id;
        req.session.adminId = null;

        req.session.notification = {
            type: "success",
            message: "Registration successful! Welcome to NewsVerse."
        };

        res.redirect("/");

    } catch (error) {
        console.error("Registration Error:", error);
        res.status(500).send("Registration failed.");
    }
});

// ===============================
// LOGIN PAGE
// ===============================

router.get("/login", (req, res) => {
    const notification = req.session.notification || null;

    delete req.session.notification;

    res.render("auth/login", { notification });
});

// ===============================
// USER AND ADMIN LOGIN
// ===============================

router.post("/login", async (req, res) => {
    try {
        const { identifier, password } = req.body;

        if (
            typeof identifier !== "string" ||
            typeof password !== "string" ||
            !identifier.trim() ||
            !password
        ) {
            return res.status(400).send("All fields are required.");
        }

        const value = identifier.trim();
        const normalizedEmail = value.toLowerCase();

        // USER LOGIN

        const user = await User.findOne({
            $expr: {
                $eq: [
                    {
                        $toLower: {
                            $trim: { input: "$email" }
                        }
                    },
                    normalizedEmail
                ]
            }
        }).select("+passwordHash");

        const passwordMatched = user
            ? await bcrypt.compare(password, user.passwordHash)
            : false;

        if (user && passwordMatched) {
            req.session.userId = user._id;
            req.session.adminId = null;

            req.session.notification = {
                type: "success",
                message: "Login successful! Welcome back."
            };

            return res.redirect("/");
        }

        // ADMIN LOGIN

        const admin = await Admin.findOne({
            username: value
        });

        if (
            admin &&
            await bcrypt.compare(password, admin.password)
        ) {
            req.session.adminId = admin._id;
            req.session.userId = null;

            req.session.notification = {
                type: "success",
                message: "Admin login successful!"
            };

            return res.redirect("/admin/dashboard");
        }

        req.session.notification = {
            type: "error",
            message: "Invalid username/email or password."
        };

        res.redirect("/auth/login");

    } catch (error) {
        console.error("Login Error:", error);
        res.status(500).send("Unable to login.");
    }
});

// ===============================
// UPDATE USER PROFILE
// ===============================

router.post("/profile", isAuthenticated, async (req, res) => {
    try {
        const { name, email } = req.body;

        if (
            typeof name !== "string" ||
            typeof email !== "string" ||
            !name.trim() ||
            !email.trim()
        ) {
            return res.status(400).send("All fields are required.");
        }

        if (name.trim().length < 2) {
            return res.status(400).send(
                "Name must be at least 2 characters."
            );
        }

        const normalizedEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).send("Please enter a valid email.");
        }

        const userId = req.session.userId;

        const existingUser = await User.findOne({
            email: normalizedEmail,
            _id: { $ne: userId }
        });

        if (existingUser) {
            return res.status(409).send("Email is already registered.");
        }

        const updatedUser = await User.findByIdAndUpdate(
            userId,
            {
                name: name.trim(),
                email: normalizedEmail
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!updatedUser) {
            return res.redirect("/auth/login");
        }

        res.redirect("/auth/profile");

    } catch (error) {
        console.error("Profile Update Error:", error);
        res.status(500).send("Unable to update profile.");
    }
});

// ===============================
// LOGOUT
// ===============================

router.post("/logout", (req, res, next) => {
    if (!req.session) {
        return res.redirect("/");
    }

    req.session.destroy((error) => {
        if (error) {
            return next(error);
        }

        res.clearCookie("newsverse.sid");
        res.redirect("/");
    });
});

module.exports = router;