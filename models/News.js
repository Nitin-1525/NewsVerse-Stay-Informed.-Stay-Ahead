const mongoose = require("mongoose");

const newsSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    sourceUrl: {
  type: String,
  unique: true,
  sparse: true,
  trim: true,
},

sourceName: {
  type: String,
  default: "NewsVerse",
},
    description: {
      type: String,
      required: true,
    },

    content: {
      type: String,
      required: true,
    },

    image: {
      type: String,
      default: "",
    },

   category: {
      type: String,
      required: true,
      trim: true,
    },

    author: {
      type: String,
      default: "NewsVerse Editorial",
    },

    trending: {
      type: Boolean,
      default: false,
    },

status: {
  type: String,
  enum: ["draft", "published"],
  default: "published",
},

publishedAt: {
  type: Date,
  default: Date.now,
},
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("News", newsSchema);