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
/// - Its lanterns are real ones: at least four of the ten, each lit once, in the order they were lit.
/// - Summer comes to a valley only when all ten burn there. It belongs to that valley, and nothing can take it away.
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
    b"town",
    b"telephone",
];
/// All of them, one bit each.
const ALL: u16 = 0x3FF;
/// This many have to burn before the sky opens.
const ENOUGH: u64 = 4;
/// Places are in whole metres. The middle of the valley is at 128, 128, so that they are never negative.
const MIDDLE: u8 = 128;
const FURTHEST: u64 = 129;
/// The most steps a path can have. A longer walk is kept with fewer corners.
const STEPS: u64 = 120;

#[error]
const ENotTheKeeper: vector<u8> = b"Only the game's keeper can write valleys.";
#[error]
const ETooDark: vector<u8> = b"The sky opens after four lanterns.";
#[error]
const ENoSuchLantern: vector<u8> = b"There are ten lanterns, and each can be lit once.";
#[error]
const EOutsideTheValley: vector<u8> = b"Nobody can stand out there.";
#[error]
const ENoSuchPath: vector<u8> = b"Nobody can walk like that.";
#[error]
const ENoSuchValley: vector<u8> = b"No valley came from this ticket.";
#[error]
const EStillWinter: vector<u8> = b"Summer comes when all ten lanterns burn.";

/// The top of it all. There is one, and everybody shares it. It holds the newest valley until somebody else does.
public struct Sky has key {
    id: UID,
    /// Who may write valleys. The keeper pays every player's fee, so nobody needs a wallet to play.
    keeper: address,
    /// How many valleys there are. The newest has this number.
    count: u64,
    /// What came of which play, so that sending the same one twice makes one valley.
    tickets: Table<vector<u8>, Play>,
}

/// The number of the valley a play made, and which lanterns burn there so far, one bit each.
public struct Play has copy, drop, store { number: u64, lit: u16 }

/// Where the newest valley waits.
public struct Newest() has copy, drop, store;

/// What one player kept warm.
public struct Valley has key, store {
    id: UID,
    number: u64,
    /// The lanterns that burned in it when they closed their hands, in the order they were lit.
    lanterns: vector<String>,
    /// Where they stood just then.
    x: u8,
    z: u8,
    /// The way they had walked, from the start to there. Two bytes a step: x, then z.
    path: vector<u8>,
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

/// What a valley is given when all ten lanterns burn there, even if somebody holds it by then.
public struct Summer has key {
    id: UID,
    /// The number of the valley it came to.
    valley: u64,
    /// The lanterns that were lit after the hands had closed, in order. Empty if all ten burned before.
    lanterns: vector<String>,
    since: u64,
}

/// Where the summer of a valley is, by the valley's number.
public struct SummerOf(u64) has copy, drop, store;

/// Held by whoever published the game. It can name a new keeper and add a valley that is marked as ours.
public struct Owner has key, store { id: UID }

public struct HandsClosed has copy, drop {
    number: u64,
    valley: ID,
    holds: Option<ID>,
    ours: bool,
    at: u64,
}

public struct SummerCame has copy, drop { valley: u64, at: u64 }

fun init(ctx: &mut TxContext) {
    transfer::share_object(Sky {
        id: object::new(ctx),
        keeper: ctx.sender(),
        count: 0,
        tickets: table::new(ctx),
    });
    transfer::transfer(Owner { id: object::new(ctx) }, ctx.sender());
}

/// A player closes their hands. `ticket` is picked at random by their browser, `lanterns` are the numbers of the
/// ones they lit, in order, and `path` is the way they walked. Returns the number of their valley.
public fun close_hands(
    sky: &mut Sky,
    ticket: vector<u8>,
    lanterns: vector<u8>,
    x: u8,
    z: u8,
    path: vector<u8>,
    ctx: &TxContext,
): u64 {
    assert!(ctx.sender() == sky.keeper, ENotTheKeeper);
    sky.close(ticket, lanterns, x, z, path, false)
}

/// The same player walks on, and lights the lanterns that were still dark. With the last of the ten, summer comes to
/// their valley, whoever holds it by then. `lanterns` are the ones lit since their hands closed, in order.
public fun bring_summer(
    sky: &mut Sky,
    ticket: vector<u8>,
    lanterns: vector<u8>,
    ctx: &TxContext,
) {
    assert!(ctx.sender() == sky.keeper, ENotTheKeeper);
    assert!(sky.tickets.contains(ticket), ENoSuchValley);
    let Play { number, lit } = sky.tickets[ticket];
    // Sent again, because an answer got lost on the way. Summer is already there.
    if (lit == ALL) return;

    let (names, lit) = light(lanterns, lit);
    assert!(lit == ALL, EStillWinter);
    sky.tickets.borrow_mut(ticket).lit = lit;
    sky.summer(number, names, clock::borrow().timestamp_ms());
}

/// One of our own, so that the very first player has a valley to hold.
public fun close_our_hands(
    sky: &mut Sky,
    _: &Owner,
    ticket: vector<u8>,
    lanterns: vector<u8>,
    x: u8,
    z: u8,
    path: vector<u8>,
): u64 {
    sky.close(ticket, lanterns, x, z, path, true)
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
    path: vector<u8>,
    ours: bool,
): u64 {
    // Sent again, because an answer got lost on the way. It is already here.
    if (sky.tickets.contains(ticket)) return sky.tickets[ticket].number;

    assert!(inside(x, z), EOutsideTheValley);
    let steps = path.length() / 2;
    assert!(path.length() == 2 * steps && steps <= STEPS, ENoSuchPath);
    steps.do!(|k| assert!(inside(path[2 * k], path[2 * k + 1]), EOutsideTheValley));
    assert!(lanterns.length() >= ENOUGH, ETooDark);
    let (lanterns, lit) = light(lanterns, 0);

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
        lanterns,
        x,
        z,
        path,
        warm_since: now,
        ours,
        holds,
        held_by: option::none(),
        held_since: option::none(),
    });
    sky.tickets.add(ticket, Play { number, lit });
    sky.count = number;
    event::emit(HandsClosed { number, valley: me, holds, ours, at: now });
    if (lit == ALL) sky.summer(number, vector[], now);
    number
}

