const Admin = require("../models/Admin");

async function isOwner(req, res, next) {
    try {
        if (!req.session || !req.session.adminId) {
            return res.redirect("/admin/login");
        }

        const admin = await Admin.findById(req.session.adminId)
            .select("username role");

        console.log("ADMIN ID:", req.session.adminId);
        console.log("ADMIN DATA:", admin);

        if (!admin) {
            return res.status(401).send("Admin account not found");
        }

        if (admin.role !== "owner") {
            return res.status(403).send("Access Denied: Owner Only");
        }

        next();

    } catch (error) {
        next(error);
    }
}

module.exports = isOwner;
