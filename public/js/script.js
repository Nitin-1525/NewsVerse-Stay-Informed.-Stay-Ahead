document.addEventListener("DOMContentLoaded", () => {

    // ===============================
    // DARK MODE
    // ===============================

    const themeToggle = document.getElementById("themeToggle");
    const themeIcon = themeToggle?.querySelector("i");

    // Apply saved theme
    const savedTheme = localStorage.getItem("newsverse-theme");

    if (savedTheme === "dark") {
        document.body.classList.add("dark-mode");
    }

    // Update theme icon
    function updateThemeIcon() {
        if (!themeIcon) return;

        if (document.body.classList.contains("dark-mode")) {
            themeIcon.classList.remove("fa-moon");
            themeIcon.classList.add("fa-sun");
        } else {
            themeIcon.classList.remove("fa-sun");
            themeIcon.classList.add("fa-moon");
        }
    }

    updateThemeIcon();

    // Toggle dark mode
    if (themeToggle) {
        themeToggle.addEventListener("click", () => {

            document.body.classList.toggle("dark-mode");

            const isDark = document.body.classList.contains("dark-mode");

            localStorage.setItem(
                "newsverse-theme",
                isDark ? "dark" : "light"
            );

            updateThemeIcon();
        });
    }

});


// ===============================
// NEWSVERSE NOTIFICATIONS
// ===============================

function showNotification(type, message) {
    const Toast = Swal.mixin({
        toast: true,
        position: "top-end",
        showConfirmButton: false,
        timer: 3500,
        timerProgressBar: true,
        didOpen: (toast) => {
            toast.addEventListener("mouseenter", Swal.stopTimer);
            toast.addEventListener("mouseleave", Swal.resumeTimer);
        }
    });

    Toast.fire({
        icon: type === "error" ? "error" :
              type === "warning" ? "warning" : "success",
        title: message
    });
}


// ========================================
// NEWSVERSE - DYNAMIC NEWS DISPLAY
// ========================================
// ========================================
// NEWSVERSE - DYNAMIC NEWS DISPLAY
// ========================================

document.addEventListener("DOMContentLoaded", () => {

    const refreshNewsBtn = document.getElementById("refreshNewsBtn");
    const latestNewsCards = document.getElementById("latestNewsCards");

    if (!refreshNewsBtn || !latestNewsCards) return;

    function escapeHTML(value = "") {
        return String(value).replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    function formatDate(date) {
        if (!date) return "";

        return new Date(date).toLocaleDateString("en-IN");
    }

    function createNewsCard(news) {

        const image = escapeHTML(
            news.image || "https://placehold.co/400x300?text=NewsVerse"
        );

        const title = escapeHTML(news.title);
        const description = escapeHTML(news.description);
        const category = escapeHTML(news.category);
        const author = escapeHTML(news.author || "NewsVerse Editorial");

        const newsUrl = "/news/" + encodeURIComponent(news.slug);

        const bookmarkButton =
            latestNewsCards.dataset.userLoggedIn === "true"
                ? `
                    <form action="/bookmarks/${encodeURIComponent(news._id)}"
                          method="POST"
                          class="bookmark-form">

                        <button type="submit" class="bookmark-btn">
                            <i class="fa-regular fa-bookmark"></i>
                            Save Bookmark
                        </button>

                    </form>
                `
                : "";

        return `
            <article class="latest-card">

                <a href="${newsUrl}">
                    <img src="${image}"
                         alt="${title}"
                         loading="lazy">
                </a>

                <div class="latest-content">

                    <span class="small-category">
                        ${category}
                    </span>

                    <h3>
                        <a href="${newsUrl}" class="latest-title-link">
                            ${title}
                        </a>
                    </h3>

                    <p>${description}</p>

                    <span class="latest-meta">
                        ${author} · ${formatDate(news.publishedAt)}
                    </span>

                    <a href="${newsUrl}" class="card-link latest-read-more">
                        Read More
                        <i class="fa-solid fa-arrow-right"></i>
                    </a>

                    ${bookmarkButton}

                </div>

            </article>
        `;
    }

   refreshNewsBtn.addEventListener("click", async () => {
    try {
        refreshNewsBtn.disabled = true;
        refreshNewsBtn.innerHTML =
            '<i class="fa-solid fa-spinner fa-spin"></i> Refreshing...';

        const response = await fetch("/api/news/refresh", {
            method: "POST"
        });

        if (!response.ok) {
            throw new Error("Failed to refresh news");
        }

        const result = await response.json();

        if (!result.success) {
            throw new Error("Unable to refresh news");
        }

        showNotification("success", "News refreshed successfully!");

        // Reload homepage to update news and pagination
        setTimeout(() => {
            window.location.reload();
        }, 800);

    } catch (error) {
        console.error("Refresh Error:", error);
        showNotification("error", "Unable to refresh news. Please try again.");

        refreshNewsBtn.disabled = false;
        refreshNewsBtn.innerHTML =
            '<i class="fa-solid fa-rotate"></i> Refresh News';
    }
});

});


document.addEventListener("DOMContentLoaded", () => {
    const languageRadios = document.querySelectorAll(
        'input[name="language"]'
    );

    const mainContent = document.querySelector("main");

    if (!mainContent || languageRadios.length === 0) return;

    // Homepage ke original text save karo
    const walker = document.createTreeWalker(
        mainContent,
        NodeFilter.SHOW_TEXT
    );

    const textNodes = [];

    while (walker.nextNode()) {
        const node = walker.currentNode;

        if (node.textContent.trim()) {
            textNodes.push({
                node: node,
                original: node.textContent
            });
        }
    }

    languageRadios.forEach(radio => {
        radio.addEventListener("change", async () => {
            if (!radio.checked) return;

            // English select karne par original text restore karo
            if (radio.value === "en") {
                textNodes.forEach(item => {
                    item.node.textContent = item.original;
                });
                return;
            }

            try {
                const texts = textNodes.map(item => item.original);

                const response = await fetch("/api/translate-homepage", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        texts: texts,
                        language: "Hindi"
                    })
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.error || "Translation failed");
                }

                data.translations.forEach((translation, index) => {
                    textNodes[index].node.textContent = translation;
                });

            } catch (error) {
                console.error("Translation Error:", error);
                alert("Translation nahi ho paayi. Please try again.");
            }
        });
    });
});


