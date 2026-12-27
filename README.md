# Warmer

**Play it: https://warmer-lofi.vercel.app**

**Watch it: https://youtu.be/jUaQlADBGnI** (3:40, and it gives away the ending, so play first)

[![A small yeti stands in a frozen valley at night, before a snowflake as tall as a house](game/public/card.jpg)](https://warmer-lofi.vercel.app)

A five-minute mystery you play as Lofi the Yeti, in the browser. No wallet, no sign-up, no download.

Everything in the valley froze asleep. Ten lanterns can wake it, and two of them are hidden. Light one, and something wakes up. Light four, and you can find out what is wrong with the sky. Light all ten, and the valley changes for good.

Turn the sound on.

| | Computer | Phone |
|---|---|---|
| Walk | W A S D | Left thumb |
| Look around | Mouse | Right thumb |
| Everything else | Hold Space | Hold the round button |

There is no model, texture or sound file in this repository, only two pictures of the game: one for shared links, one for the Sui explorer. Lofi, the valley and the music are all made by its code, and drawn with Three.js.

Made for the [CLAY Hackathon III](https://hackathon.lofitheyeti.com/), Lofi the Yeti x Sui.

---

**Everything from here on gives away the ending.**

## What Sui does

The light in Lofi's hands is a valley: the one the player before you left behind, with the lanterns they lit still burning beside yours. When you close your hands at the end, your own valley is saved on Sui as an object: which lanterns you lit and in which order, the way you walked, where you stood, and when. It then owns the valley you were holding. So every valley is held by the one that came after it, all the way down to the first.

- **The thread of light** you follow down into his hands is the way the player before you walked, drawn from the steps kept on Sui.
- **"Look closer"** on the last screen lets you fall through all the valleys, one inside the other.
- **Light all ten lanterns** and summer comes to your valley. That is a second object. It belongs to your valley even if somebody else holds it by then.
- **Nobody needs a wallet.** The server signs for every player and pays the fee, about 0.008 test SUI a game.

**Why Sui:** there, an object can own an object. "Whoever plays next holds yours" isn't a line in a database, it is who the owner is. Anyone can follow it from the newest valley to the first without asking us.

### See for yourself

| On Sui's testnet | |
|---|---|
| The contract, [`valley.move`](contract/sources/valley.move) | [0xe2e97914...f77becc0](https://suiscan.xyz/testnet/object/0xe2e9791458a0d87e18ba3bd0d4682c7184e2a29d80f1f8733e487d26f77becc0) |
| Published on 25 Dec 2026 | [6RhxMaHR...8gCqZh75](https://suiscan.xyz/testnet/tx/6RhxMaHRastNktWEgYn1FU2i6VRx3zK7cVHw8gCqZh75) |
| The sky: the one object everybody shares. It holds the newest valley. | [0xbaadffa1...2aba075b](https://suiscan.xyz/testnet/object/0xbaadffa1a0000361e5627aa2d5740dc3b2e17be759570409ae57d6852aba075b) |
| Valley 1. It is ours, and it says so. | [0x22688a7a...5a215e19](https://suiscan.xyz/testnet/object/0x22688a7ad26283b2ad8c379d232d0d1a200cea8b149a74011a288bf05a215e19) |
| Valleys 2, 3 and 4, from the first games on the live site. We played there too. | [0xb8cf4071...b3b3eb2c](https://suiscan.xyz/testnet/object/0xb8cf407183ee6d96be501a3e5d614cfc4544e20c483b99de891d0e69b3b3eb2c)<br>[0xc7144a3b...7f0f08f3](https://suiscan.xyz/testnet/object/0xc7144a3b96ca64926138e6b7bc517f932f403a4bc559ee0ed6e38ab37f0f08f3)<br>[0x91b194bb...4c8f2683](https://suiscan.xyz/testnet/object/0x91b194bb78333af72a9dc0eb63ca7d9f5e3480ce1e0ef8131e6afee54c8f2683) |

Open valley 1, 2 or 3 and look at its owner: it is the address of the next one.

The same address also published [a second copy](https://suiscan.xyz/testnet/object/0xf72ffb7a96a9ffc0892d553be444edcd32d67e083c37aecc99e2c10f2ceda6c8), which we test with. The valleys in that one come from test runs, and the game never shows them.

## Limits

- **Only our server can add valleys.** It could refuse one, be down, or add one nobody played. It can't change a valley that is there, take one out of the hands that hold it, or set the time.
- **The contract checks that a valley is possible, not that somebody played it:** at least four of the ten lanterns, each lit once, and a path that stays inside the valley.
- **We can still change the contract.** The key that published it can upgrade it, name another server key, and add valleys marked as ours.
- **Players own nothing themselves.** They get no wallet, no key and no token, and a valley carries no name. The only link between you and yours is kept in your browser. Clear it, and that link is gone.
- **It runs on Sui's test network,** which can be wiped.
- **When Sui is slow, or the fee wallet is empty,** the game plays on with your own valley in his hands. It says that yours couldn't be kept and sends it again the next time you open the game. It never makes a player up.

## Run it

You need Node 24 and pnpm.

```bash
cd game
pnpm install
pnpm bake   # makes the models, once
pnpm dev    # http://127.0.0.1:5199
```

Like this it reads the valleys on testnet, but it can't save yours: that takes the server's key. To play with everything on your own computer, install Sui's tool (`brew install sui`) and run `pnpm sky` in a second terminal. It starts a private network with the contract, our first valley and eight made-up ones, writes about a gigabyte an hour, and deletes it all when it stops.

Tests: `pnpm test` in `game/` (11 of them need `pnpm sky`, and are skipped without it), and `sui move test --path contract --build-env testnet` for the contract. `node test/play.mjs`, with `pnpm dev` running, plays the whole game in a real Chrome and says how smooth it was. In the real sky it leaves no valley behind.

| Where | What |
|---|---|
| `contract/` | The contract and its 29 tests |
| `game/src/hands/` | The game: one file for each thing in the valley, the sky, the camera and the ending |
| `game/src/hands/valleys.js` | The page's side of the valleys. It never talks to Sui itself. |
| `game/server/valley.js`, `game/api/valley.js` | The one small server piece that holds the key and pays the fee |
| `game/tools/` | Makes the models, publishes the contract, runs the private network |

The code is under the [MIT licence](LICENSE). The step that makes the finished picture as large as the screen reads edges the way AMD's FidelityFX Super Resolution 1 does, also under the MIT licence; its notice is at the top of `game/src/fine.js`. Lofi the Yeti isn't ours: he belongs to the Lofi project, which runs this hackathon.
