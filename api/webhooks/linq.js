// Explicit Vercel route for Linq POST events.
const { createApp } = require('../../server');

const { server } = createApp();

module.exports = (req, res) => server.emit('request', req, res);
