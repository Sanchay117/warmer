/// Valleys, each one held by the next.
///
/// At the end of Warmer a player closes their hands around a small light. That light is a valley, the one the
/// player before them kept warm, and this module makes it true: closing your hands makes a valley of your own,
/// and gives it the one you were holding. Nobody is holding yours yet. The next player will.
///
/// What the contract makes sure of, whoever is asking:
/// - Every valley owns exactly the one before it, all the way down to the first. Nobody can skip one, choose
///   one, or hold two.
/// - Once a valley is held it stays held. Nothing here can take it out again, sell it, or change it.
/// - The moment a valley was kept warm comes from Sui's clock.
/// - Its lanterns are real ones: at least four of the eight, each lit once, in the order they were lit.
module warmer::valley;

use std::string::String;
use sui::clock;
use sui::derived_object;
use sui::display_registry::{Self, DisplayRegistry, DisplayCap};
use sui::dynamic_object_field as dof;
use sui::event;
use sui::table::{Self, Table};

/// The lanterns, in the order the game numbers them.
const LANTERNS: vector<vector<u8>> = vector[
    b"whale",
    b"lighthouse",
    b"ship",
    b"door",
    b"tree",
    b"snow yetis",
    b"carousel",
    b"waterfall",
];
/// This many have to burn before the sky opens.
const ENOUGH: u64 = 4;
/// Places are in whole metres. The middle of the valley is at 128, 128, so that they are never negative.
const MIDDLE: u8 = 128;
const FURTHEST: u64 = 129;

#[error]
const ENotTheKeeper: vector<u8> = b"Only the game's keeper can write valleys.";
#[error]
const ETooDark: vector<u8> = b"The sky opens after four lanterns.";
#[error]
const ENoSuchLantern: vector<u8> = b"There are eight lanterns, and each can be lit once.";
#[error]
const EOutsideTheValley: vector<u8> = b"Nobody can stand out there.";

/// The top of it all. There is one, and everybody shares it. It holds the newest valley until somebody else does.
public struct Sky has key {
    id: UID,
    /// Who may write valleys. The keeper pays every player's fee, so nobody needs a wallet to play.
    keeper: address,
    /// How many valleys there are. The newest has this number.
    count: u64,
    /// Which play made which valley, so that sending the same one twice makes one.
    tickets: Table<vector<u8>, u64>,
}

/// Where the newest valley waits.
public struct Newest() has copy, drop, store;

/// What one player kept warm.
public struct Valley has key, store {
    id: UID,
    number: u64,
    /// The lanterns that burn in it, in the order they were lit.
    lanterns: vector<String>,
    /// Where they stood when they closed their hands.
    x: u8,
    z: u8,
    /// When they closed them, in milliseconds, from Sui's clock.
    warm_since: u64,
    /// True for valleys made by the people who made the game, so they never pass for players.
    ours: bool,
    /// The valley in their hands. Only the first one has none.
    holds: Option<ID>,
    /// The valley whose hands it is in, and since when. Empty for the newest.
    held_by: Option<ID>,
    held_since: Option<u64>,
}

/// Held by whoever published the game. It can name a new keeper and add a valley that is marked as ours.
public struct Owner has key, store { id: UID }

public struct HandsClosed has copy, drop {
    number: u64,
    valley: ID,
    holds: Option<ID>,
    ours: bool,
    at: u64,
}

fun init(ctx: &mut TxContext) {
    transfer::share_object(Sky {
        id: object::new(ctx),
        keeper: ctx.sender(),
        count: 0,
        tickets: table::new(ctx),
    });
    transfer::transfer(Owner { id: object::new(ctx) }, ctx.sender());
}

/// A player closes their hands. `ticket` is picked at random by their browser, and `lanterns` are the numbers of
/// the ones they lit, in order. Returns the number of their valley.
public fun close_hands(
    sky: &mut Sky,
    ticket: vector<u8>,
    lanterns: vector<u8>,
    x: u8,
    z: u8,
    ctx: &TxContext,
): u64 {
    assert!(ctx.sender() == sky.keeper, ENotTheKeeper);
    sky.close(ticket, lanterns, x, z, false)
}

/// One of our own, so that the very first player has a valley to hold.
public fun close_our_hands(
    sky: &mut Sky,
    _: &Owner,
    ticket: vector<u8>,
    lanterns: vector<u8>,
    x: u8,
    z: u8,
): u64 {
    sky.close(ticket, lanterns, x, z, true)
}

