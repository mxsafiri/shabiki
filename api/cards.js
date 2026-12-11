// GET /api/cards → the signed-in fan's binder and whether today's free pack is still there
const { route, send, requireUser } = require("./_lib/core");
const { cardsFor, freeAvailable } = require("./_lib/cards");
module.exports = route({
  GET: async (req, res) => {
    const user = await requireUser(req);
    const [cards, free] = await Promise.all([cardsFor(user.id), freeAvailable(user.id)]);
    send(res, 200, { cards, freeAvailable: free });
  },
});
