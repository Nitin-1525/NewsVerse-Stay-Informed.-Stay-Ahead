const express = require("express");
const mongoose = require("mongoose");
const News = require("../models/News");
const isAdmin = require("../middleware/auth");
const { fetchAllNews } = require("../services/newsFetcher");

const router = express.Router();


// =================================
// REFRESH NEWS FROM RSS + NEWS API
// POST /api/news/refresh
// =================================

router.post("/news/refresh", async (req, res, next) => {
    try {
        console.log("Manual news refresh started...");

        // Fetch fresh news from external sources
        await req.app.locals.refreshNews();

        // Clear homepage cache
        if (req.app.locals.homeCache) {
            req.app.locals.homeCache.clear();
        }

        // Get latest saved news
        const news = await News.find({
            status: "published"
        })
        .sort({ createdAt: -1 })
        .limit(10)
        .select("-__v");

        console.log("Manual news refresh completed.");

        res.status(200).json({
            success: true,
            message: "News refreshed successfully.",
            count: news.length,
            data: news
        });

    } catch (error) {
        console.error("Manual News Refresh Error:", error.message);
        next(error);
    }
});
// =================================
// GET ALL PUBLISHED NEWS
// GET /api/news
// =================================

router.get("/news", async (req, res, next) => {
try {
const page = Math.max(1, parseInt(req.query.page) || 1);
const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 10));

    const totalNews = await News.countDocuments({
        status: "published"
    });

   const news = await News.find({ status: "published" })
    .sort({ publishedAt: -1 })
    .limit(10)
    .select("-__v");

    res.status(200).json({
        success: true,
        count: news.length,
        totalNews,
        currentPage: page,
        totalPages: Math.ceil(totalNews / limit),
        data: news
    });

} catch (error) {
    next(error);
}


});

// =================================
// GET SINGLE NEWS BY ID
// GET /api/news/:id
// =================================

router.get("/news/:id", async (req, res, next) => {
try {
const { id } = req.params;


    if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({
            success: false,
            message: "Invalid news ID."
        });
    }

    const news = await News.findOne({
        _id: id,
        status: "published"
    }).select("-__v");

    if (!news) {
        return res.status(404).json({
            success: false,
            message: "News not found."
        });
    }

    res.status(200).json({
        success: true,
        data: news
    });

} catch (error) {
    next(error);
}


});

// =================================
// CREATE NEWS
// POST /api/news
// ADMIN ONLY
// =================================

router.post("/news", isAdmin, async (req, res, next) => {
try {
const { title, description, content, category } = req.body;


    if (
        typeof title !== "string" ||
        typeof description !== "string" ||
        typeof content !== "string" ||
        typeof category !== "string" ||
        !title.trim() ||
        !description.trim() ||
        !content.trim() ||
        !category.trim()
    ) {
        return res.status(400).json({
            success: false,
            message: "All required fields must be provided."
        });
    }

    if (
        title.trim().length > 200 ||
        description.trim().length > 1000 ||
        content.trim().length > 30000
    ) {
        return res.status(400).json({
            success: false,
            message: "Input exceeds allowed length."
        });
    }

    const Category = require("../models/Category");

    const categoryExists = await Category.exists({
        name: category.trim()
    });

    if (!categoryExists) {
        return res.status(400).json({
            success: false,
            message: "Invalid category."
        });
    }

    const slug = title.trim()
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 100) + "-" + Date.now().toString(36);

    const news = await News.create({
        title: title.trim(),
        slug,
        description: description.trim(),
        content: content.trim(),
        category: category.trim(),
        author: "NewsVerse Editorial",
        status: "draft",
        publishedAt: null
    });

    res.status(201).json({
        success: true,
        message: "News created successfully.",
        data: news
    });

} catch (error) {
    next(error);
}

});

// =================================
// UPDATE NEWS
// PUT /api/news/:id
// ADMIN ONLY
// =================================

router.put("/news/:id", isAdmin, async (req, res, next) => {
try {
const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({
            success: false,
            message: "Invalid news ID."
        });
    }

    const allowedFields = [
        "title",
        "description",
        "content",
        "category",
        "trending"
    ];

    const updates = {};

    for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
            updates[field] = req.body[field];
        }
    }

    if (updates.title !== undefined) {
        if (
            typeof updates.title !== "string" ||
            !updates.title.trim() ||
            updates.title.trim().length > 200
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid title."
            });
        }

        updates.title = updates.title.trim();
        updates.slug = updates.title.toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") + "-" + Date.now().toString(36);
    }

    if (updates.description !== undefined) {
        if (
            typeof updates.description !== "string" ||
            !updates.description.trim() ||
            updates.description.trim().length > 1000
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid description."
            });
        }

        updates.description = updates.description.trim();
    }

    if (updates.content !== undefined) {
        if (
            typeof updates.content !== "string" ||
            !updates.content.trim() ||
            updates.content.trim().length > 30000
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid content."
            });
        }

        updates.content = updates.content.trim();
    }

    if (updates.category !== undefined) {
        const Category = require("../models/Category");

        if (typeof updates.category !== "string" ||
            !await Category.exists({ name: updates.category.trim() })) {
            return res.status(400).json({
                success: false,
                message: "Invalid category."
            });
        }

        updates.category = updates.category.trim();
    }

    if (
        updates.trending !== undefined &&
        typeof updates.trending !== "boolean"
    ) {
        return res.status(400).json({
            success: false,
            message: "Trending must be true or false."
        });
    }

    const news = await News.findByIdAndUpdate(
        id,
        updates,
        {
            new: true,
            runValidators: true
        }
    );

    if (!news) {
        return res.status(404).json({
            success: false,
            message: "News not found."
        });
    }

    res.status(200).json({
        success: true,
        message: "News updated successfully.",
        data: news
    });

} catch (error) {
    next(error);
}

});

// =================================
// DELETE NEWS
// DELETE /api/news/:id
// ADMIN ONLY
// =================================

router.delete("/news/:id", isAdmin, async (req, res, next) => {
try {
const { id } = req.params;


    if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({
            success: false,
            message: "Invalid news ID."
        });
    }

    const news = await News.findByIdAndDelete(id);

    if (!news) {
        return res.status(404).json({
            success: false,
            message: "News not found."
        });
    }

    res.status(200).json({
        success: true,
        message: "News deleted successfully."
    });

} catch (error) {
    next(error);
}


});

module.exports = router;
