#[test_only]
module warmer::valley_tests;

use sui::derived_object;
use sui::test_scenario::{Self as ts, Scenario};
use warmer::valley::{Self, Valley, Owner};

const KEEPER: address = @0xCAFE;
const STRANGER: address = @0xBAD;
const HOUR: u64 = 3_600_000;

/// A straight walk from the third fire to the first, one footprint every `step` centimetres.
fun walk_of(from_z: u64, to_z: u64, step: u64): vector<u8> {
    let (mut out, mut z) = (vector[], from_z);
    while (z <= to_z) {
        out.append(vector[94, 129, (z % 256) as u8, (z / 256) as u8, 0, 10]); // x is 33118
        z = z + step;
    };
    out
}

fun good_walk(): vector<u8> { walk_of(20_600, 32_400, 80) }

fun start(): Scenario {
    let mut s = ts::begin(KEEPER);
    valley::init_for_testing(s.ctx());
    s
}

/// The next transaction, exactly `hours` after the last one.
fun later(s: &mut Scenario, who: address, hours: u64) {
    let price = s.ctx().reference_gas_price();
    let tx = ts::ctx_builder_from_sender(who).set_reference_gas_price(price);
    s.next_with_context(tx.increment_clock_timestamp(hours * HOUR + 1));
}

/// Our own first walk.
fun ours(s: &mut Scenario) {
    later(s, KEEPER, 0);
    let owner: Owner = s.take_from_sender();
    s.with_shared!<Valley>(|v, _| assert!(v.stay_first(&owner, b"ours", good_walk(), 0) == v.total() - 1));
    s.return_to_sender(owner);
}

/// A player stays, `hours` after whatever happened last.
fun stay(s: &mut Scenario, ticket: vector<u8>, reached: Option<u64>, hours: u64): u64 {
    later(s, KEEPER, hours);
    let mut v: Valley = s.take_shared();
    let n = v.stay(ticket, reached, good_walk(), 2, s.ctx());
    ts::return_shared(v);
    n
}

/// Look at the valley without changing it.
macro fun look($s: &mut Scenario, $check: |&Valley|) {
    let s = $s;
    s.next_tx(STRANGER);
    let v: Valley = s.take_shared();
    $check(&v);
    ts::return_shared(v);
}

#[test]
fun the_next_player_finds_whoever_waited_longest() {
    let mut s = start();
    ours(&mut s);
    assert!(stay(&mut s, b"a", option::some(0), 5) == 1);
    look!(&mut s, |v| {
        assert!(v.first() == 1 && v.total() == 2);
        assert!(v.walk(0).ours() && v.walk(0).found_by() == option::some(1));
        assert!(!v.walk(1).ours() && v.walk(1).found() == option::some(0) && v.walk(1).found_by().is_none());
        assert!(v.walk(1).words() == b"Someone did this for me.".to_string());
        assert!(v.walk(1).footprints() == good_walk());
    });

    // The first one's wait is over. The second one's goes on.
    later(&mut s, STRANGER, 2);
    look!(&mut s, |v| {
        assert!(v.walk(0).waited() / HOUR == 5);
        assert!(v.walk(1).waited() / HOUR == 2);
    });
    s.end();
}

#[test]
fun two_players_reach_the_same_person() {
    let mut s = start();
    ours(&mut s);
    // Both followed the same footprints. The first to stay finds them, and the second starts waiting too.
    stay(&mut s, b"a", option::some(0), 1);
    stay(&mut s, b"b", option::some(0), 1);
    look!(&mut s, |v| {
        assert!(v.walk(0).found_by() == option::some(1) && v.walk(0).waited() / HOUR == 1);
        assert!(v.walk(2).found().is_none() && v.walk(2).found_by().is_none());
        assert!(v.first() == 1);
    });

    // Then they are found in the order they sat down
    stay(&mut s, b"c", option::some(1), 1);
    look!(&mut s, |v| assert!(v.first() == 2 && v.walk(1).found_by() == option::some(3)));
    stay(&mut s, b"d", option::some(2), 1);
    look!(&mut s, |v| assert!(v.first() == 3 && v.walk(2).found_by() == option::some(4)));
    s.end();
}

