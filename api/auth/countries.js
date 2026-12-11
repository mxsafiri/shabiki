// GET /api/auth/countries → countries fans can sign up from, and how codes can be sent right now
const { route, send } = require("../_lib/core");
const { countries } = require("../_lib/phone");
const { availableChannels } = require("../_lib/otp");
module.exports = route({
  GET: async (req, res) => send(res, 200, { countries: countries(), channels: availableChannels() }, { "Cache-Control": "public, max-age=300" }),
});