// ========================================
// NEWSVERSE - PASSWORD SHOW / HIDE
// ========================================

document.addEventListener("DOMContentLoaded", () => {

    function addPasswordToggle(input) {

        if (
            input.dataset.eyeAdded ||
            input.type !== "password"
        ) {
            return;
        }

        input.dataset.eyeAdded = "true";

        // Create wrapper
        const wrapper = document.createElement("div");
        wrapper.className = "password-toggle-wrapper";

        input.parentNode.insertBefore(wrapper, input);
        wrapper.appendChild(input);

        // Create eye button
        const button = document.createElement("button");

        button.type = "button";
        button.className = "password-eye-btn";
        button.innerHTML = "&#128065;";

        button.setAttribute("aria-label", "Show password");
        button.setAttribute("title", "Show password");

        wrapper.appendChild(button);

        // Toggle password visibility
        button.addEventListener("click", () => {

            const isHidden = input.type === "password";

            input.type = isHidden ? "text" : "password";

            button.innerHTML = isHidden
                ? "&#128064;"
                : "&#128065;";

            button.setAttribute(
                "aria-label",
                isHidden ? "Hide password" : "Show password"
            );

            button.setAttribute(
                "title",
                isHidden ? "Hide password" : "Show password"
            );

        });
    }

    // Add eye to all existing password fields
    document.querySelectorAll('input[type="password"]')
        .forEach(addPasswordToggle);

    // Support dynamically added password fields
    const observer = new MutationObserver(() => {

        document.querySelectorAll('input[type="password"]')
            .forEach(addPasswordToggle);

    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    // Add styling
    const style = document.createElement("style");

    style.textContent = `
        .password-toggle-wrapper {
            position: relative;
            width: 100%;
            display: block;
        }

        .password-toggle-wrapper input {
            width: 100%;
            box-sizing: border-box;
            padding-right: 45px !important;
        }

        .password-eye-btn {
            position: absolute;
            right: 12px;
            top: 50%;
            transform: translateY(-50%);
            border: none;
            background: transparent;
            cursor: pointer;
            font-size: 19px
            padding: 4px;
            z-index: 5;
        }

        .password-eye-btn:hover {
            opacity: 0.7;
        }
    `;

    document.head.appendChild(style);

});