/// Give a valley its summer. The key can be used once, so there is never a second one.
fun summer(sky: &mut Sky, valley: u64, lanterns: vector<String>, since: u64) {
    let id = derived_object::claim(&mut sky.id, SummerOf(valley));
    transfer::transfer(Summer { id, valley, lanterns, since }, sky.address_of(valley));
    event::emit(SummerCame { valley, at: since });
}

/// From the numbers the game uses to names anyone can read. `lit` has the ones that burn already, one bit each,
/// and comes back with the new ones added.
fun light(lanterns: vector<u8>, mut lit: u16): (vector<String>, u16) {
    let all = LANTERNS;
    let names = lanterns.map!(|n| {
        assert!((n as u64) < all.length(), ENoSuchLantern);
        let bit = 1u16 << n;
        assert!(lit & bit == 0, ENoSuchLantern);
        lit = lit | bit;
        all[n as u64].to_string()
    });
    (names, lit)
}

fun inside(x: u8, z: u8): bool {
    let (dx, dz) = (x.diff(MIDDLE) as u64, z.diff(MIDDLE) as u64);
    dx * dx + dz * dz <= FURTHEST * FURTHEST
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
    if (sky.tickets.contains(ticket)) option::some(sky.tickets[ticket].number) else option::none()
}

/// Do all ten lanterns burn in valley `number`?
public fun is_summer(sky: &Sky, number: u64): bool {
    derived_object::exists(&sky.id, SummerOf(number))
}

public fun number(valley: &Valley): u64 { valley.number }

public fun lanterns(valley: &Valley): vector<String> { valley.lanterns }

public fun place(valley: &Valley): (u8, u8) { (valley.x, valley.z) }

public fun path(valley: &Valley): vector<u8> { valley.path }

public fun warm_since(valley: &Valley): u64 { valley.warm_since }

public fun ours(valley: &Valley): bool { valley.ours }

public fun holds(valley: &Valley): Option<ID> { valley.holds }

public fun held_by(valley: &Valley): Option<ID> { valley.held_by }

public fun held_since(valley: &Valley): Option<u64> { valley.held_since }

/// The number of the valley a summer came to.
public fun valley(summer: &Summer): u64 { summer.valley }

/// The lanterns that were lit after the hands had closed.
public fun late_lanterns(summer: &Summer): vector<String> { summer.lanterns }

public fun since(summer: &Summer): u64 { summer.since }

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) { init(ctx) }
