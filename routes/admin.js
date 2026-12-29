const express = require("express");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

const Admin = require("../models/Admin");
const News = require("../models/News");
const Category = require("../models/Category");
const isAdmin = require("../middleware/auth");

const router = express.Router();

const cloudinary = require("../config/cloudinary");
const upload = require("../middleware/upload");
const isOwner = require("../middleware/isOwner");

const { GoogleGenAI } = require("@google/genai");

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

function createSlug(title) {
  return (
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 100) +
    "-" +
    Date.now().toString(36)
  );
}

function validateNewsInput(body = {}) {
  const { title, description, content, category } = body;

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
    return "Please provide a title, description, content and valid category.";
  }

  if (
    title.trim().length > 200 ||
    description.trim().length > 1000 ||
    content.trim().length > 30000
  ) {
    return "One or more fields exceed the allowed length.";
  }

  return null;
}

// ===============================
// ADMIN LOGIN PAGE
// ===============================

router.get("/login", (req, res) => {
  if (req.session.adminId) {
    return res.redirect("/admin/dashboard");
  }

  res.render("admin/login", { error: null });
});

// ===============================
// ADMIN LOGIN
// ===============================

router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      return res.status(400).render("admin/login", {
        error: "Please enter your username and password."
      });
    }

    const admin = await Admin.findOne({
      username: username.trim()
    });

    const passwordMatches = admin
      ? await bcrypt.compare(password, admin.password)
      : false;

    if (!passwordMatches) {
      return res.status(401).render("admin/login", {
        error: "Invalid username or password."
      });
    }

    req.session.regenerate((err) => {
      if (err) {
        console.error("Admin Session Error:", err);
        return res.status(500).send("Unable to login.");
      }

      req.session.adminId = admin._id;
      req.session.userId = null;

      req.session.save((err) => {
        if (err) {
          console.error("Admin Session Save Error:", err);
          return res.status(500).send("Unable to login.");
        }

        res.redirect("/admin/dashboard");
      });
    });

  } catch (error) {
    console.error("Admin Login Error:", error);
    res.status(500).send("Unable to login.");
  }
});

// ===============================
// ADMIN DASHBOARD
// ===============================

router.get("/dashboard", isAdmin, async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = 10;

    const totalNews = await News.countDocuments();

    const totalPages = Math.ceil(totalNews / limit);
    const currentPage = Math.min(page, Math.max(totalPages, 1));

    const newsList = await News.find()
      .sort({ publishedAt: -1 })
      .skip((currentPage - 1) * limit)
      .limit(limit);

    res.render("admin/dashboard", {
      newsList,
      totalNews,
      currentPage,
      totalPages,
      limit
    });

  } catch (error) {
    next(error);
  }
});

// ===============================
// AI NEWS GENERATION
// ===============================