public fun set_keeper(sky: &mut Sky, _: &Owner, keeper: address) {
    sky.keeper = keeper;
}

/// What a Sui explorer or a wallet shows for a valley. Works once. Whoever keeps the cap can change it later.
public fun introduce(
    registry: &mut DisplayRegistry,
    _: &Owner,
    picture: String,
    game: String,
    ctx: &mut TxContext,
): DisplayCap<Valley> {
    let (mut display, cap) = display_registry::new(registry, internal::permit<Valley>(), ctx);
    display.set(&cap, b"name".to_string(), b"Valley {number}".to_string());
    display.set(
        &cap,
        b"description".to_string(),
        b"A small valley, kept warm by somebody who played Warmer. The next player holds it, and it holds the one before.".to_string(),
    );
    display.set(&cap, b"image_url".to_string(), picture);
    display.set(&cap, b"link".to_string(), game);
    display.share();
    cap
}

fun close(
    sky: &mut Sky,
    ticket: vector<u8>,
    lanterns: vector<u8>,
    x: u8,
    z: u8,
    ours: bool,
): u64 {
    // Sent again, because an answer got lost on the way. It is already here.
    if (sky.tickets.contains(ticket)) return sky.tickets[ticket];

    let (dx, dz) = (x.diff(MIDDLE) as u64, z.diff(MIDDLE) as u64);
    assert!(dx * dx + dz * dz <= FURTHEST * FURTHEST, EOutsideTheValley);
    let now = clock::borrow().timestamp_ms();
    let number = sky.count + 1;
    let id = derived_object::claim(&mut sky.id, number);
    let me = id.to_inner();

    // The valley that was the newest until now moves into this one's hands, for good
    let holds = if (sky.count == 0) option::none()
    else {
        let mut below: Valley = dof::remove(&mut sky.id, Newest());
        below.held_by.fill(me);
        below.held_since.fill(now);
        let below_id = object::id(&below);
        transfer::public_transfer(below, me.to_address());
        option::some(below_id)
    };

    dof::add(&mut sky.id, Newest(), Valley {
        id,
        number,
        lanterns: names(lanterns),
        x,
        z,
        warm_since: now,
        ours,
        holds,
        held_by: option::none(),
        held_since: option::none(),
    });
    sky.tickets.add(ticket, number);
    sky.count = number;
    event::emit(HandsClosed { number, valley: me, holds, ours, at: now });
    number
}

/// From the numbers the game uses to names anyone can read.
fun names(lanterns: vector<u8>): vector<String> {
    assert!(lanterns.length() >= ENOUGH, ETooDark);
    let all = LANTERNS;
    let mut out = vector[];
    lanterns.do!(|n| {
        assert!((n as u64) < all.length(), ENoSuchLantern);
        let name = all[n as u64].to_string();
        assert!(!out.contains(&name), ENoSuchLantern);
        out.push_back(name);
    });
    out
}

// === Reading ===

/// How many valleys there are.
public fun count(sky: &Sky): u64 { sky.count }

public fun keeper(sky: &Sky): address { sky.keeper }

/// The one nobody is holding yet. There has to be at least one.
public fun newest(sky: &Sky): &Valley { dof::borrow(&sky.id, Newest()) }

/// Where any valley is, by its number. It can be worked out without asking Sui.
public fun address_of(sky: &Sky, number: u64): address {
    derived_object::derive_address(object::id(sky), number)
}

/// Which valley came from this ticket, if any.
public fun made_by(sky: &Sky, ticket: vector<u8>): Option<u64> {
    if (sky.tickets.contains(ticket)) option::some(sky.tickets[ticket]) else option::none()
}

public fun number(valley: &Valley): u64 { valley.number }

public fun lanterns(valley: &Valley): vector<String> { valley.lanterns }

public fun place(valley: &Valley): (u8, u8) { (valley.x, valley.z) }

public fun warm_since(valley: &Valley): u64 { valley.warm_since }

public fun ours(valley: &Valley): bool { valley.ours }

public fun holds(valley: &Valley): Option<ID> { valley.holds }

public fun held_by(valley: &Valley): Option<ID> { valley.held_by }

public fun held_since(valley: &Valley): Option<u64> { valley.held_since }

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) { init(ctx) }
