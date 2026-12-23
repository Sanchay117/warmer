/// Everyone who turned around, and who is still sitting in the snow.
///
/// At the end of Warmer a player can walk on, or sit down and shelter a fire for someone they will never
/// meet. This module keeps what they leave behind: the footprints of their walk back, a few words, and the
/// moment they sat down. The next player wakes by the fire of whoever has waited longest, and follows
/// their footprints.
///
/// What the contract makes sure of, whoever is asking:
/// - The moment someone sat down comes from Sui's clock, so nobody can fake how long they waited.
/// - Whoever has waited longest is found first. Nobody can jump the line.
/// - If two players reach the same person, the first to stay finds them. The second starts waiting too.
/// - A walk is a real walk: it starts by the third fire, ends by the first, and no footprint is further
///   from the last one than a yeti can step.
/// - Nothing here can change a walk's footprints, words or time once it is written.
module warmer::valley;

use std::string::String;
use sui::clock;
use sui::derived_object;
use sui::event;
use sui::object_table::{Self, ObjectTable};

/// The only words anyone can leave, so nobody can write something cruel to a stranger.
const WORDS: vector<vector<u8>> = vector[
    b"I kept it lit for you.",
    b"Rest first. Then walk.",
    b"Someone did this for me.",
    b"It is green over there. Go.",
    b"You were never far.",
];

// A footprint is six bytes: where it is (x, then z, two bytes each, low byte first), which way it points,
// and which foot it was with how long it took. Positions are in centimetres. The first fire is at 32768,
// 32768 and not at zero, so that they are never negative.
const PRINT: u64 = 6;
const MOST_PRINTS: u64 = 400;
const FIRST_FIRE_X: u64 = 32_768;
const FIRST_FIRE_Z: u64 = 32_768;
const THIRD_FIRE_X: u64 = 33_118; // 3.5 m from the first fire one way
const THIRD_FIRE_Z: u64 = 20_568; // and 122 m the other
const BY_THE_THIRD: u64 = 1_000;
const BY_THE_FIRST: u64 = 600;
const LONGEST_STEP: u64 = 250;

#[error]
const ENotTheKeeper: vector<u8> = b"Only the game's keeper can write walks.";
#[error]
const ENoSuchWords: vector<u8> = b"Those words are not on the list.";
#[error]
const ENotFootprints: vector<u8> = b"Each footprint is six bytes, and a walk has at most 400.";
#[error]
const ETooFarToStep: vector<u8> = b"A walk starts by the third fire, and nobody steps further than 2.5 metres.";
#[error]
const ENotBackYet: vector<u8> = b"The walk has to end by the first fire.";

/// There is one valley, and everybody shares it.
public struct Valley has key {
    id: UID,
    /// Who may write walks. The keeper pays every player's fee, so nobody needs a wallet to play.
    keeper: address,
    /// The number of whoever has waited longest. Everyone before them has been found.
    first: u64,
    /// Every walk, by number, in the order they sat down.
    walks: ObjectTable<u64, Walk>,
}

/// One person who turned around and stayed.
public struct Walk has key, store {
    id: UID,
    number: u64,
    footprints: vector<u8>,
    words: String,
    /// When they sat down, in milliseconds, from Sui's clock.
    sat_down: u64,
    /// True for walks made by the people who made the game, so they never pass for players.
    ours: bool,
    /// The one they came back for, if they were the first to reach them.
    found: Option<u64>,
    /// The one who came back for them, and when. Empty while they are still waiting.
    found_by: Option<u64>,
    found_at: Option<u64>,
}

/// Held by whoever published the game. It can name a new keeper and leave a walk marked as ours.
public struct Owner has key, store { id: UID }

public struct SatDown has copy, drop {
    number: u64,
    found: Option<u64>,
    ours: bool,
    at: u64,
}

fun init(ctx: &mut TxContext) {
    transfer::share_object(Valley {
        id: object::new(ctx),
        keeper: ctx.sender(),
        first: 0,
        walks: object_table::new(ctx),
    });
    transfer::transfer(Owner { id: object::new(ctx) }, ctx.sender());
}

