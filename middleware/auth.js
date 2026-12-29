const Admin = require("../models/Admin");

async function isAdmin(req, res, next) {
try {
if (!req.session || !req.session.adminId) {
return res.redirect("/admin/login");
}


const admin = await Admin.findById(req.session.adminId).select("_id");

if (!admin) {
  return req.session.destroy((error) => {
    if (error) return next(error);

    res.clearCookie("connect.sid");
    return res.redirect("/admin/login");
  });
}

next();


} catch (error) {
next(error);
}
}

module.exports = isAdmin;
