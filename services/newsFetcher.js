const News = require("../models/News");
const Parser = require("rss-parser");

const parser = new Parser({
    customFields: {
        item: [
            ["content:encoded", "contentEncoded"],
            ["media:content", "mediaContent"],
            ["media:thumbnail", "mediaThumbnail"],
        ],
    },
});

const RSS_FEEDS = [
    {
        url: "https://feeds.bbci.co.uk/news/world/rss.xml",
        category: "World",
    },
    {
        url: "https://feeds.bbci.co.uk/news/technology/rss.xml",
        category: "Technology",
    },
    {
        url: "https://feeds.bbci.co.uk/news/business/rss.xml",
        category: "Business",
    },
];


// Remove HTML tags and clean text
function cleanText(value) {
    if (!value) return "";

    return String(value)
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/\s+/g, " ")
        .trim();
}


// Save News
// Save or Update News
async function saveNews(article) {

    if (!article.title || !article.sourceUrl) {
        console.log("Invalid article skipped:", article.title);
        return "skipped";
    }

    try {

        const slug =
            article.title
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-|-$/g, "")
                .slice(0, 80) +
            "-" +
            Date.now().toString(36);

        const description =
            cleanText(article.description) || article.title;

        const content =
            cleanText(article.content) || description;

        const publishedDate = article.publishedAt
            ? new Date(article.publishedAt)
            : new Date();

        const validDate = !isNaN(publishedDate.getTime())
            ? publishedDate
            : new Date();

        const existingNews = await News.findOne({
            sourceUrl: article.sourceUrl
        });

        // Update existing article
        if (existingNews) {

            await News.updateOne(
                { _id: existingNews._id },
                {
                    $set: {
                        title: article.title.slice(0, 200),
                        description: description.slice(0, 2000),
                        content,
                        image: article.image || existingNews.image,
                        sourceName: article.sourceName || existingNews.sourceName,
                        publishedAt: validDate,
                        trending: true
                    }
                }
            );

            return "updated";
        }

        // Create new article
        await News.create({

            title: article.title.slice(0, 200),
            slug,
            sourceUrl: article.sourceUrl,
            sourceName: article.sourceName || "News Source",
            description: description.slice(0, 2000),
            content,
            image: article.image || "",
            category: article.category || "World",
            author: article.sourceName || "NewsVerse Editorial",
            status: "published",
            trending: true,
            publishedAt: validDate

        });

        return "created";

    } catch (error) {

        if (error.code === 11000) {
            console.log("Duplicate article skipped:", article.title);
            return "skipped";
        }

        console.error("Save News Error:", error.message);

        return "error";
    }
}

// Fetch RSS News
// Fetch RSS News
async function fetchRSSNews() {
    let saved = 0;

    const results = await Promise.allSettled(
        RSS_FEEDS.map(async (feedInfo) => {

            const feed = await parser.parseURL(feedInfo.url);
            console.log(
    `RSS CHECK: ${feedInfo.category} - ${feed.items.length} articles received`
);

if (feed.items.length > 0) {
    console.log("First RSS Article:", {
        title: feed.items[0].title,
        link: feed.items[0].link,
        published: feed.items[0].isoDate
    });
}
            let feedSaved = 0;

            for (const item of feed.items) {

                const description = cleanText(
                    item.contentSnippet ||
                    item.summary ||
                    item.description ||
                    item.title
                );

                const fullContent = cleanText(
                    item.contentEncoded ||
                    item.content ||
                    item.summary ||
                    item.description ||
                    description
                );

                const image =
                    item.enclosure?.url ||
                    item.mediaThumbnail?.$?.url ||
                    item.mediaContent?.$?.url ||
                    "";

                const result = await saveNews({
                    title: item.title,
                    sourceUrl: item.link,
                    sourceName: feed.title || "RSS News",
                    description,
                    content: fullContent,
                    image,
                    category: feedInfo.category,
                    publishedAt: item.isoDate || item.pubDate,
                });

                if (result) {
                    feedSaved++;
                }
            }

            console.log(
                `${feedInfo.category}: ${feedSaved} new articles saved.`
            );

            return feedSaved;
        })
    );

    for (const result of results) {
        if (result.status === "fulfilled") {
            saved += result.value;
        } else {
            console.error("RSS Feed Error:", result.reason.message);
        }
    }

    console.log(`RSS Total: ${saved} new articles saved.`);

    return saved;
}


// Fetch NewsAPI News
async function fetchNewsAPI() {

    if (!process.env.NEWS_API_KEY) {
        console.log("NewsAPI key not configured.");
        return;
    }

    const categories = [
        "business",
        "entertainment",
        "health",
        "sports",
        "technology",
    ];

    let saved = 0;

    for (const category of categories) {
        try {

            const url = new URL(
                "https://newsapi.org/v2/top-headlines"
            );

            url.searchParams.set("country", "in");
            url.searchParams.set("category", category);
            url.searchParams.set("pageSize", "20");

            const response = await fetch(url, {
                headers: {
                    "X-Api-Key": process.env.NEWS_API_KEY,
                },
            });
            if (!response.ok) {
    const errorData = await response.json();

    console.error("NewsAPI Authentication Details:", {
        status: response.status,
        code: errorData.code,
        message: errorData.message
    });

    throw new Error(
        `NewsAPI HTTP ${response.status}: ${errorData.message}`
    );
}
            const data = await response.json();

            if (data.status !== "ok") {
                throw new Error(
                    data.message || "NewsAPI request failed"
                );
            }

            for (const item of data.articles || []) {

                const description = cleanText(
                    item.description || item.title
                );

                // NewsAPI content may be truncated
                const fullContent = cleanText(
                    item.content || item.description || item.title
                );

                const result = await saveNews({

                    title: item.title,

                    sourceUrl: item.url,

                    sourceName: item.source?.name || "NewsAPI",

                    description,

                    content: fullContent,

                    image: item.urlToImage || "",

                    category:
                        category.charAt(0).toUpperCase() +
                        category.slice(1),

                    publishedAt: item.publishedAt,

                });

                if (result) {
                    saved++;
                }
            }

        } catch (error) {
            console.error(
                `NewsAPI ${category} Error:`,
                error.message
            );
        }
    }

    console.log(`NewsAPI: ${saved} new articles saved.`);
}


// Fetch All News
async function fetchAllNews() {

    console.log("Starting automatic news fetching...");

    const rssResult = await fetchRSSNews();

    console.log("RSS New Articles:", rssResult.created);
    console.log("RSS Updated Articles:", rssResult.updated);

    await fetchNewsAPI();

    console.log("Automatic news fetching completed.");

    return rssResult;
}


module.exports = {
    fetchAllNews,
};