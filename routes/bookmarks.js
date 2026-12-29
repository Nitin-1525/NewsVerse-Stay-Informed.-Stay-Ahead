const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const User = require("../models/User");
const News = require("../models/News");
const isAuthenticated = require("../middleware/userAuth");

// Show Saved News
router.get("/", isAuthenticated, async (req, res) => {
    try {
        const user = await User.findById(req.session.userId)
            .populate("bookmarks");

        res.render("news/bookmarks", {
            savedNews: user.bookmarks
        });

    } catch (error) {
        console.error("Bookmarks Error:", error);
        res.status(500).send("Unable to load bookmarks.");
    }
});

// Add Bookmark
router.post("/:id", isAuthenticated, async (req, res) => {
    try {
        const newsId = req.params.id;

        if (!mongoose.isValidObjectId(newsId)) {
            return res.status(400).send("Invalid news ID.");
        }

        const news = await News.findById(newsId);

        if (!news) {
            return res.status(404).send("News not found.");
        }

        await User.findByIdAndUpdate(
            req.session.userId,
            { $addToSet: { bookmarks: newsId } }
        );

        res.redirect(req.get("Referer") || "/");

    } catch (error) {
        console.error("Add Bookmark Error:", error);
        res.status(500).send("Unable to save bookmark.");
    }
});

// Remove Bookmark
router.delete("/:id", isAuthenticated, async (req, res) => {
    try {
        await User.findByIdAndUpdate(
            req.session.userId,
            { $pull: { bookmarks: req.params.id } }
        );

        res.redirect("/bookmarks");

    } catch (error) {
        console.error("Remove Bookmark Error:", error);
        res.status(500).send("Unable to remove bookmark.");
    }
});

module.exports = router;