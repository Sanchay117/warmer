// Runs before the game does and makes it a true first visit: a random number in every shader, so that nothing the graphics driver has kept from earlier visits can match. For play.mjs --new, and webkit.swift takes it as its last word.
(() => { const P = WebGL2RenderingContext.prototype, src = P.shaderSource, salt = (1e6 + Math.random() * 1e6).toFixed(3), kind = new WeakMap(), make = P.createShader;
P.createShader = function (t) { const s = make.call(this, t); if (s) kind.set(s, t); return s; };
P.shaderSource = function (s, code) { const frag = kind.get(s) === 0x8B30, end = code.lastIndexOf('}'); window.SALTED = (window.SALTED || 0) + 1; return src.call(this, s, code.slice(0, end) + (frag ? ` gl_FragColor.r += gl_FragCoord.x < -${salt} ? 1.0 : 0.0; }` : ` gl_Position.x += gl_Position.y > ${salt} * 1e9 ? 1.0 : 0.0; }`)); };
})();