router.post("/ai/generate-news", isAdmin, async (req, res, next) => {
  try {
    const { topic } = req.body;

    if (typeof topic !== "string" || !topic.trim() || topic.length > 300) {
      return res.status(400).json({
        error: "Please enter a valid news topic (maximum 300 characters).",
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "Gemini AI is not configured.",
      });
    }

    const response = await ai.models.generateContent({
      model: "gemini-flash-latest",
      contents: `
        You are a professional news writer.

        Create a factual, neutral news article based on this topic:
        ${topic.trim()}

        Do not invent specific facts, quotes, statistics, or events.
        If the topic lacks current information, write cautiously
        and indicate where facts need verification.

        Return ONLY valid JSON with these three string fields:
        {
          "title": "News headline",
          "description": "Short description in 2-3 sentences",
          "content": "Detailed news article"
        }
      `,
    });

    const text = response.text
      .replace(/^```json\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    const article = JSON.parse(text);

    if (
      typeof article.title !== "string" ||
      typeof article.description !== "string" ||
      typeof article.content !== "string" ||
      !article.title.trim() ||
      !article.description.trim() ||
      !article.content.trim()
    ) {
      throw new Error("Invalid AI response format.");
    }

    if (
      article.title.length > 200 ||
      article.description.length > 1000 ||
      article.content.length > 30000
    ) {
      return res.status(422).json({
        error: "Generated content exceeds the allowed length.",
      });
    }

    res.json(article);

  } catch (error) {
    console.error("AI News Generation Error:", error.message);

    res.status(500).json({
      error: "Unable to generate news right now. Please try again.",
    });
  }
});

// ===============================
// ADD NEWS FORM
// ===============================

router.get("/news/new", isAdmin, async (req, res, next) => {
  try {
    const categories = await Category.find().sort({ name: 1 });

    res.render("admin/new", {
      error: null,
      categories: categories.map((category) => category.name),
    });

  } catch (error) {
    next(error);
  }
});

// ===============================
// CREATE NEWS
// ===============================

router.post(
  "/news",
  isAdmin,
  upload.single("image"),
  async (req, res, next) => {
    try {
      const categories = await Category.find().sort({ name: 1 });
      const categoryNames = categories.map((category) => category.name);

      const validationError = validateNewsInput(req.body);

      if (validationError) {
        return res.status(400).render("admin/new", {
          error: validationError,
          categories: categoryNames,
        });
      }

      const categoryExists = await Category.exists({
        name: req.body.category.trim(),
      });

      if (!categoryExists) {
        return res.status(400).render("admin/new", {
          error: "Please select a valid category.",
          categories: categoryNames,
        });
      }

      const status = req.body.status || "published";

      if (!["draft", "published"].includes(status)) {
        return res.status(400).render("admin/new", {
          error: "Invalid news status.",
          categories: categoryNames,
        });
      }

      if (!req.file) {
        return res.status(400).render("admin/new", {
          error: "Please select a news image.",
          categories: categoryNames,
        });
      }

      const image = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: "newsverse",
            resource_type: "image",
          },
          (error, result) => {
            if (error) return reject(error);
            resolve(result.secure_url);
          }
        );

        stream.end(req.file.buffer);
      });

      await News.create({
        title: req.body.title.trim(),
        slug: createSlug(req.body.title),
        description: req.body.description.trim(),
        content: req.body.content.trim(),
        image,
        category: req.body.category,
        author: "NewsVerse Editorial",
        trending: req.body.trending === "on",
        status,
        publishedAt: status === "published" ? new Date() : null,
      });

      res.redirect("/admin/dashboard");

    } catch (error) {
      console.error("Create news error:", error.message);
      next(error);
    }
  }
);

// ===============================
// EDIT NEWS FORM
// ===============================

router.get("/news/:id/edit", isAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).send("News not found.");
    }

    const news = await News.findById(req.params.id);

    if (!news) {
      return res.status(404).send("News not found.");
    }

    const categories = await Category.find().sort({ name: 1 });

    res.render("admin/edit", {
      news,
      error: null,
      categories: categories.map((category) => category.name),
    });

  } catch (error) {
    next(error);
  }
});

// ===============================
// UPDATE NEWS
// ===============================

router.put(
  "/news/:id",
  isAdmin,
  upload.single("image"),
  async (req, res, next) => {
    try {
      console.log("Edit request body:", req.body);

      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(404).send("News article not found");
      }

      const news = await News.findById(req.params.id);

      if (!news) {
        return res.status(404).send("News article not found");
      }

      const categories = await Category.find().sort({ name: 1 });
      const categoryNames = categories.map((category) => category.name);

      const validationError = validateNewsInput(req.body);

      if (validationError) {
        return res.status(400).render("admin/edit", {
          news,
          error: validationError,
          categories: categoryNames,
        });
      }

      const categoryExists = await Category.exists({
        name: req.body.category.trim(),
      });

      if (!categoryExists) {
        return res.status(400).render("admin/edit", {
          news,
          error: "Please select a valid category.",
          categories: categoryNames,
        });
      }

      if (req.file) {
        const result = await new Promise((resolve, reject) => {
          const stream = cloudinary.uploader.upload_stream(
            {
              folder: "newsverse",
              resource_type: "image",
            },
            (error, uploadedImage) => {
              if (error) return reject(error);
              resolve(uploadedImage);
            }
          );

          stream.end(req.file.buffer);
        });

        news.image = result.secure_url;
      }

      news.title = req.body.title.trim();
      news.slug = createSlug(req.body.title);
      news.description = req.body.description.trim();
      news.content = req.body.content.trim();
      news.category = req.body.category;
      news.trending = req.body.trending === "on";

      await news.save();

      res.redirect("/admin/dashboard");

    } catch (error) {
      next(error);
    }
  }
);

// ===============================
// UPDATE NEWS STATUS
// ===============================

router.post("/news/:id/status", isAdmin, async (req, res, next) => {
  try {
    const { status } = req.body;

    if (!["draft", "published"].includes(status)) {
      return res.status(400).send("Invalid news status.");
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).send("News not found.");
    }

    const news = await News.findById(req.params.id);

    if (!news) {
      return res.status(404).send("News not found.");
    }

    news.status = status;

    if (status === "published") {
      if (!news.publishedAt || news.publishedAt < new Date(0)) {
        news.publishedAt = new Date();
      }
    } else {
      news.publishedAt = null;
    }

    await news.save();

    res.redirect("/admin/dashboard");

  } catch (error) {
    next(error);
  }
});

// ===============================
// CATEGORY MANAGEMENT
// ===============================

router.get("/categories", isAdmin, async (req, res, next) => {
  try {
    const categories = await Category.find().sort({ name: 1 });

    res.render("admin/categories", {
      categories,
      error: null,
    });

  } catch (error) {
    next(error);
  }
});

// ADD CATEGORY

router.post("/categories", isAdmin, async (req, res, next) => {
  try {
    const name = req.body.name?.trim();
    const description = req.body.description?.trim() || "";

    if (!name || name.length > 50 || description.length > 300) {
      const categories = await Category.find().sort({ name: 1 });

      return res.status(400).render("admin/categories", {
        categories,
        error: "Please enter a valid category name and description.",
      });
    }

    const slug = name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

    await Category.create({
      name,
      slug,
      description,
    });

    res.redirect("/admin/categories");

  } catch (error) {
    if (error.code === 11000) {
      const categories = await Category.find().sort({ name: 1 });

      return res.status(400).render("admin/categories", {
        categories,
        error: "This category already exists.",
      });
    }

    next(error);
  }
});

// DELETE CATEGORY

router.post("/categories/:id/delete", isAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).send("Category not found.");
    }

    const category = await Category.findById(req.params.id);

    if (!category) {
      return res.status(404).send("Category not found.");
    }

    const newsExists = await News.exists({
      category: category.name,
    });

    if (newsExists) {
      const categories = await Category.find().sort({ name: 1 });

      return res.status(400).render("admin/categories", {
        categories,
        error: "This category is being used by news and cannot be deleted.",
      });
    }

    await Category.findByIdAndDelete(req.params.id);

    res.redirect("/admin/categories");

  } catch (error) {
    next(error);
  }
});

// ===============================
// CREATE NEW ADMIN - FORM
// ===============================

router.get("/admins/new", isOwner, (req, res) => {
  res.render("admin/new-admin", {
    error: null,
  });
});

// ===============================
// CREATE NEW ADMIN
// ===============================

router.post("/admins", isOwner, async (req, res, next) => {
  try {
    const { username, password } = req.body;

    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      return res.status(400).render("admin/new-admin", {
        error: "Please enter a valid username and password.",
      });
    }

    const cleanUsername = username.trim();

    if (
      cleanUsername.length < 3 ||
      cleanUsername.length > 30 ||
      !/^[a-zA-Z0-9_]+$/.test(cleanUsername)
    ) {
      return res.status(400).render("admin/new-admin", {
        error: "Username must be 3-30 characters and contain only letters, numbers or underscores.",
      });
    }

    if (password.length < 12 || password.length > 128) {
      return res.status(400).render("admin/new-admin", {
        error: "Password must be between 12 and 128 characters.",
      });
    }

    const existingAdmin = await Admin.findOne({
      username: cleanUsername,
    });

    if (existingAdmin) {
      return res.status(409).render("admin/new-admin", {
        error: "This admin username already exists.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    await Admin.create({
      username: cleanUsername,
      password: hashedPassword,
      role: "admin",
    });

    res.redirect("/admin/dashboard");

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).render("admin/new-admin", {
        error: "This admin username already exists.",
      });
    }

    next(error);
  }
});

// ===============================
// MANAGE ADMINS
// ===============================

router.get("/admins", isOwner, async (req, res, next) => {
  try {
    const admins = await Admin.find()
      .select("username createdAt")
      .sort({ createdAt: 1 });

    res.render("admin/manage-admins", {
      admins,
      currentAdminId: req.session.adminId,
      error: req.query.error || null,
    });

  } catch (error) {
    next(error);
  }
});

// ===============================
// DELETE ADMIN
// ===============================

router.post("/admins/:id/delete", isOwner, async (req, res, next) => {
  try {
    const adminId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(adminId)) {
      return res.redirect(
        "/admin/admins?error=" + encodeURIComponent("Invalid admin ID.")
      );
    }

    if (adminId === req.session.adminId.toString()) {
      return res.redirect(
        "/admin/admins?error=" +
        encodeURIComponent("You cannot delete your own account.")
      );
    }

    const totalAdmins = await Admin.countDocuments();

    if (totalAdmins <= 1) {
      return res.redirect(
        "/admin/admins?error=" +
        encodeURIComponent("At least one admin account must remain.")
      );
    }

    const deletedAdmin = await Admin.findByIdAndDelete(adminId);

    if (!deletedAdmin) {
      return res.redirect(
        "/admin/admins?error=" +
        encodeURIComponent("Admin account not found.")
      );
    }

    res.redirect("/admin/admins");

  } catch (error) {
    next(error);
  }
});

// ===============================
// ADMIN LOGOUT
// ===============================

router.post("/logout", isAdmin, (req, res, next) => {
  req.session.destroy((err) => {
    if (err) {
      return next(err);
    }

    res.clearCookie("newsverse.sid");
    res.redirect("/admin/login");
  });
});

module.exports = router;