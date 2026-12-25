/* Spacecity 4096: puts the engine and this game's rules together. window.Sim in the page, and what the server and the tests load. */
(function (root) {
'use strict';
if (typeof module !== 'undefined') { require('./rules.js'); require('./old-saves.js'); require('./engine/sim.js'); }
root.Sim = root.Engine.sim(root.Rules);
if (typeof module !== 'undefined') module.exports = root.Sim;
})(typeof window !== 'undefined' ? window : globalThis);
