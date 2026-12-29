function isAuthenticated(req, res, next) {

    if (req.tabSession && req.tabSession.userId) {
        return next();
    }

    return res.redirect(
        "/auth/login?__tab=" +
        encodeURIComponent(req.tabToken || "")
    );
}

module.exports = isAuthenticated;