/// A player stays. `reached` is whose footprints they followed, or none if they played without Sui.
/// `ticket` is picked at random by the player's browser. Each one works once, so sending the same walk
/// again after a bad connection can't leave two of them in the snow. Returns their number.
public fun stay(
    valley: &mut Valley,
    ticket: vector<u8>,
    reached: Option<u64>,
    footprints: vector<u8>,
    words: u8,
    ctx: &TxContext,
): u64 {
    assert!(ctx.sender() == valley.keeper, ENotTheKeeper);
    valley.sit_down(ticket, reached, footprints, words, false)
}

/// One of our own walks, so that the very first player has footprints to follow.
public fun stay_first(
    valley: &mut Valley,
    _: &Owner,
    ticket: vector<u8>,
    footprints: vector<u8>,
    words: u8,
): u64 {
    valley.sit_down(ticket, option::none(), footprints, words, true)
}

public fun set_keeper(valley: &mut Valley, _: &Owner, keeper: address) {
    valley.keeper = keeper;
}

fun sit_down(
    valley: &mut Valley,
    ticket: vector<u8>,
    reached: Option<u64>,
    footprints: vector<u8>,
    words: u8,
    ours: bool,
): u64 {
    let lines = WORDS;
    assert!((words as u64) < lines.length(), ENoSuchWords);
    check(&footprints);
    let number = valley.walks.length();
    let now = clock::borrow().timestamp_ms();

    // Only whoever has waited longest can be found, and only once
    let found = reached.filter!(|n| *n == valley.first && *n < number);
    found.do_ref!(|n| {
        let them = &mut valley.walks[*n];
        them.found_by.fill(number);
        them.found_at.fill(now);
        valley.first = *n + 1;
    });

    let id = derived_object::claim(&mut valley.id, ticket);
    valley.walks.add(number, Walk {
        id,
        number,
        footprints,
        words: lines[words as u64].to_string(),
        sat_down: now,
        ours,
        found,
        found_by: option::none(),
        found_at: option::none(),
    });
    event::emit(SatDown { number, found, ours, at: now });
    number
}

/// Follow the footprints from the third fire down to the first.
fun check(footprints: &vector<u8>) {
    let bytes = footprints.length();
    assert!(bytes % PRINT == 0 && bytes <= MOST_PRINTS * PRINT, ENotFootprints);
    let (mut x, mut z, mut reach) = (THIRD_FIRE_X, THIRD_FIRE_Z, BY_THE_THIRD);
    let mut i = 0;
    while (i < bytes) {
        let next_x = (footprints[i] as u64) + (footprints[i + 1] as u64) * 256;
        let next_z = (footprints[i + 2] as u64) + (footprints[i + 3] as u64) * 256;
        assert!(within(x, z, next_x, next_z, reach), ETooFarToStep);
        (x, z, reach) = (next_x, next_z, LONGEST_STEP);
        i = i + PRINT;
    };
    assert!(within(x, z, FIRST_FIRE_X, FIRST_FIRE_Z, BY_THE_FIRST), ENotBackYet);
}

fun within(ax: u64, az: u64, bx: u64, bz: u64, reach: u64): bool {
    let (dx, dz) = (ax.diff(bx), az.diff(bz));
    dx * dx + dz * dz <= reach * reach
}

// === Reading ===

/// How many people have ever sat down.
public fun total(valley: &Valley): u64 { valley.walks.length() }

/// The number of whoever has waited longest. The same as `total` if nobody is waiting.
public fun first(valley: &Valley): u64 { valley.first }

public fun keeper(valley: &Valley): address { valley.keeper }

public fun walk(valley: &Valley, number: u64): &Walk { &valley.walks[number] }

public fun footprints(walk: &Walk): vector<u8> { walk.footprints }

public fun words(walk: &Walk): String { walk.words }

public fun sat_down(walk: &Walk): u64 { walk.sat_down }

public fun ours(walk: &Walk): bool { walk.ours }

public fun found(walk: &Walk): Option<u64> { walk.found }

public fun found_by(walk: &Walk): Option<u64> { walk.found_by }

/// How long they waited, in milliseconds: until they were found, or until now if nobody has come yet.
public fun waited(walk: &Walk): u64 {
    walk.found_at.get_with_default(clock::borrow().timestamp_ms()) - walk.sat_down
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) { init(ctx) }
