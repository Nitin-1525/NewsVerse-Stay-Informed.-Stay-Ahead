const Admin = require("../models/Admin");

async function isOwner(req, res, next) {
    try {
        if (!req.tabSession || !req.tabSession.adminId) {
            return res.redirect(
                "/admin/login?__tab=" +
                encodeURIComponent(req.tabToken || "")
            );
        }

        const admin = await Admin.findById(
            req.tabSession.adminId._id
        ).select("username role");

        if (!admin) {
            await req.tabSession.deleteOne();

            return res.redirect(
                "/admin/login?__tab=" +
                encodeURIComponent(req.tabToken || "")
            );
        }

        if (admin.role !== "owner") {
            return res.status(403).send(
                "Access Denied: Owner Only"
            );
        }

        next();

    } catch (error) {
        next(error);
    }
}

module.exports = isOwner;