#[test]
fun nobody_jumps_the_line() {
    let mut s = start();
    stay(&mut s, b"a", option::none(), 0);
    stay(&mut s, b"b", option::none(), 0);
    // Someone who sat down later, someone who isn't there, and the player themselves
    stay(&mut s, b"c", option::some(1), 0);
    stay(&mut s, b"d", option::some(99), 0);
    stay(&mut s, b"e", option::some(4), 0);
    look!(&mut s, |v| {
        assert!(v.first() == 0 && v.total() == 5);
        5u64.do!(|n| assert!(v.walk(n).found_by().is_none() && v.walk(n).found().is_none()));
    });
    s.end();
}

#[test]
fun the_very_first_player_cannot_find_themselves() {
    let mut s = start();
    stay(&mut s, b"a", option::some(0), 0);
    look!(&mut s, |v| assert!(v.first() == 0 && v.walk(0).found_by().is_none()));
    s.end();
}

#[test]
fun a_walk_can_be_looked_up_by_its_ticket() {
    let mut s = start();
    stay(&mut s, b"a", option::none(), 0);
    look!(&mut s, |v| {
        let id = object::id(v.walk(0));
        assert!(derived_object::derive_address(object::id(v), b"a") == id.to_address());
    });
    s.end();
}

#[test, expected_failure(abort_code = derived_object::EObjectAlreadyExists)]
fun the_same_ticket_works_once() {
    let mut s = start();
    stay(&mut s, b"a", option::none(), 0);
    stay(&mut s, b"a", option::none(), 0);
    abort
}

#[test, expected_failure(abort_code = valley::ENotTheKeeper)]
fun strangers_cannot_write() {
    let mut s = start();
    s.next_tx(STRANGER);
    s.with_shared!<Valley>(|v, s| v.stay(b"a", option::none(), good_walk(), 0, s.ctx()));
    abort
}

/// Hand the keeper's job to someone else
fun hand_over(s: &mut Scenario) {
    s.next_tx(KEEPER);
    let owner: Owner = s.take_from_sender();
    s.with_shared!<Valley>(|v, _| v.set_keeper(&owner, STRANGER));
    s.return_to_sender(owner);
}

#[test]
fun a_new_keeper_takes_over() {
    let mut s = start();
    hand_over(&mut s);
    s.next_tx(STRANGER);
    s.with_shared!<Valley>(|v, s| {
        v.stay(b"a", option::none(), good_walk(), 0, s.ctx());
        assert!(v.keeper() == STRANGER && v.total() == 1);
    });
    s.end();
}

#[test, expected_failure(abort_code = valley::ENotTheKeeper)]
fun the_old_keeper_is_locked_out() {
    let mut s = start();
    hand_over(&mut s);
    stay(&mut s, b"a", option::none(), 0);
    abort
}

fun try(footprints: vector<u8>, words: u8) {
    let mut s = start();
    s.next_tx(KEEPER);
    s.with_shared!<Valley>(|v, s| v.stay(b"a", option::none(), footprints, words, s.ctx()));
    s.end();
}

#[test]
fun the_longest_walk_fits() {
    // 400 footprints: on the spot by the third fire for a while, then home
    let (mut w, home) = (vector[], good_walk());
    while (w.length() + home.length() < 400 * 6) w.append(vector[94, 129, 120, 80, 0, 10]);
    w.append(home);
    assert!(w.length() == 400 * 6);
    try(w, 4);
}

#[test]
fun the_longest_step_is_allowed() { try(walk_of(20_600, 32_400, 250), 0) }

#[test, expected_failure(abort_code = valley::ETooFarToStep)]
fun no_step_is_longer_than_that() { try(walk_of(20_600, 32_400, 251), 0) }

#[test, expected_failure(abort_code = valley::ETooFarToStep)]
fun a_walk_starts_by_the_third_fire() { try(walk_of(21_600, 32_400, 80), 0) }

#[test, expected_failure(abort_code = valley::ENotBackYet)]
fun a_walk_ends_by_the_first_fire() { try(walk_of(20_600, 31_000, 80), 0) }

#[test, expected_failure(abort_code = valley::ENotBackYet)]
fun a_walk_is_not_empty() { try(vector[], 0) }

#[test, expected_failure(abort_code = valley::ENotFootprints)]
fun half_a_footprint_is_refused() {
    let mut w = good_walk();
    w.pop_back();
    try(w, 0);
}

#[test, expected_failure(abort_code = valley::ENotFootprints)]
fun more_than_400_is_refused() { try(vector::tabulate!(401 * 6, |_| 0), 0) }

#[test, expected_failure(abort_code = valley::ENoSuchWords)]
fun only_words_from_the_list() { try(good_walk(), 5) }
