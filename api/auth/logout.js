// POST /api/auth/logout
const { route, send, endSession } = require("../_lib/core");
module.exports = route({
  POST: async (req, res) => send(res, 200, { signedOut: true }, { "Set-Cookie": await endSession(req) }),
});
